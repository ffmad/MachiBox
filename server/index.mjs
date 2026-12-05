import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import QRCode from 'qrcode';

import { parseKamiExcel, scrubPromptPii } from './kami-excel.mjs';
import { listBrainDocs, getGbrainStatus, queryBrain, getDocWithGraph } from './gbrain-bridge.mjs';
import {
  setRuntimeKeys,
  getActiveProviders,
  getLastUsedProvider,
  getSovereigntyTelemetry,
  generateAppLogo,
  generateLogoConcepts,
  generateAppProposals,
  ideateAppFromPrompt,
  generateGuidedQuestions,
  compileCivicSpec,
  autoHardenSpec,
  planDay2Migration,
} from './llm.mjs';
import {
  listApps,
  getAppSpec,
  getAppSummary,
  defaultBrandingForApp,
  getCustomAppLogoFile,
  getAppPhotoFile,
  saveAppPhoto,
  updateAppBranding,
  sanitizeSpecForClient,
  verifyClerkPin,
  provisionApp,
  updateAppSpec,
  approveAndPublishApp,
  checkAppDbIntegrity,
  saveLastSecurityAudit,
  setAppLifecycle,
  queryRecords,
  exportRecordsCsv,
  createRecord,
  updateRecord,
  getAuditLog,
  testShadowMigration,
  applyShadowMigration,
  rollbackApp,
  deleteApp,
  saveCustomAppUi,
  getCustomAppUiHtml,
} from './app-runtime.mjs';
import {
  generateBespokeAppUi,
  injectBridgeIntoUiHtml,
  ARCHITECTURE_PROFILES,
} from './ui-generator.mjs';
import { runRedTeamProbes } from './redteam.mjs';
import { ensureSakuragawaTownSeeded } from './seed-town.mjs';
import {
  ensureTownDbSeeded,
  getTownProfile,
  getTownDirectory,
  updateTownProfile,
  applyTownPreset,
  getLocalMachineTelemetry,
  addStaffMember,
  deactivateStaffMember,
  authenticateStaff,
  verifyAnyManagerPin,
  getSessionUser,
  destroySession,
} from './town-db.mjs';
import { TOWN_PRESETS } from './town-presets.mjs';

const PORT = Number(process.env.PORT || 3150);
let runtimePublicUrl = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
let forceReplayMode = false;

// Separation of Duties: data/town.sqlite is the sole source of truth for Manager auth!
const MANAGER_NAME_BY_ROLE = process.env.MANAGER_NAME || '佐藤 課長（防災福祉課）';

function cookieAttrs(req) {
  const isHttps = String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
  return `HttpOnly; SameSite=Lax; Path=/${isHttps ? '; Secure' : ''}`;
}

function parseCookies(req) {
  const raw = String(req.headers.cookie || '');
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getRequestUser(req) {
  const cookies = parseCookies(req);
  if (!cookies.machibox_session) return null;
  return getSessionUser(cookies.machibox_session);
}

function formatStaffDisplayName(user) {
  if (!user) return MANAGER_NAME_BY_ROLE;
  return user.departmentJa ? `${user.nameJa}（${user.departmentJa}・${user.titleJa}）` : `${user.nameJa} ${user.titleJa}`;
}

function resolveAuthorizedManager(req) {
  const pinHeader = req.headers['x-manager-pin'];
  if (pinHeader !== undefined && String(pinHeader) !== '') {
    const pin = String(pinHeader);
    return verifyAnyManagerPin(pin);
  }
  const sessionUser = getRequestUser(req);
  if (sessionUser && sessionUser.role === 'manager') return sessionUser;
  return null;
}

// Ephemeral per-boot unguessable token for in-process staging red-team probes
// (prevents Tailscale-proxied 127.0.0.1 callers from spoofing probe or rate-limit headers!)
const INTERNAL_PROBE_TOKEN = crypto.randomBytes(24).toString('hex');

// Ephemeral in-memory staging sessions (local only, never sent to cloud; bounded to 50 & 30 min TTL)
const importSessions = new Map();
function saveImportSession(sessionId, payload) {
  const now = Date.now();
  for (const [k, v] of importSessions.entries()) {
    if (now - (v._createdAt || 0) > 30 * 60_000) importSessions.delete(k);
  }
  while (importSessions.size >= 50) {
    const oldest = importSessions.keys().next().value;
    if (oldest) importSessions.delete(oldest);
    else break;
  }
  importSessions.set(sessionId, { ...payload, _createdAt: now });
}

// Lightweight rate limiter for prompt ideation (20 requests / min per client)
const ideateAttempts = new Map();
function checkIdeateRateLimit(clientKey) {
  const now = Date.now();
  const entry = ideateAttempts.get(clientKey);
  if (!entry || now - entry.windowStart > 60_000) {
    ideateAttempts.set(clientKey, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count++;
  return true;
}

// Runtime-enforced per-client PIN brute-force rate limiter (ALWAYS ON — AI spec cannot disable it!)
const pinAttempts = new Map();

function isInternalProbe(req) {
  const hdr = String(req.headers['x-machibox-probe'] || '');
  if (hdr.length !== INTERNAL_PROBE_TOKEN.length) return false;
  return crypto.timingSafeEqual(Buffer.from(hdr), Buffer.from(INTERNAL_PROBE_TOKEN));
}

function isLoopbackAddress(addr) {
  const a = String(addr || '');
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function getRateLimitKey(req, bucket = 'clerk') {
  if (isInternalProbe(req) && req.headers['x-probe-client']) {
    return `${bucket}:probe:${String(req.headers['x-probe-client'])}`;
  }
  const remote = req.socket?.remoteAddress || 'unknown';
  const identity =
    isLoopbackAddress(remote)
      ? req.headers['tailscale-user-login'] || req.headers['x-real-ip'] || remote
      : remote;
  return `${bucket}:${String(identity)}`;
}

function checkPinRateLimit(clientKey) {
  const now = Date.now();
  const entry = pinAttempts.get(clientKey);
  if (!entry || now - entry.windowStart > 60_000) return { allowed: true };
  if (entry.failures >= 5) {
    return { allowed: false, retryAfterSec: Math.ceil((60_000 - (now - entry.windowStart)) / 1000) };
  }
  return { allowed: true };
}
function recordPinFailure(clientKey) {
  const now = Date.now();
  const entry = pinAttempts.get(clientKey);
  if (!entry || now - entry.windowStart > 60_000) {
    pinAttempts.set(clientKey, { failures: 1, windowStart: now });
  } else {
    entry.failures++;
  }
}
function clearPinFailures(clientKey) {
  pinAttempts.delete(clientKey);
}

function enforceManagerAuth(req, res) {
  const key = getRateLimitKey(req, 'manager');
  const rl = checkPinRateLimit(key);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    sendJson(res, 429, { error: `Too many failed Manager PIN attempts. Locked out for ${rl.retryAfterSec}s.` });
    return null;
  }
  const mgr = resolveAuthorizedManager(req);
  if (!mgr) {
    recordPinFailure(key);
    sendJson(res, 401, { error: 'Manager approval PIN or Manager login required (課長権限または課長決裁PINが必要です)' });
    return null;
  }
  clearPinFailures(key);
  return mgr;
}

function detectLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

function detectTailscaleHttpsUrl(boundPort = PORT) {
  try {
    const out = execFileSync('tailscale', ['status', '--json'], { timeout: 1500, encoding: 'utf8' });
    const status = JSON.parse(out);
    const dnsName = status?.Self?.DNSName?.replace(/\.$/, '');
    if (!dnsName) return null;
    try {
      const serveOut = execFileSync('tailscale', ['serve', 'status'], { timeout: 1500, encoding: 'utf8' });
      const lines = serveOut.split(/\r?\n/);
      let currentHttps = null;
      for (const line of lines) {
        const hm = line.match(/^(https:\/\/[^\s]+)/);
        if (hm) currentHttps = hm[1];
        if (currentHttps && line.includes(`:${boundPort}`)) {
          return currentHttps;
        }
      }
    } catch {
      // serve not active
    }
    return { dnsName, serveActive: false, suggestedCmd: `tailscale serve --bg --https=${boundPort} http://127.0.0.1:${boundPort}` };
  } catch {
    return null;
  }
}

function getEffectiveAppBaseUrl(req, boundPort = PORT) {
  if (runtimePublicUrl) return runtimePublicUrl;
  const ts = detectTailscaleHttpsUrl(boundPort);
  if (typeof ts === 'string') return ts;
  const host = req?.headers?.host;
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    const proto = req.headers['x-forwarded-proto'] || 'http';
    return `${proto}://${host}`;
  }
  return `http://${detectLanIp()}:${boundPort}`;
}

function setSecurityHeaders(res, isStatic = false, { allowFonts = false } = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  // Zero-egress CSP for Studio & municipal apps; allow Google Fonts only on public marketing landing page
  const styleSrc = allowFonts ? "'self' 'unsafe-inline' https://fonts.googleapis.com" : "'self' 'unsafe-inline'";
  const fontSrc = allowFonts ? "'self' data: https://fonts.gstatic.com" : "'self' data:";
  const csp = isStatic
    ? `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src ${styleSrc}; img-src 'self' data: blob:; connect-src 'self'; font-src ${fontSrc}`
    : "default-src 'self'; connect-src 'self'";
  res.setHeader('Content-Security-Policy', csp);
}

function sendJson(res, status, data) {
  setSecurityHeaders(res, false);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBodyBuffer(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const buf = await readBodyBuffer(req);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return false;
  const ext = path.extname(filePath).toLowerCase();
  setSecurityHeaders(res, true);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

const SAMPLES = {
  evacuation: {
    id: 'evacuation',
    file: path.resolve(process.cwd(), 'sample-data/hinan-yoshien-meibo-kami-excel.xlsx'),
    filename: 'hinan-yoshien-meibo-kami-excel.xlsx',
    titleJa: '避難行動要支援者名簿（令和8年度・神Excel）',
    titleEn: 'Evacuation-Assistance Roster (Synthetic Kami-Excel)',
    defaultProblemJa:
      '災害時に高齢・要介護住民を現場で支援するための名簿が神Excelのままです。停電や通信断でも役場のMac Miniと現場のスマホで安全に確認・更新でき、個人情報やマイナンバー事故を防げるアプリにしたいです。',
    defaultProblemEn:
      'Our municipal evacuation-assistance roster lives in a messy Kami-Excel spreadsheet. Field responders need offline-capable phone access during earthquakes, strict PII protection, and zero resident data leaving City Hall.',
  },
  roads: {
    id: 'roads',
    file: path.resolve(process.cwd(), 'sample-data/road-repair-kami-excel.xlsx'),
    filename: 'road-repair-kami-excel.xlsx',
    titleJa: '道路・街灯修繕管理台帳（神Excel）',
    titleEn: 'Road & Streetlight Repair Ledger (Synthetic Kami-Excel)',
    defaultProblemJa:
      '住民からの街灯・道路の修繕依頼をExcelで管理しており、現場職員が役場に戻らないと更新できません。スマホから現場更新できる台帳アプリを作りたいです。',
    defaultProblemEn:
      'Citizen road and streetlight repair calls are tracked in Excel. Field crews need a mobile PWA to update repair status on site without leaking reporter phone numbers.',
  },
};

export function createServer(options = {}) {
  const distDir = path.resolve(process.cwd(), 'dist');
  const landingDistDir = path.resolve(process.cwd(), 'landing/dist');
  const publicDir = path.resolve(process.cwd(), 'public');
  let activePort = Number(options.port || process.env.PORT || PORT);

  const server = http.createServer(async (req, res) => {
    const boundPort = server.address()?.port || activePort;
    const internalBase = `http://127.0.0.1:${boundPort}`;
    try {
      const url = new URL(req.url, `http://${req.headers.host || `127.0.0.1:${PORT}`}`);
      const pathname = url.pathname;
      const method = req.method || 'GET';

      // Restrict CORS strictly to local Vite dev origins (never wildcard *)
      const origin = req.headers.origin || '';
      if (origin === 'http://localhost:5173' || origin === 'http://127.0.0.1:5173') {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Clerk-Pin, X-Manager-Pin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
      if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      // === Local Town Hall Auth & Directory (data/town.sqlite) ===
      if (method === 'GET' && pathname === '/api/auth/me') {
        const user = getRequestUser(req);
        const dir = getTownDirectory();
        return sendJson(res, 200, {
          user,
          town: dir.town,
          departments: dir.departments,
          presets: dir.presets || TOWN_PRESETS,
          machine: getLocalMachineTelemetry(),
          // Staff directory is only exposed to authenticated town hall sessions
          staffDirectory: user ? dir.staff : [],
        });
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const key = getRateLimitKey(req, 'auth');
        const rl = checkPinRateLimit(key);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          return sendJson(res, 429, { error: `Too many login attempts. Try again in ${rl.retryAfterSec}s.` });
        }
        const body = await readJsonBody(req);
        const auth = authenticateStaff(body.email, body.pin);
        if (!auth) {
          recordPinFailure(key);
          return sendJson(res, 401, { error: 'メールアドレスまたはPINが正しくありません / Invalid email or PIN' });
        }
        clearPinFailures(key);
        res.setHeader(
          'Set-Cookie',
          `machibox_session=${encodeURIComponent(auth.token)}; ${cookieAttrs(req)}; Max-Age=${7 * 24 * 60 * 60}`
        );
        return sendJson(res, 200, { ok: true, user: auth.user });
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        const cookies = parseCookies(req);
        if (cookies.machibox_session) destroySession(cookies.machibox_session);
        res.setHeader('Set-Cookie', `machibox_session=; ${cookieAttrs(req)}; Max-Age=0`);
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'GET' && pathname === '/api/town') {
        const user = getRequestUser(req);
        const dir = getTownDirectory();
        return sendJson(res, 200, {
          town: dir.town,
          departments: dir.departments,
          staff: user ? dir.staff : [],
          presets: dir.presets || TOWN_PRESETS,
          machine: getLocalMachineTelemetry(),
          authenticated: Boolean(user),
        });
      }

      if (method === 'GET' && pathname === '/api/town/presets') {
        return sendJson(res, 200, { presets: TOWN_PRESETS });
      }

      if (method === 'POST' && pathname === '/api/town/preset') {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const body = await readJsonBody(req);
        const updated = applyTownPreset(body.slug);
        return sendJson(res, 200, { ok: true, town: updated });
      }

      if (method === 'PATCH' && pathname === '/api/town') {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const body = await readJsonBody(req);
        const updated = updateTownProfile(body);
        return sendJson(res, 200, { ok: true, town: updated });
      }

      if (method === 'POST' && pathname === '/api/town/staff') {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const body = await readJsonBody(req);
        const created = addStaffMember(body);
        return sendJson(res, 200, { ok: true, staff: created, directory: getTownDirectory() });
      }

      const staffDelMatch = pathname.match(/^\/api\/town\/staff\/(\d+)$/);
      if (method === 'DELETE' && staffDelMatch) {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        deactivateStaffMember(Number(staffDelMatch[1]));
        return sendJson(res, 200, { ok: true, directory: getTownDirectory() });
      }

      // === System Status ===
      if (method === 'GET' && pathname === '/api/status') {
        const providers = getActiveProviders();
        const brainStatus = await getGbrainStatus();
        const tsInfo = detectTailscaleHttpsUrl(boundPort);
        return sendJson(res, 200, {
          name: 'MachiBox',
          town: getTownProfile(),
          currentUser: getRequestUser(req),
          nodeVersion: process.versions.node,
          port: boundPort,
          lanIp: detectLanIp(),
          publicUrl: runtimePublicUrl || (typeof tsInfo === 'string' ? tsInfo : ''),
          tailscale:
            typeof tsInfo === 'string'
              ? { installed: true, serveActive: true, url: tsInfo }
              : tsInfo
              ? { installed: true, serveActive: false, dnsName: tsInfo.dnsName, suggestedCmd: tsInfo.suggestedCmd }
              : { installed: false, serveActive: false },
          llm: {
            activeProviders: providers,
            lastUsedProvider: getLastUsedProvider(),
            mode: forceReplayMode || providers.length === 0 ? 'replay' : 'live',
            forceReplay: forceReplayMode,
          },
          sovereignty: getSovereigntyTelemetry(),
          machine: getLocalMachineTelemetry(),
          gbrain: brainStatus,
          samples: Object.values(SAMPLES).map(({ file, ...s }) => ({ ...s, exists: fs.existsSync(file) })),
          apps: listApps(),
        });
      }

      if (method === 'POST' && pathname === '/api/settings') {
        if (!enforceManagerAuth(req, res)) return;
        const body = await readJsonBody(req);
        if (typeof body.publicUrl === 'string') runtimePublicUrl = body.publicUrl.trim().replace(/\/$/, '');
        if (typeof body.forceReplay === 'boolean') forceReplayMode = body.forceReplay;
        if (body.keys && typeof body.keys === 'object') setRuntimeKeys(body.keys);
        const providers = getActiveProviders();
        return sendJson(res, 200, {
          ok: true,
          publicUrl: runtimePublicUrl,
          activeProviders: providers,
          mode: forceReplayMode || providers.length === 0 ? 'replay' : 'live',
        });
      }

      // === GBrain Endpoints ===
      if (method === 'GET' && pathname === '/api/brain/list') {
        const data = listBrainDocs();
        const status = await getGbrainStatus();
        return sendJson(res, 200, {
          status,
          useCases: data.useCases.map(({ body, ...rest }) => rest),
          regulations: data.regulations.map(({ body, ...rest }) => rest),
          appLogs: data.appLogs.map(({ body, ...rest }) => rest),
        });
      }

      if (method === 'GET' && pathname === '/api/brain/doc') {
        const slug = url.searchParams.get('slug') || '';
        const doc = await getDocWithGraph(slug);
        if (!doc) return sendJson(res, 404, { error: 'Document not found' });
        return sendJson(res, 200, doc);
      }

      if (method === 'GET' && pathname === '/api/brain/query') {
        const q = scrubPromptPii(url.searchParams.get('q') || '', 300);
        const limit = Number(url.searchParams.get('limit') || 6);
        const result = await queryBrain(q, limit);
        return sendJson(res, 200, result);
      }

      // === Goal-First Curated Town Proposals (quietly powered by GBrain's 12 playbooks) ===
      if (method === 'GET' && pathname === '/api/brain/proposals') {
        const brainData = listBrainDocs();
        const bySlug = new Map(brainData.useCases.map((u) => [u.slug, u]));
        const featured = [
          {
            id: 'plant-watering',
            icon: 'leaf',
            logoUrl: '/app-icons/watering.png',
            accentColor: '#1F6448',
            mode: 'prompt',
            brainSlug: 'use-cases/13-park-plant-watering',
            titleJa: '公園・街路樹の水やり当番',
            titleEn: 'Park & Street Plant Watering',
            subtitleJa: '花壇や街路樹の水やり記録をスマホから1タップで共有',
            subtitleEn: 'Track daily watering for parks, planters, and trees from phones',
            departmentJa: '都市緑化・公園課',
            departmentEn: 'Parks & Greenery',
            starterPromptJa: '町の公園や花壇、街路樹の水やり当番をスマホで記録したいです。天気や水切れのメモも残せるように。',
            starterPromptEn: "I need something to water my city's plants and park flowerbeds, with watering status and dry-soil notes.",
          },
          {
            id: 'evacuation-roster',
            icon: 'shield',
            logoUrl: '/app-icons/evacuation.png',
            accentColor: '#B83227',
            mode: 'excel',
            sampleId: 'evacuation',
            brainSlug: 'use-cases/01-evacuation-roster',
            titleJa: '避難行動要支援者名簿',
            titleEn: 'Evacuation-Assistance Roster',
            subtitleJa: 'Excel名簿からマイナンバーを自動除去し、停電時も動く現場名簿に',
            subtitleEn: 'Turn messy roster spreadsheets into an offline-ready field app',
            departmentJa: '防災福祉課',
            departmentEn: 'Disaster & Welfare',
            starterPromptJa: '災害時に高齢・要介護住民を現場で支援するための名簿を、停電でもスマホで安全に確認・更新できるようにしたいです。',
            starterPromptEn: 'Turn our evacuation-assistance spreadsheet into an offline mobile roster with strict privacy protection.',
          },
          {
            id: 'road-repair',
            icon: 'lamp',
            logoUrl: '/app-icons/roads.png',
            accentColor: '#1E4268',
            mode: 'excel',
            sampleId: 'roads',
            brainSlug: 'use-cases/02-road-park-311',
            titleJa: '道路・街灯の修繕記録',
            titleEn: 'Road & Streetlight Repairs',
            subtitleJa: '住民からの修繕依頼を現場スマホで受付から完了まで管理',
            subtitleEn: 'Log streetlight and road fixes on site while keeping caller numbers private',
            departmentJa: '建設管理課',
            departmentEn: 'Public Works',
            starterPromptJa: '街灯切れや道路の穴の修繕依頼を現場からスマホで更新できるようにしたいです。',
            starterPromptEn: 'Track citizen streetlight and road repair reports from field phones without exposing caller numbers.',
          },
          {
            id: 'wildlife-watch',
            icon: 'paw',
            logoUrl: '/app-icons/wildlife.png',
            accentColor: '#2D4236',
            mode: 'prompt',
            brainSlug: 'use-cases/08-wildlife-bear-sightings',
            titleJa: 'クマ・野生動物の出没記録',
            titleEn: 'Wildlife & Bear Sightings',
            subtitleJa: '通学路や山際の目撃情報を地区ごとに整理し、パトロール状況を共有',
            subtitleEn: 'Coordinate bear and wildlife sighting patrols by neighborhood',
            departmentJa: '農林環境課',
            departmentEn: 'Forestry & Wildlife',
            starterPromptJa: '町内のクマやイノシシの目撃情報とパトロール状況を職員と猟友会で共有したいです。',
            starterPromptEn: 'I need a simple log for bear and wildlife sightings so staff can coordinate neighborhood patrols.',
          },
          {
            id: 'snow-removal',
            icon: 'snow',
            logoUrl: '/app-icons/snow.png',
            accentColor: '#254B6E',
            mode: 'prompt',
            brainSlug: 'use-cases/11-snow-removal-dispatch',
            titleJa: '除雪・路面凍結パトロール',
            titleEn: 'Snow & Ice Patrol',
            subtitleJa: '早朝の除雪ルート進捗と凍結注意箇所を現場から即報告',
            subtitleEn: 'Track early-morning plow routes and icy road checkpoints',
            departmentJa: '建設除雪対策室',
            departmentEn: 'Winter Road Crew',
            starterPromptJa: '冬の早朝除雪ルートの進捗と、通学路の路面凍結チェックをスマホで管理したいです。',
            starterPromptEn: 'I need an early-morning snow removal and icy road dispatch tracker for town crews.',
          },
          {
            id: 'facility-booking',
            icon: 'key',
            logoUrl: '/app-icons/facilities.png',
            accentColor: '#6B4F3B',
            mode: 'prompt',
            brainSlug: 'use-cases/12-facility-public-vehicle-booking',
            titleJa: '公民館・公用車の予約',
            titleEn: 'Community Hall & Town Van',
            subtitleJa: '紙の予約台帳をやめて、空き状況と鍵の受け渡しをすっきり管理',
            subtitleEn: 'Replace paper calendars for community rooms and town vehicles',
            departmentJa: '総務管財課',
            departmentEn: 'General Affairs',
            starterPromptJa: '公民館の部屋と公用車の予約・鍵の受け渡しを職員みんなで見られるようにしたいです。',
            starterPromptEn: 'I need a calm booking tracker for community hall rooms and town hall vehicles.',
          },
        ].map((p) => {
          const doc = bySlug.get(p.brainSlug);
          return {
            ...p,
            brainMatched: Boolean(doc),
            brainTitle: doc?.title || null,
          };
        });

        const allPlaybooks = brainData.useCases.map((u) => ({
          slug: u.slug,
          title: u.title,
          category: u.category,
          piiLevel: u.piiLevel,
          offlineRequired: u.offlineRequired,
          excerpt: u.excerpt.slice(0, 140),
        }));

        return sendJson(res, 200, {
          town: getTownProfile(),
          featured,
          allPlaybooks,
        });
      }

      // === Step 1: Local Kami-Excel Import (Sample or Uploaded .xlsx/.csv) ===
      const sampleMatch = pathname.match(/^\/api\/import\/sample\/([a-z0-9-]+)$/);
      if (method === 'POST' && sampleMatch) {
        const sample = SAMPLES[sampleMatch[1]];
        if (!sample || !fs.existsSync(sample.file)) {
          return sendJson(res, 404, { error: 'Sample file not found' });
        }
        const buf = fs.readFileSync(sample.file);
        const parsed = parseKamiExcel(buf, sample.filename);
        const sessionId = `imp_${Date.now().toString(36)}`;
        saveImportSession(sessionId, parsed);
        return sendJson(res, 200, {
          sessionId,
          sampleMeta: {
            id: sample.id,
            titleJa: sample.titleJa,
            titleEn: sample.titleEn,
            defaultProblemJa: sample.defaultProblemJa,
            defaultProblemEn: sample.defaultProblemEn,
          },
          stats: parsed.stats,
          columns: parsed.columns,
          blockedColumns: parsed.blockedColumns,
          previewRows: parsed.rows.slice(0, 8),
          schemaSummaryForLLM: parsed.schemaSummaryForLLM,
        });
      }

      if (method === 'POST' && pathname === '/api/import/upload') {
        const body = await readJsonBody(req);
        if (!body.base64) return sendJson(res, 400, { error: 'base64 file data required' });
        const buf = Buffer.from(body.base64, 'base64');
        const parsed = parseKamiExcel(buf, body.filename || 'uploaded.xlsx');
        const sessionId = `imp_${Date.now().toString(36)}`;
        saveImportSession(sessionId, parsed);
        return sendJson(res, 200, {
          sessionId,
          stats: parsed.stats,
          columns: parsed.columns,
          blockedColumns: parsed.blockedColumns,
          previewRows: parsed.rows.slice(0, 8),
          schemaSummaryForLLM: parsed.schemaSummaryForLLM,
        });
      }

      // === Step 1C: Real On-Demand AI Bespoke App Logo Generation ===
      if (method === 'POST' && pathname === '/api/factory/generate-logo') {
        if (!checkIdeateRateLimit(getRateLimitKey(req, 'ideate'))) {
          return sendJson(res, 429, { error: 'Too many requests — please wait a moment.' });
        }
        const body = await readJsonBody(req);
        const logoRes = await generateAppLogo({
          titleJa: String(body.titleJa || '').slice(0, 60),
          titleEn: String(body.titleEn || '').slice(0, 80),
          departmentJa: String(body.departmentJa || '').slice(0, 40),
          problemText: String(body.problemText || '').slice(0, 200),
          accentColor: String(body.accentColor || '#1F6448'),
          appType: String(body.appType || 'care-tracker'),
          forceReplay: forceReplayMode,
        });
        return sendJson(res, 200, logoRes);
      }

      // === Step 1B: Prompt-Only App Ideation (NO Excel required — "I need something to water my city's plants") ===
      if (method === 'POST' && pathname === '/api/factory/ideate') {
        if (!checkIdeateRateLimit(getRateLimitKey(req, 'ideate'))) {
          return sendJson(res, 429, { error: 'Too many requests — please wait a moment.' });
        }
        const body = await readJsonBody(req);
        const rawPrompt = String(body.problemText || '').trim();
        if (!rawPrompt) return sendJson(res, 400, { error: 'Please describe what your town needs' });
        // Scrub any accidental resident PII BEFORE GBrain embedding or cloud LLM calls!
        const problemText = scrubPromptPii(rawPrompt, 500);
        const brainRes = await queryBrain(problemText, 5);
        const idea = await ideateAppFromPrompt({
          problemText,
          brainHits: brainRes.results,
          town: getTownProfile(),
          forceReplay: forceReplayMode,
        });

        const sessionId = `idea_${Date.now().toString(36)}`;
        const schemaSummaryForLLM = {
          filename: `${idea.slug}.generated`,
          sheetName: 'StarterData',
          rowCount: idea.rows.length,
          columns: idea.columns,
          blockedColumns: [],
          customBlueprint: {
            slug: idea.slug,
            titleJa: idea.titleJa,
            titleEn: idea.titleEn,
            departmentJa: idea.departmentJa,
            departmentEn: idea.departmentEn,
            statusFieldLabel: idea.statusFieldLabel,
            statusOptions: idea.statusOptions,
            ui: idea.ui || null,
            sourceMode: idea.mode,
            sourceProvider: idea.provider,
          },
        };
        saveImportSession(sessionId, {
          stats: { filename: `${idea.slug} (prompt)`, totalRows: idea.rows.length },
          columns: idea.columns,
          blockedColumns: [],
          rows: idea.rows,
          schemaSummaryForLLM,
        });

        return sendJson(res, 200, {
          sessionId,
          mode: idea.mode,
          provider: idea.provider,
          titleJa: idea.titleJa,
          titleEn: idea.titleEn,
          departmentJa: idea.departmentJa,
          departmentEn: idea.departmentEn,
          ui: idea.ui || null,
          columns: idea.columns,
          previewRows: idea.rows,
          mascotIntroJa: idea.mascotIntroJa,
          mascotIntroEn: idea.mascotIntroEn,
          questions: idea.questions,
          brainContext: brainRes,
        });
      }

      // === Step 2: Guided 3 Questions (GBrain + Masked Schema ONLY) ===
      if (method === 'POST' && pathname === '/api/factory/questions') {
        const body = await readJsonBody(req);
        const session = importSessions.get(body.sessionId);
        if (!session) return sendJson(res, 404, { error: 'Import session expired; please re-load Excel' });
        const safeProblem = scrubPromptPii(body.problemText || '', 500);
        const brainRes = await queryBrain(`${session.stats.filename} ${safeProblem} 避難 個人情報 マイナンバー`, 5);
        const qRes = await generateGuidedQuestions({
          schemaSummary: session.schemaSummaryForLLM,
          problemText: safeProblem,
          brainHits: brainRes.results,
          forceReplay: forceReplayMode,
        });
        return sendJson(res, 200, { ...qRes, brainContext: brainRes });
      }

      // === Step 2B: Conversational Visual & 3-Logo Proposals (AFTER 3 Questions!) ===
      if (method === 'POST' && pathname === '/api/factory/proposals') {
        if (!checkIdeateRateLimit(getRateLimitKey(req, 'ideate'))) {
          return sendJson(res, 429, { error: 'Too many requests — please wait a moment.' });
        }
        const body = await readJsonBody(req);
        const session = importSessions.get(body.sessionId);
        if (!session) return sendJson(res, 404, { error: 'Import session expired; please start again' });
        const safeProblem = scrubPromptPii(body.problemText || '', 500);
        const town = getTownProfile();
        const customBp = session.schemaSummaryForLLM?.customBlueprint || {};
        const titleJa = customBp.titleJa || body.titleJa || session.stats?.filename || '';
        const titleEn = customBp.titleEn || body.titleEn || '';
        const departmentJa = customBp.departmentJa || '';
        const appType = customBp.ui?.appType || (/避難|evac/i.test(safeProblem) ? 'evacuation-command' : /クマ|熊|ヒグマ|bear/i.test(safeProblem) ? 'wildlife-radar' : 'care-tracker');

        const [appProposals, logos] = await Promise.all([
          generateAppProposals({
            schemaSummary: session.schemaSummaryForLLM,
            problemText: safeProblem,
            answers: body.answers || {},
            town,
            forceReplay: forceReplayMode,
          }),
          generateLogoConcepts({
            titleJa,
            titleEn,
            departmentJa,
            problemText: safeProblem,
            accentColor: body.accentColor || '#1F6448',
            appType,
            forceReplay: forceReplayMode,
          }),
        ]);

        return sendJson(res, 200, {
          mode: appProposals.mode,
          provider: appProposals.provider,
          mascotLineJa: appProposals.mascotLineJa,
          mascotLineEn: appProposals.mascotLineEn,
          logos,
          visuals: appProposals.visuals,
        });
      }

      // === Step 3 & 4: Compile Spec & Provision Local SQLite App ===
      if (method === 'POST' && pathname === '/api/factory/provision') {
        const body = await readJsonBody(req);
        const session = importSessions.get(body.sessionId);
        if (!session) return sendJson(res, 404, { error: 'Import session expired; please re-load Excel' });
        const safeProblem = scrubPromptPii(body.problemText || '', 500);
        const brainRes = await queryBrain(`${session.stats.filename} ${safeProblem}`, 5);
        const compiled = await compileCivicSpec({
          schemaSummary: session.schemaSummaryForLLM,
          problemText: safeProblem,
          answers: body.answers || {},
          theme: body.theme || 'civic-paper',
          branding: body.branding || null,
          uiOverride: body.ui || null,
          brainHits: brainRes.results,
          unhardenedDraft: body.unhardenedDraft !== false,
          forceReplay: forceReplayMode,
        });

        const summary = provisionApp({
          spec: compiled.spec,
          rows: session.rows,
          blockedColumns: session.blockedColumns,
          importStats: session.stats,
        });

        // If user uploaded a custom logo file during Step 2 design pass, persist it cleanly
        if (body.branding?.logoBase64) {
          updateAppBranding(
            summary.slug,
            body.branding,
            formatStaffDisplayName(getRequestUser(req))
          );
        }

        return sendJson(res, 200, {
          mode: compiled.mode,
          provider: compiled.provider,
          spec: sanitizeSpecForClient(getAppSpec(summary.slug)),
          summary: getAppSummary(summary.slug),
          brainContext: brainRes,
        });
      }

      // === Step 4A-UI: Generate Real Bespoke Standalone App UI (`data/apps/<slug>/ui.html`) ===
      const genUiMatch = pathname.match(/^\/api\/factory\/generate-ui\/([a-z0-9-]+)$/);
      if (method === 'POST' && genUiMatch) {
        const slug = genUiMatch[1];
        const spec = getAppSpec(slug);
        if (!spec) return sendJson(res, 404, { error: 'App not found' });
        const body = await readJsonBody(req);
        const town = getTownProfile();
        const sampleRes = queryRecords(slug, { role: 'public', allowStagingProbe: true });
        const gen = await generateBespokeAppUi({
          spec,
          town,
          sampleRecords: sampleRes?.records || [],
          architecture: body.architecture || spec?.ui?.layoutArchitecture || '',
          designBrief: body.designBrief || '',
          preferredProvider: body.preferredProvider || 'gemini',
          forceReplay: Boolean(body.forceReplay) || forceReplayMode,
        });

        if (gen.ok && gen.html) {
          const saved = saveCustomAppUi(slug, {
            html: gen.html,
            provider: gen.provider,
            architecture: gen.architecture,
            architectureLabelJa: gen.architectureLabelJa,
            actorName: formatStaffDisplayName(getRequestUser(req)),
          });
          return sendJson(res, 200, {
            ok: true,
            mode: gen.mode,
            provider: gen.provider,
            architecture: gen.architecture,
            architectureLabelJa: gen.architectureLabelJa,
            bytes: gen.bytes,
            lines: gen.lines,
            customUi: saved.customUi,
            summary: saved.summary,
            spec: sanitizeSpecForClient(getAppSpec(slug)),
          });
        }

        return sendJson(res, 200, {
          ok: false,
          mode: gen.mode || 'fallback',
          provider: gen.provider || 'Classic Vue Runtime',
          architecture: gen.architecture || '',
          reason: gen.reason || 'Using classic runtime',
          summary: getAppSummary(slug),
          spec: sanitizeSpecForClient(getAppSpec(slug)),
        });
      }

      if (method === 'GET' && pathname === '/api/factory/architectures') {
        return sendJson(res, 200, {
          architectures: Object.values(ARCHITECTURE_PROFILES).map((a) => ({
            id: a.id,
            labelJa: a.labelJa,
            labelEn: a.labelEn,
            paletteJa: a.paletteJa,
          })),
        });
      }

      // === Step 4B: Run REAL Live HTTP Red-Team Probes (+ SQLite Integrity Check) ===
      const redteamMatch = pathname.match(/^\/api\/factory\/redteam\/([a-z0-9-]+)$/);
      if (method === 'POST' && redteamMatch) {
        const slug = redteamMatch[1];
        const report = await runRedTeamProbes(slug, internalBase, {
          probeToken: INTERNAL_PROBE_TOKEN,
          resetRateLimitFn: (k) => clearPinFailures(`clerk:probe:${k}`),
        });
        const dbIntegrity = checkAppDbIntegrity(slug);
        saveLastSecurityAudit(slug, { report, dbIntegrity });
        return sendJson(res, 200, { ...report, dbIntegrity });
      }

      // === Step 4C: Auto-Harden Loop (Patch Spec -> Re-Run Real Probes!) ===
      const hardenMatch = pathname.match(/^\/api\/factory\/harden\/([a-z0-9-]+)$/);
      if (method === 'POST' && hardenMatch) {
        const slug = hardenMatch[1];
        const beforeReport = await runRedTeamProbes(slug, internalBase, {
          probeToken: INTERNAL_PROBE_TOKEN,
          resetRateLimitFn: (k) => clearPinFailures(`clerk:probe:${k}`),
        });
        const failed = beforeReport.probes.filter((p) => !p.pass);
        const spec = getAppSpec(slug);
        const brainRegs = listBrainDocs().regulations;

        const fix = await autoHardenSpec({
          spec,
          failedProbes: failed,
          brainRegulations: brainRegs,
          forceReplay: forceReplayMode,
        });

        updateAppSpec(
          slug,
          fix.patchedSpec,
          `Auto-hardened ${failed.length} failed security probe(s): ${failed.map((f) => f.id).join(', ')}`
        );

        const afterReport = await runRedTeamProbes(slug, internalBase, {
          probeToken: INTERNAL_PROBE_TOKEN,
          resetRateLimitFn: (k) => clearPinFailures(`clerk:probe:${k}`),
        });
        return sendJson(res, 200, {
          mode: fix.mode,
          provider: fix.provider,
          beforeReport,
          afterReport,
          changes: fix.changes,
          summaryJa: fix.summaryJa,
          summaryEn: fix.summaryEn,
          spec: sanitizeSpecForClient(fix.patchedSpec),
        });
      }

      // === Step 5: Ringi / Kairan Approval Gate (Requires Manager Auth -> Hanko 承認 Stamp -> Publish Live + QR) ===
      const approveMatch = pathname.match(/^\/api\/factory\/approve\/([a-z0-9-]+)$/);
      if (method === 'POST' && approveMatch) {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const slug = approveMatch[1];
        const body = await readJsonBody(req);
        const probeReport = await runRedTeamProbes(slug, internalBase, {
          probeToken: INTERNAL_PROBE_TOKEN,
          resetRateLimitFn: (k) => clearPinFailures(`clerk:probe:${k}`),
        });
        const dbIntegrity = checkAppDbIntegrity(slug);
        saveLastSecurityAudit(slug, { report: probeReport, dbIntegrity });
        if (!probeReport.allPassed) {
          return sendJson(res, 400, {
            error: 'Cannot stamp 承認 while security probes are failing! Run Auto-Harden first.',
            probeReport,
          });
        }
        const summary = approveAndPublishApp(slug, {
          approverName: formatStaffDisplayName(mgr),
          ringiSummary: body.ringiSummary || '全6項目のセキュリティ検証合格を確認し、役場パソコンへの公開を承認',
          probeReport,
        });

        const baseUrl = getEffectiveAppBaseUrl(req, boundPort);
        const appUrl = `${baseUrl}/a/${slug}`;
        const qrDataUrl = await QRCode.toDataURL(appUrl, { width: 280, margin: 2, color: { dark: '#1B2A4A', light: '#FFFFFF' } });
        return sendJson(res, 200, {
          summary,
          appUrl,
          localUrl: `http://localhost:${boundPort}/a/${slug}`,
          qrDataUrl,
          probeReport,
        });
      }

      // === App Management, Fleet Security Audit, Lifecycle Governance, QR, Audit Log, Export ===
      if (method === 'GET' && pathname === '/api/apps') {
        return sendJson(res, 200, { apps: listApps() });
      }

      if (method === 'POST' && pathname === '/api/apps/audit-all') {
        const all = listApps().filter((a) => a.status === 'live' || a.status === 'paused');
        const results = [];
        let totalProbes = 0;
        let passedProbes = 0;
        let passedApps = 0;
        let allDbOk = true;
        for (const app of all) {
          const report = await runRedTeamProbes(app.slug, internalBase, {
            probeToken: INTERNAL_PROBE_TOKEN,
            resetRateLimitFn: (k) => clearPinFailures(`clerk:probe:${k}`),
          });
          const dbIntegrity = checkAppDbIntegrity(app.slug);
          saveLastSecurityAudit(app.slug, { report, dbIntegrity });
          totalProbes += report.totalCount;
          passedProbes += report.passedCount;
          if (report.allPassed && dbIntegrity.ok) passedApps++;
          if (!dbIntegrity.ok) allDbOk = false;
          results.push({
            slug: app.slug,
            titleJa: app.titleJa,
            titleEn: app.titleEn,
            status: app.status,
            passedCount: report.passedCount,
            totalCount: report.totalCount,
            allPassed: report.allPassed,
            dbIntegrity,
            ranAt: report.ranAt,
          });
        }
        return sendJson(res, 200, {
          ranAt: new Date().toISOString(),
          totalApps: results.length,
          passedApps,
          totalProbes,
          passedProbes,
          allDbOk,
          allPassed: passedApps === results.length && allDbOk,
          results,
        });
      }

      const lifecycleMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/lifecycle$/);
      if (method === 'POST' && lifecycleMatch) {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const slug = lifecycleMatch[1];
        const body = await readJsonBody(req);
        const summary = setAppLifecycle(slug, {
          status: body.status,
          actorName: formatStaffDisplayName(mgr),
          reason: body.reason || '',
        });
        return sendJson(res, 200, {
          summary,
          spec: sanitizeSpecForClient(getAppSpec(slug)),
          auditLog: getAuditLog(slug, 30),
        });
      }

      const appDeleteMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)$/);
      if (method === 'DELETE' && appDeleteMatch) {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const slug = appDeleteMatch[1];
        const body = await readJsonBody(req);
        const delRes = deleteApp(slug, {
          actorName: formatStaffDisplayName(mgr),
          confirmSlug: body.confirmSlug || '',
        });
        if (delRes.status !== 200) return sendJson(res, delRes.status, delRes);
        return sendJson(res, 200, {
          ok: true,
          deletedSlug: slug,
          apps: listApps(),
        });
      }

      const appSummaryMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/(?:summary|detail)$/);
      if (method === 'GET' && appSummaryMatch) {
        const slug = appSummaryMatch[1];
        const summary = getAppSummary(slug);
        if (!summary) return sendJson(res, 404, { error: 'App not found' });
        const spec = sanitizeSpecForClient(getAppSpec(slug));
        const baseUrl = getEffectiveAppBaseUrl(req, boundPort);
        const appUrl = `${baseUrl}/a/${slug}`;
        const qrDataUrl = await QRCode.toDataURL(appUrl, { width: 280, margin: 2, color: { dark: '#1C2822', light: '#FFFFFF' } });
        return sendJson(res, 200, {
          summary,
          spec,
          appUrl,
          localUrl: `http://localhost:${boundPort}/a/${slug}`,
          qrDataUrl,
          auditLog: getAuditLog(slug, 30),
        });
      }

      const qrImgMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/qr$/);
      if (method === 'GET' && qrImgMatch) {
        const slug = qrImgMatch[1];
        if (!getAppSpec(slug)) return sendJson(res, 404, { error: 'App not found' });
        const baseUrl = getEffectiveAppBaseUrl(req, boundPort);
        const appUrl = `${baseUrl}/a/${slug}`;
        const pngBuf = await QRCode.toBuffer(appUrl, {
          type: 'png',
          width: 280,
          margin: 1,
          color: { dark: '#1C2822', light: '#FFFFFF' },
        });
        setSecurityHeaders(res, false);
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Cache-Control': 'no-cache',
        });
        res.end(pngBuf);
        return;
      }

      const brandingMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/branding$/);
      if (method === 'PATCH' && brandingMatch) {
        const slug = brandingMatch[1];
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const body = await readJsonBody(req);
        const updated = updateAppBranding(slug, body, formatStaffDisplayName(mgr));
        return sendJson(res, 200, updated);
      }

      const customLogoMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/logo$/);
      if (method === 'GET' && customLogoMatch) {
        const slug = customLogoMatch[1];
        const logoFile = getCustomAppLogoFile(slug);
        if (logoFile && serveFile(res, logoFile)) return;
        const spec = getAppSpec(slug);
        const fallback = defaultBrandingForApp(slug, spec?.titleJa || '').logoUrl;
        const relFallback = fallback.replace(/^\/+/, '');
        if (serveFile(res, path.join(publicDir, relFallback))) return;
        return sendJson(res, 404, { error: 'Logo not found' });
      }

      const customUiMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/ui$/);
      if (method === 'GET' && customUiMatch) {
        const slug = customUiMatch[1];
        const rawHtml = getCustomAppUiHtml(slug);
        if (!rawHtml) return sendJson(res, 404, { error: 'Custom UI not generated for this app' });
        const hydrated = injectBridgeIntoUiHtml(rawHtml, slug);
        setSecurityHeaders(res, true);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        res.end(hydrated);
        return;
      }

      const photoUploadMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/photos$/);
      if (method === 'POST' && photoUploadMatch) {
        const slug = photoUploadMatch[1];
        const sessionUser = getRequestUser(req);
        const pin = req.headers['x-clerk-pin'] || '';
        const body = await readJsonBody(req);
        const saved = saveAppPhoto(slug, { dataUrl: body.dataUrl, pin, authenticatedUser: sessionUser });
        return sendJson(res, saved.status, saved);
      }

      const photoGetMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/photos\/([a-z0-9_-]+\.(?:png|jpg|jpeg|webp))$/i);
      if (method === 'GET' && photoGetMatch) {
        const file = getAppPhotoFile(photoGetMatch[1], photoGetMatch[2]);
        if (file && serveFile(res, file)) return;
        return sendJson(res, 404, { error: 'Photo not found' });
      }

      const manifestMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/manifest\.webmanifest$/);
      if (method === 'GET' && manifestMatch) {
        const spec = getAppSpec(manifestMatch[1]);
        if (!spec) return sendJson(res, 404, { error: 'App not found' });
        const branding = {
          ...defaultBrandingForApp(spec.slug, `${spec.titleJa} ${spec.titleEn}`),
          ...(spec.branding || {}),
        };
        setSecurityHeaders(res, false);
        res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
        res.end(
          JSON.stringify({
            name: spec.titleJa,
            short_name: spec.titleJa.slice(0, 12),
            description: branding.taglineJa || spec.titleEn,
            start_url: `/a/${spec.slug}`,
            scope: `/a/${spec.slug}`,
            display: 'standalone',
            background_color: '#F7F6F2',
            theme_color: branding.accentColor || '#1F6448',
            icons: [
              { src: branding.logoUrl || '/mascots/sakuragawa-crest.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
            ],
          })
        );
        return;
      }

      const healthMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/health$/);
      if (method === 'GET' && healthMatch) {
        const summary = getAppSummary(healthMatch[1]);
        if (!summary) return sendJson(res, 404, { error: 'App not found' });
        return sendJson(res, 200, { ok: true, ...summary });
      }

      const exportCsvMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/export\.csv$/);
      if (method === 'GET' && exportCsvMatch) {
        const slug = exportCsvMatch[1];
        const sessionUser = getRequestUser(req);
        const pin = req.headers['x-clerk-pin'] || '';
        const isStaff = Boolean(sessionUser || (pin && verifyClerkPin(slug, pin)));
        const csvRes = exportRecordsCsv(slug, {
          role: isStaff ? 'clerk' : 'public',
          pin,
          authenticatedUser: sessionUser,
        });
        if (csvRes.status !== 200) return sendJson(res, csvRes.status, csvRes);
        setSecurityHeaders(res, false);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${csvRes.filename}"`,
          'Cache-Control': 'no-store',
        });
        res.end(csvRes.csv);
        return;
      }

      const exportMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/export$/);
      if (method === 'GET' && exportMatch) {
        const slug = exportMatch[1];
        const summary = getAppSummary(slug);
        const spec = sanitizeSpecForClient(getAppSpec(slug));
        if (!summary || !spec) return sendJson(res, 404, { error: 'App not found' });
        const sessionUser = getRequestUser(req);
        const pin = req.headers['x-clerk-pin'] || '';
        const isClerk = Boolean(sessionUser || (pin && verifyClerkPin(slug, pin)));
        const dataRes = queryRecords(slug, {
          role: isClerk ? 'clerk' : 'public',
          pin,
          authenticatedUser: sessionUser,
          allowStagingProbe: true,
        });
        const auditLog = getAuditLog(slug, 200);
        res.setHeader('Content-Disposition', `attachment; filename="${slug}-sovereign-pack.json"`);
        return sendJson(res, 200, {
          exportedAt: new Date().toISOString(),
          exportScope: isClerk ? 'full_clerk_records' : 'public_masked_records',
          sovereigntyNote: `100% local SQLite + civic-spec.json — zero vendor lock-in. Copy data/apps/${slug}/prod.sqlite & audit.sqlite to encrypted USB or a second municipal computer for offsite backups.`,
          summary,
          spec,
          records: dataRes.records || [],
          auditLog,
        });
      }

      // === Generated App Runtime Data Endpoints (Public Masked vs Unified Staff Session / Clerk PIN) ===
      const publicRecordsMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/public\/records$/);
      if (method === 'GET' && publicRecordsMatch) {
        const slug = publicRecordsMatch[1];
        const result = queryRecords(slug, {
          role: 'public',
          search: url.searchParams.get('search') || '',
          district: url.searchParams.get('district') || '',
          allowStagingProbe: isInternalProbe(req),
        });
        if (result.status === 200) result.town = getTownProfile();
        return sendJson(res, result.status, result);
      }

      const clerkRecordsMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/clerk\/records$/);
      if (method === 'GET' && clerkRecordsMatch) {
        const slug = clerkRecordsMatch[1];
        const clientKey = getRateLimitKey(req, 'clerk');
        const rl = checkPinRateLimit(clientKey);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          return sendJson(res, 429, { error: `Too many failed PIN attempts. Locked out for ${rl.retryAfterSec}s.` });
        }
        const sessionUser = isInternalProbe(req) ? null : getRequestUser(req);
        const pin = req.headers['x-clerk-pin'] || '';
        const result = queryRecords(slug, {
          role: 'clerk',
          pin,
          authenticatedUser: sessionUser,
          search: url.searchParams.get('search') || '',
          district: url.searchParams.get('district') || '',
          allowStagingProbe: isInternalProbe(req),
        });
        if (result.status === 200) {
          result.town = getTownProfile();
          if (sessionUser) result.authenticatedUser = sessionUser;
        }
        if (result.status === 401) recordPinFailure(clientKey);
        else if (result.status === 200) clearPinFailures(clientKey);
        return sendJson(res, result.status, result);
      }

      const createRecMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/records$/);
      if (method === 'POST' && createRecMatch) {
        const slug = createRecMatch[1];
        const clientKey = getRateLimitKey(req, 'clerk');
        const rl = checkPinRateLimit(clientKey);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          return sendJson(res, 429, { error: `Too many failed PIN attempts. Locked out for ${rl.retryAfterSec}s.` });
        }
        const body = await readJsonBody(req);
        const sessionUser = getRequestUser(req);
        const pin = req.headers['x-clerk-pin'] || '';
        const result = createRecord(slug, body, { pin, authenticatedUser: sessionUser });
        if (result.status === 401) recordPinFailure(clientKey);
        else if (result.status === 201) clearPinFailures(clientKey);
        return sendJson(res, result.status, result);
      }

      const updateRecMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/records\/(\d+)$/);
      if (method === 'PATCH' && updateRecMatch) {
        const slug = updateRecMatch[1];
        const clientKey = getRateLimitKey(req, 'clerk');
        const rl = checkPinRateLimit(clientKey);
        if (!rl.allowed) {
          res.setHeader('Retry-After', String(rl.retryAfterSec));
          return sendJson(res, 429, { error: `Too many failed PIN attempts. Locked out for ${rl.retryAfterSec}s.` });
        }
        const id = updateRecMatch[2];
        const body = await readJsonBody(req);
        const sessionUser = getRequestUser(req);
        const pin = req.headers['x-clerk-pin'] || '';
        const result = updateRecord(slug, id, body, { pin, authenticatedUser: sessionUser });
        if (result.status === 401) recordPinFailure(clientKey);
        else if (result.status === 200) clearPinFailures(clientKey);
        return sendJson(res, result.status, result);
      }

      // === Day-2 Migration (Shadow DB Test -> Ringi Stamp Apply -> 1-Click Rollback) ===
      const day2PlanMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/day2\/plan$/);
      if (method === 'POST' && day2PlanMatch) {
        const slug = day2PlanMatch[1];
        const body = await readJsonBody(req);
        const spec = getAppSpec(slug);
        if (!spec) return sendJson(res, 404, { error: 'App not found' });
        const planned = await planDay2Migration({
          spec,
          requestText: body.requestText || '車椅子介助（needs wheelchair）列を追加',
          forceReplay: forceReplayMode,
        });
        const shadowResult = testShadowMigration(slug, planned.plan);
        return sendJson(res, 200, {
          mode: planned.mode,
          provider: planned.provider,
          plan: planned.plan,
          shadowResult: {
            passed: shadowResult.passed,
            rowsBefore: shadowResult.rowsBefore,
            rowsAfter: shadowResult.rowsAfter,
            rowsLost: shadowResult.rowsLost,
            shadowPrivacyProtected: shadowResult.shadowPrivacyProtected,
            addedFieldVisibility: shadowResult.addedFieldVisibility,
            publicPreviewOfNewCol: shadowResult.publicPreviewOfNewCol,
            sampleMigratedValue: shadowResult.sampleMigratedValue,
            specDiff: shadowResult.specDiff,
          },
        });
      }

      const day2ApplyMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/day2\/apply$/);
      if (method === 'POST' && day2ApplyMatch) {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const slug = day2ApplyMatch[1];
        const body = await readJsonBody(req);
        if (!body.plan) return sendJson(res, 400, { error: 'Migration plan is required' });
        const prevVer = getAppSpec(slug)?.version || 1;
        const applied = applyShadowMigration(slug, {
          plan: body.plan,
          approverName: formatStaffDisplayName(mgr),
        });
        const probeReport = await runRedTeamProbes(slug, internalBase, {
          probeToken: INTERNAL_PROBE_TOKEN,
          resetRateLimitFn: (k) => clearPinFailures(`clerk:probe:${k}`),
        });
        const dbIntegrity = checkAppDbIntegrity(slug);
        saveLastSecurityAudit(slug, { report: probeReport, dbIntegrity });
        if (!probeReport.allPassed) {
          rollbackApp(slug, prevVer, 'machibox-safety-guard');
          return sendJson(res, 400, {
            error: 'Post-migration security probe failed — automatically rolled back to previous version!',
            probeReport,
          });
        }
        return sendJson(res, 200, {
          summary: applied.summary,
          spec: sanitizeSpecForClient(getAppSpec(slug)),
          probeReport,
          auditLog: getAuditLog(slug, 20),
        });
      }

      const rollbackMatch = pathname.match(/^\/api\/apps\/([a-z0-9-]+)\/rollback$/);
      if (method === 'POST' && rollbackMatch) {
        const mgr = enforceManagerAuth(req, res);
        if (!mgr) return;
        const slug = rollbackMatch[1];
        const body = await readJsonBody(req);
        const summary = rollbackApp(slug, body.targetVersion, formatStaffDisplayName(mgr));
        return sendJson(res, 200, {
          summary,
          spec: sanitizeSpecForClient(getAppSpec(slug)),
          auditLog: getAuditLog(slug, 20),
        });
      }

      // === Public Landing Page at `/` (machibox.jp) & Static Assets ===
      const landingIndexPath = path.join(landingDistDir, 'index.html');
      if (method === 'GET' && pathname === '/' && fs.existsSync(landingIndexPath)) {
        setSecurityHeaders(res, true, { allowFonts: true });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
        fs.createReadStream(landingIndexPath).pipe(res);
        return;
      }

      // === Static Assets (landing/dist, dist/, and public/) + Studio (/studio) & App (/a/:slug) SPA ===
      const rel = pathname.replace(/^\/+/, '');
      if (rel && !rel.includes('..')) {
        if (serveFile(res, path.join(distDir, rel))) return;
        if (serveFile(res, path.join(landingDistDir, rel))) return;
        if (serveFile(res, path.join(publicDir, rel))) return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        const appRouteMatch = pathname.match(/^\/a\/([a-z0-9-]+)\/?$/);
        if (appRouteMatch) {
          const slug = appRouteMatch[1];
          const appSpec = getAppSpec(slug);
          let html = fs.readFileSync(indexPath, 'utf8');
          if (appSpec) {
            html = html
              .replace('href="/manifest.webmanifest"', `href="/api/apps/${slug}/manifest.webmanifest"`)
              .replace(/<title>[^<]*<\/title>/, `<title>${String(appSpec.titleJa).replace(/[<>]/g, '')} | MachiBox</title>`);
          }
          setSecurityHeaders(res, true);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(html);
          return;
        }
        if (serveFile(res, indexPath)) return;
      }

      return sendJson(res, 404, { error: `Route not found: ${method} ${pathname}` });
    } catch (err) {
      console.error('[MachiBox Server Error]', err);
      return sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  });
  return server;
}

// Start directly when executed as main entry point (or launched via PM2 fork wrapper)
if (import.meta.url === `file://${process.argv[1]}` || process.env.pm_id !== undefined) {
  const seeded = ensureSakuragawaTownSeeded();
  if (seeded.length > 0) {
    console.log(`[MachiBox] Seeded Niseko Town (ニセコ町) SQLite apps: ${seeded.join(', ')}`);
  }
  const server = createServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[MachiBox] Running on http://localhost:${PORT} (LAN: http://${detectLanIp()}:${PORT})`);
    console.log(`[MachiBox] Active LLM providers: ${getActiveProviders().join(', ') || 'none (Replay Mode)'}`);
  });
}
