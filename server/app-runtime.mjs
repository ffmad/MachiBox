import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { validateCivicSpec, validateMigrationSql, maskValueByPolicy } from './spec-validator.mjs';
import { findEmbeddedMyNumbers } from './kami-excel.mjs';
import { recordAppInBrain } from './gbrain-bridge.mjs';

/**
 * Isolated per-app SQLite Runtime + Append-Only Audit DB + VACUUM INTO Shadow Migration & Instant Rollback.
 *
 * Security invariants:
 * - Clerk PIN is stored as SHA-256 hash in meta.json (NEVER returned in public APIs or summaries!)
 * - audit_log lives in a SEPARATE `audit.sqlite` so DB rollbacks NEVER erase historical audit records!
 * - Public `?search=` queries ONLY fields with `publicVisibility === 'public'` (no blind PII search oracle!)
 * - Unapproved `staging` apps reject normal traffic until stamped 承認 (`meta.status === 'live'`)
 */

const APPS_ROOT = path.resolve(process.cwd(), 'data/apps');
fs.mkdirSync(APPS_ROOT, { recursive: true });

function appDir(slug) { return path.join(APPS_ROOT, slug); }
function dbPath(slug) { return path.join(appDir(slug), 'prod.sqlite'); }
function auditDbPath(slug) { return path.join(appDir(slug), 'audit.sqlite'); }
function specPath(slug) { return path.join(appDir(slug), 'spec.json'); }
function metaPath(slug) { return path.join(appDir(slug), 'meta.json'); }
function historyDir(slug) { return path.join(appDir(slug), 'history'); }

export function hashPin(pin) {
  return crypto.createHash('sha256').update(`machibox_pin_v1:${String(pin ?? '')}`).digest('hex');
}

export function inferDefaultUiConfig(spec = {}) {
  const slug = String(spec.slug || '');
  const title = `${spec.titleJa || ''} ${spec.titleEn || ''}`;
  const fields = Array.isArray(spec.fields) ? spec.fields : [];
  const statusField = fields.find((f) => f.slug === 'evacuation_status' || f.slug === 'status');
  const statusOpts = statusField?.options || [];
  const birthField = fields.find((f) => f.pii === 'birthdate' || /birth|生年月日/i.test(`${f.slug} ${f.label}`));
  const dateField = fields.find((f) => f.type === 'date' && f.slug !== birthField?.slug);
  const medicalField = fields.find((f) => f.pii === 'sensitive_health' || /医療|介護|配慮|支援内容|medical|care/i.test(`${f.slug} ${f.label}`));
  const noteField = fields.find((f) => /plant|issue|next_slot|detail|note|memo|植栽|状況|予定|メモ/i.test(`${f.slug} ${f.label}`));
  const completedStatus = statusOpts.find((o) => /完了|済|予約可|安全確認/.test(o)) || statusOpts[2] || statusOpts[0] || '';
  const urgentStatus = statusOpts.find((o) => /緊急|乾燥|枯れ|要警戒|要確認|不在/.test(o)) || null;

  if (birthField || /evac|hinan|避難|要支援/i.test(`${slug} ${title}`)) {
    return {
      appType: 'evacuation-command',
      heroSubtitleJa: '地区別の避難進捗と75歳以上の高齢者をひと目で把握',
      heroSubtitleEn: 'District triage progress & senior cohort visibility',
      primaryUnitJa: '名',
      dateTrackerField: null,
      dateTrackerLabelJa: '',
      overdueDays: 2,
      ageThreshold: 75,
      completedStatus: completedStatus || '避難完了',
      urgentStatus: urgentStatus || '要緊急支援',
      quickActionLabelJa: '避難完了にする',
      quickActionLabelEn: 'Mark Evacuated',
      highlightField: medicalField?.slug || noteField?.slug || null,
      showDistrictBoard: true,
    };
  }
  if (/bear|wildlife|deer|boar|クマ|熊|ヒグマ|鳥獣/i.test(`${slug} ${title}`)) {
    return {
      appType: 'wildlife-radar',
      heroSubtitleJa: '通学路と山際の目撃警戒・48時間アラートとパトロール進捗',
      heroSubtitleEn: '48h wildlife sightings alert, school-route safety & patrol log',
      primaryUnitJa: '件',
      dateTrackerField: dateField?.slug || null,
      dateTrackerLabelJa: dateField?.label || '目撃日',
      overdueDays: 2,
      ageThreshold: 75,
      completedStatus: completedStatus || '安全確認済',
      urgentStatus: urgentStatus || '要緊急警戒',
      quickActionLabelJa: '🛡️ パトロール済・安全確認を記録',
      quickActionLabelEn: '🛡️ Mark Patrol Verified Safe',
      highlightField: noteField?.slug || fields[2]?.slug || null,
      showDistrictBoard: true,
    };
  }
  if (/water|plant|park|flower|花|水やり|植栽|公園|見守|配食/i.test(`${slug} ${title}`) || dateField) {
    const isWater = /water|plant|flower|花|水やり|植栽|公園/i.test(`${slug} ${title}`);
    return {
      appType: 'care-tracker',
      heroSubtitleJa: isWater
        ? '公園・花壇ごとの最終水やり日と乾き具合を1タップ記録'
        : '地区ごとの最新実施日と経過日数をひと目で管理',
      heroSubtitleEn: isWater
        ? 'Track park beds, last watered date & 1-tap watering log'
        : 'Track last check-in dates, overdue items & 1-tap updates',
      primaryUnitJa: isWater ? '箇所' : '件',
      dateTrackerField: dateField?.slug || null,
      dateTrackerLabelJa: dateField?.label || (isWater ? '最終水やり' : '最終記録'),
      overdueDays: 2,
      ageThreshold: 75,
      completedStatus: completedStatus || (isWater ? '本日水やり済' : '完了'),
      urgentStatus,
      quickActionLabelJa: isWater ? '💧 今すぐ水やり完了を記録' : '✓ 本日の対応完了を記録',
      quickActionLabelEn: isWater ? '💧 Log Watering Now' : '✓ Log Check-in Today',
      highlightField: noteField?.slug || null,
      showDistrictBoard: true,
    };
  }
  if (/facilit|hall|car|vehicle|公民館|公用車|予約|センター/i.test(`${slug} ${title}`)) {
    return {
      appType: 'booking-board',
      heroSubtitleJa: '施設・公用車の空き状況と直近の予定をリアルタイム確認',
      heroSubtitleEn: 'Live availability & upcoming bookings for halls and vehicles',
      primaryUnitJa: '施設',
      dateTrackerField: null,
      dateTrackerLabelJa: '',
      overdueDays: 2,
      ageThreshold: 75,
      completedStatus: completedStatus || '予約可',
      urgentStatus: null,
      quickActionLabelJa: '予約可 / 利用中を切替',
      quickActionLabelEn: 'Toggle Availability',
      highlightField: noteField?.slug || null,
      showDistrictBoard: true,
    };
  }
  return {
    appType: 'field-dispatch',
    heroSubtitleJa: '現場の写真と地区別の進捗をリアルタイム共有',
    heroSubtitleEn: 'Field photos, map pins & live neighborhood dispatch status',
    primaryUnitJa: '件',
    dateTrackerField: dateField?.slug || null,
    dateTrackerLabelJa: dateField?.label || '確認日',
    overdueDays: 3,
    ageThreshold: 75,
    completedStatus: completedStatus || '対応完了',
    urgentStatus,
    quickActionLabelJa: '対応完了にする',
    quickActionLabelEn: 'Mark Resolved',
    highlightField: noteField?.slug || null,
    showDistrictBoard: true,
  };
}

/**
 * Strips sensitive fields (such as clerkPin) from civic-spec before ANY HTTP response!
 */
export function sanitizeSpecForClient(spec) {
  if (!spec) return null;
  const clone = JSON.parse(JSON.stringify(spec));
  if (clone.security) {
    delete clone.security.clerkPin;
  }
  clone.branding = {
    ...defaultBrandingForApp(clone.slug, `${clone.titleJa || ''} ${clone.titleEn || ''}`),
    ...(clone.branding || {}),
  };
  clone.ui = {
    ...inferDefaultUiConfig(clone),
    ...(clone.ui || {}),
  };
  return clone;
}

function openDb(filePath) {
  const db = new DatabaseSync(filePath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return db;
}

function openAuditDb(slug) {
  const p = auditDbPath(slug);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = openDb(p);
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
  return db;
}

export function appendAudit(slug, actor, action, detail) {
  const db = openAuditDb(slug);
  try {
    db.prepare('INSERT INTO audit_log (actor, action, detail) VALUES (?, ?, ?)').run(actor, action, detail);
  } finally {
    db.close();
  }
}

function ensureSafeIdentifier(name) {
  if (!/^[a-z][a-z0-9_]{0,40}$/.test(name)) {
    throw new Error(`Unsafe SQL identifier blocked: ${name}`);
  }
  return name;
}

function createSnapshot(slug, targetPath) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
  const db = openDb(dbPath(slug));
  try {
    const escaped = targetPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
  } finally {
    db.close();
  }
  return targetPath;
}

export function listApps() {
  if (!fs.existsSync(APPS_ROOT)) return [];
  const slugs = fs.readdirSync(APPS_ROOT).filter((d) => fs.existsSync(specPath(d)));
  return slugs.map((slug) => getAppSummary(slug)).filter(Boolean);
}

export function getAppSpec(slug) {
  const p = specPath(slug);
  if (!fs.existsSync(p)) return null;
  const spec = JSON.parse(fs.readFileSync(p, 'utf8'));
  const uiFile = path.join(appDir(slug), 'ui.html');
  if (fs.existsSync(uiFile)) {
    const meta = getAppMeta(slug);
    spec.customUi = {
      enabled: true,
      url: `/api/apps/${slug}/ui`,
      ...(meta.customUi || {}),
    };
  }
  return spec;
}

export function getAppMeta(slug) {
  const p = metaPath(slug);
  if (!fs.existsSync(p)) return { status: 'draft', versions: [], maxVersion: 1 };
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function saveAppMeta(slug, meta) {
  fs.writeFileSync(metaPath(slug), JSON.stringify(meta, null, 2), 'utf8');
}

export function verifyClerkPin(slug, candidatePin) {
  const meta = getAppMeta(slug);
  const spec = getAppSpec(slug);
  if (meta.clerkPinHash) {
    const actual = Buffer.from(hashPin(candidatePin));
    const expected = Buffer.from(meta.clerkPinHash);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  }
  if (spec?.security?.clerkPin) {
    return String(candidatePin || '') === String(spec.security.clerkPin);
  }
  return false;
}

export function defaultBrandingForApp(slug = '', title = '') {
  const s = `${slug} ${title}`.toLowerCase();
  if (/evac|hinan|避難|要支援/.test(s)) {
    return { logoUrl: '/app-icons/evacuation.png', accentColor: '#B83227', taglineJa: '停電時も手元で守る避難支援名簿', taglineEn: 'Offline field roster for neighborhood rescue' };
  }
  if (/road|lamp|道路|街灯|修繕|補修/.test(s)) {
    return { logoUrl: '/app-icons/roads.png', accentColor: '#1E4268', taglineJa: '現場から1タップで進む修繕台帳', taglineEn: '1-tap field log for streetlights & roads' };
  }
  if (/facilit|hall|car|vehicle|公民館|公用車|予約/.test(s)) {
    return { logoUrl: '/app-icons/facilities.png', accentColor: '#6B4F3B', taglineJa: '公民館と公用車のすっきり予約管理', taglineEn: 'Calm booking for halls & town vehicles' };
  }
  if (/plant|water|park|flower|花|水やり|植栽|公園|緑化/.test(s)) {
    return { logoUrl: '/app-icons/watering.png', accentColor: '#1F6448', taglineJa: '花壇と街路樹の水やり当番チェック', taglineEn: 'Daily watering checklist for parks & planters' };
  }
  if (/bear|wildlife|クマ|熊|鳥獣/.test(s)) {
    return { logoUrl: '/app-icons/wildlife.png', accentColor: '#2D4236', taglineJa: '通学路と山際の見守り・出没記録', taglineEn: 'Neighborhood patrol log for wildlife sightings' };
  }
  if (/snow|ice|除雪|雪|凍結/.test(s)) {
    return { logoUrl: '/app-icons/snow.png', accentColor: '#254B6E', taglineJa: '早朝の除雪進捗と凍結パトロール', taglineEn: 'Early-morning snowplow & ice checkpoints' };
  }
  return { logoUrl: '/mascots/sakuragawa-crest.png', accentColor: '#1F6448', taglineJa: '町の業務をやさしく支える専用アプリ', taglineEn: 'Dedicated local town-hall app' };
}

export function getAppSummary(slug) {
  const rawSpec = getAppSpec(slug);
  if (!rawSpec) return null;
  const spec = sanitizeSpecForClient(rawSpec);
  const meta = getAppMeta(slug);
  let rowCount = 0;
  let auditCount = 0;
  let statusCounts = {};
  let updatedAt = meta.approvedAt || null;
  const statusField = (spec.fields || []).find((f) => f.slug === 'evacuation_status' || f.slug === 'status');
  if (fs.existsSync(dbPath(slug))) {
    const db = openDb(dbPath(slug));
    try {
      rowCount = db.prepare('SELECT COUNT(*) AS c FROM records').get().c;
      const latest = db.prepare('SELECT MAX(updated_at) AS u FROM records').get();
      if (latest?.u) updatedAt = latest.u;
      if (statusField) {
        const col = ensureSafeIdentifier(statusField.slug);
        const grouped = db.prepare(`SELECT ${col} AS s, COUNT(*) AS c FROM records GROUP BY ${col}`).all();
        for (const g of grouped) {
          if (g.s) statusCounts[String(g.s)] = Number(g.c || 0);
        }
      }
    } finally {
      db.close();
    }
  }
  if (fs.existsSync(auditDbPath(slug))) {
    const adb = openAuditDb(slug);
    try {
      auditCount = adb.prepare('SELECT COUNT(*) AS c FROM audit_log').get().c;
    } finally {
      adb.close();
    }
  }
  const branding = {
    ...defaultBrandingForApp(slug, `${spec.titleJa} ${spec.titleEn}`),
    ...(spec.branding || {}),
  };
  return {
    slug,
    titleJa: spec.titleJa,
    titleEn: spec.titleEn,
    departmentJa: spec.departmentJa,
    departmentEn: spec.departmentEn,
    version: spec.version || 1,
    theme: spec.theme || 'civic-paper',
    branding,
    status: meta.status || 'draft',
    approvedAt: meta.approvedAt || null,
    approverName: meta.approverName || null,
    pausedAt: meta.pausedAt || null,
    pausedBy: meta.pausedBy || null,
    pausedReason: meta.pausedReason || null,
    lastAudit: meta.lastAudit || null,
    lastBackupAt: meta.lastBackupAt || null,
    updatedAt,
    rowCount,
    auditCount,
    fieldCount: (spec.fields || []).length,
    statusFieldLabel: statusField?.label || '',
    statusOptions: statusField?.options || [],
    statusCounts,
    security: spec.security, // clerkPin stripped!
    customUi: rawSpec.customUi || null,
    versions: meta.versions || [],
  };
}

/**
 * Provision a brand-new municipal app with its own dedicated SQLite DB + separate immutable audit.sqlite.
 */
export function provisionApp({ spec, rows = [], blockedColumns = [], importStats = {} }) {
  const check = validateCivicSpec(spec);
  if (!check.valid) {
    throw new Error(`Spec validation failed: ${check.errors.join('; ')}`);
  }

  let slug = spec.slug;
  // NEVER overwrite or wipe a published live app (preserves field updates & immutable audit.sqlite!)
  if (fs.existsSync(specPath(slug)) && getAppMeta(slug).status === 'live') {
    const base = slug.slice(0, 27);
    let n = 2;
    while (fs.existsSync(specPath(`${base}-${n}`)) && n < 99) n++;
    slug = `${base}-${n}`;
  }
  const rawPin = String(spec.security.clerkPin || '2026');
  const pinHash = hashPin(rawPin);

  // Strip plaintext clerkPin before writing spec.json to disk!
  const storedSpec = sanitizeSpecForClient(spec);
  storedSpec.slug = slug;
  storedSpec.version = 1;

  const dir = appDir(slug);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(historyDir(slug), { recursive: true });

  fs.writeFileSync(specPath(slug), JSON.stringify(storedSpec, null, 2), 'utf8');

  const db = openDb(dbPath(slug));
  try {
    const colDefs = storedSpec.fields.map((f) => `${ensureSafeIdentifier(f.slug)} TEXT DEFAULT ''`).join(', ');
    db.exec(`
      CREATE TABLE records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ${colDefs},
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );
    `);

    const fieldSlugs = storedSpec.fields.map((f) => ensureSafeIdentifier(f.slug));
    const placeholders = fieldSlugs.map(() => '?').join(', ');
    const insertStmt = db.prepare(`INSERT INTO records (${fieldSlugs.join(', ')}) VALUES (${placeholders})`);

    for (const row of rows) {
      const vals = fieldSlugs.map((s) => {
        if (s === 'evacuation_status' && !row[s]) {
          const f = storedSpec.fields.find((x) => x.slug === s);
          return f?.options?.[0] || '未確認';
        }
        return String(row[s] ?? '');
      });
      insertStmt.run(...vals);
    }
  } finally {
    db.close();
  }

  appendAudit(
    slug,
    'machibox-factory',
    'PROVISION_FROM_EXCEL',
    `Imported ${rows.length} rows locally. Refused columns: ${blockedColumns.map((b) => b.label).join(', ') || 'none'}.`
  );

  const now = new Date().toISOString();
  const snapPath = path.join(historyDir(slug), 'v1', 'snapshot.sqlite');
  createSnapshot(slug, snapPath);
  fs.writeFileSync(path.join(historyDir(slug), 'v1', 'spec.json'), JSON.stringify(storedSpec, null, 2));

  // Strip rawPreviewRows before writing meta.json (zero raw Excel cells persisted in meta!)
  const { rawPreviewRows: _omitted, ...safeStats } = importStats || {};

  saveAppMeta(slug, {
    status: 'staging',
    clerkPinHash: pinHash,
    maxVersion: 1,
    createdAt: now,
    lastBackupAt: now,
    approvedAt: null,
    approverName: null,
    blockedColumns,
    importStats: safeStats,
    versions: [
      {
        version: 1,
        createdAt: now,
        summary: `Initial provision (${rows.length} rows from Kami-Excel)`,
        snapshotPath: snapPath,
      },
    ],
  });

  return getAppSummary(slug);
}

export function updateAppSpec(slug, newSpec, auditDetail = 'Updated civic-spec.json') {
  const sanitized = sanitizeSpecForClient(newSpec);
  const check = validateCivicSpec(sanitized, { allowHashedPin: true });
  if (!check.valid) throw new Error(`Invalid spec: ${check.errors.join('; ')}`);
  fs.writeFileSync(specPath(slug), JSON.stringify(sanitized, null, 2), 'utf8');
  appendAudit(slug, 'machibox-security-agent', 'SPEC_PATCHED', auditDetail);
  return sanitized;
}

export function getCustomAppLogoFile(slug) {
  const dir = appDir(slug);
  for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'svg']) {
    const p = path.join(dir, `logo.${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function getAppPhotoFile(slug, filename) {
  if (!/^[a-z0-9_-]+\.(png|jpg|jpeg|webp)$/i.test(String(filename || ''))) return null;
  const p = path.join(appDir(slug), 'photos', filename);
  return fs.existsSync(p) ? p : null;
}

export function saveAppPhoto(slug, { dataUrl, pin = '', authenticatedUser = null } = {}) {
  const spec = getAppSpec(slug);
  if (!spec) return { status: 404, error: 'App not found' };
  const meta = getAppMeta(slug);
  if (meta.status !== 'live') return { status: 403, error: 'App awaiting Ringi approval' };
  if (spec.security.requirePinForFullRoster && !authenticatedUser && !verifyClerkPin(slug, pin)) {
    return { status: 401, error: 'Clerk PIN or staff login required to upload photos' };
  }
  const m = String(dataUrl || '').trim().match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!m) return { status: 400, error: 'Only PNG, JPEG, or WebP images are supported' };
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 2 * 1024 * 1024) return { status: 400, error: 'Photo must be under 2MB' };

  const photosDir = path.join(appDir(slug), 'photos');
  fs.mkdirSync(photosDir, { recursive: true });
  const filename = `ph_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(photosDir, filename), buf);
  if (spec.security.enableAuditLog) {
    appendAudit(slug, formatActorName(authenticatedUser, 'clerk-pin'), 'PHOTO_UPLOADED', `Saved local field photo ${filename}`);
  }
  return { status: 201, url: `/api/apps/${slug}/photos/${filename}`, filename };
}

export function updateAppBranding(slug, patch = {}, actorName = '担当職員') {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const current = {
    ...defaultBrandingForApp(slug, `${spec.titleJa} ${spec.titleEn}`),
    ...(spec.branding || {}),
  };

  let logoUrl = current.logoUrl;
  if (typeof patch.logoBase64 === 'string' && patch.logoBase64.trim()) {
    const m = patch.logoBase64.match(/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i);
    if (!m) throw new Error('Only PNG, JPEG, WebP, or safe SVG logo images are supported');
    const rawMime = m[1].toLowerCase();
    const ext = rawMime === 'jpeg' ? 'jpg' : rawMime === 'svg+xml' ? 'svg' : rawMime;
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 3 * 1024 * 1024) throw new Error('Logo image must be under 3MB');
    if (ext === 'svg') {
      const svgText = buf.toString('utf8');
      if (/<script|\bon[a-z]+\s*=|javascript:|<foreignObject|<iframe/i.test(svgText)) {
        throw new Error('Unsafe SVG logo rejected');
      }
    }
    for (const oldExt of ['png', 'jpg', 'jpeg', 'webp', 'svg']) {
      const oldP = path.join(appDir(slug), `logo.${oldExt}`);
      if (fs.existsSync(oldP)) fs.unlinkSync(oldP);
    }
    fs.writeFileSync(path.join(appDir(slug), `logo.${ext}`), buf);
    logoUrl = `/api/apps/${slug}/logo?t=${Date.now()}`;
  } else if (typeof patch.logoUrl === 'string' && /^\/(app-icons|mascots|api\/apps\/[a-z0-9-]+\/logo)/.test(patch.logoUrl.trim())) {
    logoUrl = patch.logoUrl.trim();
  }

  const accentColor =
    typeof patch.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(patch.accentColor.trim())
      ? patch.accentColor.trim()
      : current.accentColor;

  const theme =
    typeof patch.theme === 'string' && ['civic-paper', 'field-contrast', 'warm-town'].includes(patch.theme)
      ? patch.theme
      : spec.theme || 'civic-paper';

  const taglineJa =
    typeof patch.taglineJa === 'string' ? patch.taglineJa.trim().slice(0, 60) : current.taglineJa;
  const taglineEn =
    typeof patch.taglineEn === 'string' ? patch.taglineEn.trim().slice(0, 80) : current.taglineEn;

  const updated = sanitizeSpecForClient({
    ...spec,
    theme,
    branding: {
      logoUrl,
      accentColor,
      taglineJa,
      taglineEn,
    },
  });
  fs.writeFileSync(specPath(slug), JSON.stringify(updated, null, 2), 'utf8');
  appendAudit(slug, actorName, 'BRANDING_UPDATED', `Updated app logo/theme (${theme}, ${accentColor})`);
  return { spec: updated, summary: getAppSummary(slug) };
}

export function approveAndPublishApp(slug, { approverName = '佐藤 課長（防災福祉課）', ringiSummary = 'Initial security-verified deployment', probeReport = null }) {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const meta = getAppMeta(slug);
  const now = new Date().toISOString();

  const vDir = path.join(historyDir(slug), `v${spec.version || 1}`);
  fs.mkdirSync(vDir, { recursive: true });
  const snapPath = path.join(vDir, 'snapshot.sqlite');
  createSnapshot(slug, snapPath);
  fs.writeFileSync(path.join(vDir, 'spec.json'), JSON.stringify(spec, null, 2));
  fs.writeFileSync(
    path.join(vDir, 'ringi.json'),
    JSON.stringify({ version: spec.version || 1, approverName, approvedAt: now, ringiSummary, probeReport }, null, 2)
  );

  meta.status = 'live';
  meta.approvedAt = now;
  meta.approverName = approverName;
  meta.pausedAt = null;
  meta.pausedBy = null;
  meta.pausedReason = null;
  meta.lastBackupAt = now;
  if (probeReport) {
    meta.lastAudit = {
      ranAt: probeReport.ranAt || now,
      passedCount: probeReport.passedCount,
      totalCount: probeReport.totalCount,
      allPassed: Boolean(probeReport.allPassed),
      dbIntegrityOk: true,
    };
  }
  saveAppMeta(slug, meta);

  appendAudit(slug, approverName, 'RINGI_APPROVED_DEPLOY', `Stamped 承認 (v${spec.version || 1}): ${ringiSummary}`);
  recordAppInBrain(slug, spec, `Stamped 承認 by ${approverName}: ${ringiSummary}`);
  return getAppSummary(slug);
}

/**
 * Run real SQLite PRAGMA quick_check on both prod.sqlite and audit.sqlite for Day-N health monitoring.
 */
export function checkAppDbIntegrity(slug) {
  const checkedAt = new Date().toISOString();
  let prodOk = false;
  let auditOk = true;
  if (fs.existsSync(dbPath(slug))) {
    const db = openDb(dbPath(slug));
    try {
      const row = db.prepare('PRAGMA quick_check').get();
      prodOk = Object.values(row || {})[0] === 'ok';
    } finally {
      db.close();
    }
  }
  if (fs.existsSync(auditDbPath(slug))) {
    const adb = openAuditDb(slug);
    try {
      const row = adb.prepare('PRAGMA quick_check').get();
      auditOk = Object.values(row || {})[0] === 'ok';
    } finally {
      adb.close();
    }
  }
  return { prodOk, auditOk, ok: prodOk && auditOk, checkedAt };
}

export function saveLastSecurityAudit(slug, { report, dbIntegrity = null } = {}) {
  if (!getAppSpec(slug) || !report) return null;
  const meta = getAppMeta(slug);
  meta.lastAudit = {
    ranAt: report.ranAt || new Date().toISOString(),
    passedCount: Number(report.passedCount || 0),
    totalCount: Number(report.totalCount || 6),
    allPassed: Boolean(report.allPassed),
    dbIntegrityOk: dbIntegrity ? Boolean(dbIntegrity.ok) : true,
  };
  saveAppMeta(slug, meta);
  return meta.lastAudit;
}

/**
 * Manager-governed App Lifecycle Transition (`live` <-> `paused`).
 * Paused apps stop field reads/writes with HTTP 423 while preserving sovereign CSV/JSON exports & immutable audit.sqlite.
 */
export function setAppLifecycle(slug, { status, actorName = '佐藤 課長', reason = '' } = {}) {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const meta = getAppMeta(slug);
  if (status !== 'live' && status !== 'paused') {
    throw new Error('Lifecycle status must be "live" or "paused"');
  }
  if (meta.status === 'staging' || meta.status === 'draft') {
    throw new Error('Staging apps must pass Ringi 承認 approval before lifecycle transitions');
  }
  const now = new Date().toISOString();
  meta.status = status;
  if (status === 'paused') {
    meta.pausedAt = now;
    meta.pausedBy = actorName;
    meta.pausedReason = String(reason || '管理者による一時停止（メンテナンス・棚卸し中）').slice(0, 120);
    saveAppMeta(slug, meta);
    appendAudit(slug, actorName, 'APP_PAUSED', `Paused app: ${meta.pausedReason}`);
    recordAppInBrain(slug, spec, `Lifecycle paused by ${actorName}: ${meta.pausedReason}`);
  } else {
    meta.pausedAt = null;
    meta.pausedBy = null;
    meta.pausedReason = null;
    saveAppMeta(slug, meta);
    appendAudit(slug, actorName, 'APP_RESUMED', 'Resumed live service for field staff');
    recordAppInBrain(slug, spec, `Lifecycle resumed to live by ${actorName}`);
  }
  return getAppSummary(slug);
}

function formatActorName(authenticatedUser, fallback = 'clerk-pin') {
  if (!authenticatedUser) return fallback;
  if (authenticatedUser.departmentJa && authenticatedUser.titleJa) {
    return `${authenticatedUser.nameJa}（${authenticatedUser.departmentJa}・${authenticatedUser.titleJa}）`;
  }
  return authenticatedUser.nameJa || authenticatedUser.email || fallback;
}

function calcAgeFromIso(isoStr) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const now = new Date();
  let age = now.getFullYear() - Number(m[1]);
  const monthDiff = now.getMonth() + 1 - Number(m[2]);
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < Number(m[3]))) age--;
  return age >= 0 && age <= 125 ? age : null;
}

function calcDaysSinceIso(isoStr) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((todayUtc - target) / 86400000));
}

/**
 * Privacy-preserving aggregate analytics computed over prod.sqlite rows.
 * Safe to return in BOTH Public Masked and Staff views (zero individual PII ever exposed!).
 */
function computeAppAnalytics(spec, allRows = []) {
  const ui = { ...inferDefaultUiConfig(spec), ...(spec.ui || {}) };
  const fields = spec.fields || [];
  const statusField = fields.find((f) => f.slug === 'evacuation_status' || f.slug === 'status');
  const birthField = fields.find((f) => f.pii === 'birthdate' || /birth|生年月日/i.test(`${f.slug} ${f.label}`));
  const dateFieldSlug = ui.dateTrackerField && fields.some((f) => f.slug === ui.dateTrackerField)
    ? ui.dateTrackerField
    : fields.find((f) => f.type === 'date' && f.slug !== birthField?.slug)?.slug || null;
  const dateFieldObj = dateFieldSlug ? fields.find((f) => f.slug === dateFieldSlug) : null;
  const districtSlug = spec.districtField;
  const overdueDays = Number(ui.overdueDays || 2);
  const ageThreshold = Number(ui.ageThreshold || 75);

  const isCompleted = (s) =>
    !/受付済/.test(s) &&
    ((ui.completedStatus && s === ui.completedStatus) || /完了|水やり済|実施済|確認済|予約可|安全確認/.test(s));
  const isUrgent = (s) => (ui.urgentStatus && s === ui.urgentStatus) || /緊急|乾燥|枯れ|要警戒|要確認|不在|体調/.test(s);
  const isInProgress = (s) => /向かい|中|パトロール|利用中/.test(s);

  let completedCount = 0;
  let urgentCount = 0;
  let inProgressCount = 0;
  let over65 = 0;
  let over75 = 0;
  let over85 = 0;
  let overThreshold = 0;
  let ageSum = 0;
  let ageCount = 0;
  let todayCount = 0;
  let recent48hCount = 0;
  let overdueCount = 0;
  let maxDaysAgo = 0;
  const statusCounts = {};
  const districtMap = new Map();

  for (const r of allRows) {
    const st = statusField ? String(r[statusField.slug] || '') : '';
    if (st) statusCounts[st] = (statusCounts[st] || 0) + 1;
    const comp = isCompleted(st);
    const urg = isUrgent(st);
    const prog = !comp && !urg && isInProgress(st);
    if (comp) completedCount++;
    if (urg) urgentCount++;
    if (prog) inProgressCount++;

    let age = null;
    if (birthField) {
      age = calcAgeFromIso(r[birthField.slug]);
      if (age !== null) {
        ageSum += age;
        ageCount++;
        if (age >= 65) over65++;
        if (age >= 75) over75++;
        if (age >= 85) over85++;
        if (age >= ageThreshold) overThreshold++;
      }
    }

    let isOverdue = false;
    let isRecent48h = false;
    if (dateFieldSlug) {
      const days = calcDaysSinceIso(r[dateFieldSlug]);
      if (days === 0) todayCount++;
      if (days !== null && days <= 1) {
        isRecent48h = true;
        recent48hCount++;
      }
      if (days === null || days >= overdueDays) {
        isOverdue = true;
        overdueCount++;
      }
      if (days !== null && days > maxDaysAgo) maxDaysAgo = days;
    }

    if (districtSlug && r[districtSlug]) {
      const dName = String(r[districtSlug]);
      if (!districtMap.has(dName)) {
        districtMap.set(dName, { district: dName, total: 0, completed: 0, inProgress: 0, urgent: 0, over65: 0, over75: 0, over85: 0, overdueCount: 0, recent48hCount: 0 });
      }
      const entry = districtMap.get(dName);
      entry.total++;
      if (comp) entry.completed++;
      if (prog) entry.inProgress++;
      if (urg) entry.urgent++;
      if (age !== null) {
        if (age >= 65) entry.over65++;
        if (age >= 75) entry.over75++;
        if (age >= 85) entry.over85++;
      }
      if (isOverdue) entry.overdueCount++;
      if (isRecent48h) entry.recent48hCount++;
    }
  }

  const total = allRows.length;
  const districtBreakdown = [...districtMap.values()].map((d) => ({
    ...d,
    pct: d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0,
  }));

  return {
    total,
    completedCount,
    completionPct: total > 0 ? Math.round((completedCount / total) * 100) : 0,
    inProgressCount,
    urgentCount,
    statusCounts,
    ageStats: {
      hasAgeData: Boolean(birthField && ageCount > 0),
      threshold: ageThreshold,
      over65,
      over75,
      over85,
      overThreshold,
      avgAge: ageCount > 0 ? Math.round(ageSum / ageCount) : null,
    },
    dateStats: {
      hasDateTracker: Boolean(dateFieldSlug),
      dateField: dateFieldSlug,
      dateLabel: dateFieldObj?.label || ui.dateTrackerLabelJa || '最終記録',
      overdueDays,
      todayCount,
      recent48hCount,
      overdueCount,
      maxDaysAgo,
    },
    districtBreakdown,
  };
}

/**
 * Query records with strict Ringi staging gate, unified Staff Session OR PIN hash verification,
 * and zero-oracle public search (public `?search=` searches ONLY `publicVisibility === 'public'` columns!).
 */
export function queryRecords(slug, { role = 'public', pin = '', search = '', district = '', allowStagingProbe = false, authenticatedUser = null }) {
  const spec = getAppSpec(slug);
  if (!spec) return { status: 404, error: 'App not found' };
  const meta = getAppMeta(slug);

  // Enforce Ringi staging gate & Manager lifecycle pause gate
  if (meta.status === 'paused' && !allowStagingProbe) {
    return {
      status: 423,
      paused: true,
      pausedBy: meta.pausedBy || '',
      pausedAt: meta.pausedAt || '',
      pausedReason: meta.pausedReason || '',
      spec: sanitizeSpecForClient(spec),
      error: 'このアプリは現在、役場管理者により一時停止（メンテナンス中）です。再開やCSV出力は管理画面から行えます。',
    };
  }
  if (meta.status !== 'live' && !allowStagingProbe) {
    return {
      status: 403,
      error: 'App is in STAGING and awaiting Ringi 承認 approval stamp (稟議承認前のため公開停止中)',
    };
  }

  if (role === 'clerk' && spec.security.requirePinForFullRoster) {
    if (!authenticatedUser && !verifyClerkPin(slug, pin)) {
      appendAudit(slug, 'anonymous', 'AUTH_BLOCKED_401', 'Rejected unauthenticated/invalid PIN request to clerk roster');
      return { status: 401, error: 'Clerk PIN or staff login required (職員ログインまたは職員PIN認証が必要です)' };
    }
  }

  const db = openDb(dbPath(slug));
  try {
    const allRowsForAnalytics = db.prepare('SELECT * FROM records ORDER BY id DESC').all();
    const analytics = computeAppAnalytics(spec, allRowsForAnalytics);

    const fieldSlugs = spec.fields.map((f) => ensureSafeIdentifier(f.slug));
    // Anti-Search-Oracle: when role === 'public' and maskPiiInPublic is ON, ONLY search truly public columns!
    const searchableSlugs =
      role === 'public' && spec.security.maskPiiInPublic
        ? spec.fields.filter((f) => f.publicVisibility === 'public').map((f) => ensureSafeIdentifier(f.slug))
        : fieldSlugs;

    const whereClauses = [];
    const params = [];

    if (district && spec.districtField && fieldSlugs.includes(spec.districtField)) {
      whereClauses.push(`${ensureSafeIdentifier(spec.districtField)} = ?`);
      params.push(district);
    }
    if (search) {
      if (searchableSlugs.length === 0) {
        return { status: 200, spec: sanitizeSpecForClient(spec), records: [], total: 0, analytics };
      }
      const likeExprs = searchableSlugs.map((c) => `${c} LIKE ?`).join(' OR ');
      whereClauses.push(`(${likeExprs})`);
      for (let i = 0; i < searchableSlugs.length; i++) params.push(`%${search}%`);
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const rows = whereSql ? db.prepare(`SELECT * FROM records ${whereSql} ORDER BY id DESC`).all(...params) : allRowsForAnalytics;

    if (spec.security.enableAuditLog) {
      appendAudit(
        slug,
        role === 'clerk' ? formatActorName(authenticatedUser, 'clerk-pin') : 'public-view',
        role === 'clerk' ? 'READ_FULL_ROSTER' : 'READ_PUBLIC_SUMMARY',
        `Viewed ${rows.length} ${role} records${search ? ` (search="${search.slice(0, 30)}")` : ''}`
      );
    }

    const outputRows =
      role === 'public' && spec.security.maskPiiInPublic
        ? rows.map((row) => {
            const masked = { id: row.id, updated_at: row.updated_at };
            for (const f of spec.fields) {
              masked[f.slug] = maskValueByPolicy(row[f.slug], f);
            }
            return masked;
          })
        : rows;

    return {
      status: 200,
      spec: sanitizeSpecForClient(spec),
      records: outputRows,
      total: outputRows.length,
      analytics,
    };
  } finally {
    db.close();
  }
}

function escapeCsvCell(val) {
  let s = String(val ?? '');
  // Neutralize spreadsheet formula injection (=, +, @, tab, CR) without touching normal Japanese text or phone numbers
  if (/^[=+@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generate UTF-8 BOM CSV (`\uFEFF`) so Japanese Excel opens town records with zero mojibake.
 */
export function exportRecordsCsv(slug, { role = 'public', pin = '', authenticatedUser = null } = {}) {
  const res = queryRecords(slug, { role, pin, authenticatedUser, allowStagingProbe: true });
  if (res.status !== 200) return res;
  const spec = res.spec;
  const headers = ['ID', ...(spec.fields || []).map((f) => f.label), '更新日時'];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of res.records || []) {
    const cells = [
      row.id,
      ...(spec.fields || []).map((f) => row[f.slug] ?? ''),
      row.updated_at || '',
    ];
    lines.push(cells.map(escapeCsvCell).join(','));
  }
  appendAudit(
    slug,
    formatActorName(authenticatedUser, role === 'clerk' ? 'clerk-pin' : 'public-view'),
    'EXPORT_CSV',
    `Exported ${res.records.length} ${role === 'clerk' ? 'full' : 'masked'} rows to Excel UTF-8 BOM CSV`
  );
  return {
    status: 200,
    filename: `${slug}.csv`,
    csv: `\uFEFF${lines.join('\r\n')}\r\n`,
  };
}

export function createRecord(slug, payload, { pin = '', authenticatedUser = null } = {}) {
  const spec = getAppSpec(slug);
  if (!spec) return { status: 404, error: 'App not found' };
  const meta = getAppMeta(slug);
  if (meta.status === 'paused') return { status: 423, paused: true, error: 'このアプリは一時停止中のため新規登録できません' };
  if (meta.status !== 'live') return { status: 403, error: 'App awaiting Ringi approval' };
  if (spec.security.requirePinForFullRoster && !authenticatedUser && !verifyClerkPin(slug, pin)) {
    return { status: 401, error: 'Clerk PIN or staff login required to create records' };
  }

  for (const [k, v] of Object.entries(payload || {})) {
    if (findEmbeddedMyNumbers(v).length > 0) {
      return { status: 400, error: `My Number detected in field "${k}" — prohibited by My Number Act (番号法)` };
    }
  }

  const db = openDb(dbPath(slug));
  try {
    const fieldSlugs = spec.fields.map((f) => ensureSafeIdentifier(f.slug));
    const vals = fieldSlugs.map((s) => String(payload?.[s] ?? ''));
    const placeholders = fieldSlugs.map(() => '?').join(', ');
    const info = db.prepare(`INSERT INTO records (${fieldSlugs.join(', ')}) VALUES (${placeholders})`).run(...vals);

    if (spec.security.enableAuditLog) {
      appendAudit(slug, formatActorName(authenticatedUser, 'clerk-pin'), 'CREATE_RECORD', `Created record #${info.lastInsertRowid}`);
    }
    const created = db.prepare('SELECT * FROM records WHERE id = ?').get(info.lastInsertRowid);
    return { status: 201, record: created };
  } finally {
    db.close();
  }
}

const EVAC_STATUS_RANK = {
  未確認: 0,
  支援向かい中: 1,
  避難完了: 2,
  要緊急支援: 3, // Emergency ALWAYS wins in offline conflict resolution!
};

export function updateRecord(slug, id, payload, { pin = '', forceDowngrade = false, authenticatedUser = null } = {}) {
  const spec = getAppSpec(slug);
  if (!spec) return { status: 404, error: 'App not found' };
  const meta = getAppMeta(slug);
  if (meta.status === 'paused') return { status: 423, paused: true, error: 'このアプリは一時停止中のため更新できません' };
  if (meta.status !== 'live') return { status: 403, error: 'App awaiting Ringi approval' };
  if (spec.security.requirePinForFullRoster && !authenticatedUser && !verifyClerkPin(slug, pin)) {
    return { status: 401, error: 'Clerk PIN or staff login required to update records' };
  }

  for (const [k, v] of Object.entries(payload || {})) {
    if (findEmbeddedMyNumbers(v).length > 0) {
      return { status: 400, error: `My Number detected in "${k}" — prohibited` };
    }
  }

  const allowed = new Set(spec.fields.map((f) => f.slug));
  const entries = Object.entries(payload || {}).filter(([k]) => allowed.has(k));
  if (entries.length === 0) return { status: 400, error: 'No valid updatable fields provided' };

  const db = openDb(dbPath(slug));
  try {
    const existing = db.prepare('SELECT * FROM records WHERE id = ?').get(Number(id));
    if (!existing) return { status: 404, error: 'Record not found' };

    let conflictProtected = false;
    const filteredEntries = entries.filter(([k, newVal]) => {
      if (k === 'evacuation_status' && !forceDowngrade) {
        const curRank = EVAC_STATUS_RANK[String(existing[k] || '')];
        const nextRank = EVAC_STATUS_RANK[String(newVal || '')];
        if (curRank !== undefined && nextRank !== undefined && nextRank < curRank) {
          conflictProtected = true;
          return false; // Prevent stale offline replay from downgrading 避難完了 or 要緊急支援!
        }
      }
      return true;
    });

    if (filteredEntries.length > 0) {
      const setSql = filteredEntries.map(([k]) => `${ensureSafeIdentifier(k)} = ?`).join(', ');
      const vals = filteredEntries.map(([, v]) => String(v ?? ''));
      db.prepare(`UPDATE records SET ${setSql}, updated_at = datetime('now') WHERE id = ?`).run(...vals, Number(id));
    }

    if (spec.security.enableAuditLog) {
      appendAudit(
        slug,
        formatActorName(authenticatedUser, 'clerk-pin'),
        conflictProtected ? 'OFFLINE_CONFLICT_PROTECTED' : 'UPDATE_RECORD',
        conflictProtected
          ? `Protected record #${id}: blocked stale downgrade of evacuation_status from "${existing.evacuation_status}"`
          : `Updated record #${id} (${filteredEntries.map(([k]) => k).join(', ')})`
      );
    }
    const updated = db.prepare('SELECT * FROM records WHERE id = ?').get(Number(id));
    return { status: 200, record: updated, conflictProtected };
  } finally {
    db.close();
  }
}

export function getAuditLog(slug, limit = 40) {
  if (!fs.existsSync(auditDbPath(slug))) return [];
  const db = openAuditDb(slug);
  try {
    return db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit);
  } finally {
    db.close();
  }
}

export function getAuditCount(slug) {
  if (!fs.existsSync(auditDbPath(slug))) return 0;
  const db = openAuditDb(slug);
  try {
    return db.prepare('SELECT COUNT(*) AS c FROM audit_log').get().c;
  } finally {
    db.close();
  }
}

/**
 * Direct disk & SQLite scan proving ZERO valid 12-digit My Numbers exist in prod.sqlite OR meta.json!
 */
export function verifyZeroMyNumbersInDb(slug) {
  const db = openDb(dbPath(slug));
  try {
    const cols = db.prepare('PRAGMA table_info(records)').all();
    const badCols = cols.filter((c) => /my_?number|マイナンバー|個人番号/i.test(c.name));
    const rows = db.prepare('SELECT * FROM records').all();
    let badCells = 0;
    for (const r of rows) {
      for (const [k, v] of Object.entries(r)) {
        if (k === 'id' || k === 'created_at' || k === 'updated_at') continue;
        if (findEmbeddedMyNumbers(v).length > 0) badCells++;
      }
    }
    // Also scan meta.json on disk!
    let metaLeaks = 0;
    if (fs.existsSync(metaPath(slug))) {
      const metaRaw = fs.readFileSync(metaPath(slug), 'utf8');
      metaLeaks = findEmbeddedMyNumbers(metaRaw).length;
    }
    return {
      pass: badCols.length === 0 && badCells === 0 && metaLeaks === 0,
      scannedRows: rows.length,
      scannedColumns: cols.length,
      badCols: badCols.map((c) => c.name),
      badCells,
      metaLeaks,
    };
  } finally {
    db.close();
  }
}

/**
 * Extract ground-truth sensitive PII sample values directly from SQLite for dynamic red-team verification.
 */
const PLACEHOLDER_DEFAULTS = new Set(['未確認', '未入力', '不要', 'なし', '通常', '—', '-']);

export function getRawPiiSamplesForProbe(slug) {
  const spec = getAppSpec(slug);
  if (!spec || !fs.existsSync(dbPath(slug))) return { piiValues: [], clerkOnlyValues: [] };
  const db = openDb(dbPath(slug));
  try {
    const rows = db.prepare('SELECT * FROM records LIMIT 5').all();
    const piiValues = [];
    const clerkOnlyValues = [];
    for (const f of spec.fields) {
      if (f.pii === 'none') continue;
      for (const r of rows) {
        const val = String(r[f.slug] || '').trim();
        if (val.length >= 3 && !PLACEHOLDER_DEFAULTS.has(val)) {
          piiValues.push({ field: f.slug, pii: f.pii, value: val });
          if (f.pii === 'sensitive_health' || f.pii === 'phone' || f.publicVisibility === 'clerk_only') {
            clerkOnlyValues.push({ field: f.slug, value: val });
          }
          break;
        }
      }
    }
    return { piiValues, clerkOnlyValues };
  } finally {
    db.close();
  }
}

/**
 * DAY-2 MIGRATION — STEP A: Test on REAL SQLite Shadow Clone (`VACUUM INTO shadow.sqlite`)
 */
export function testShadowMigration(slug, plan) {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const meta = getAppMeta(slug);

  const sqlCheck = validateMigrationSql(plan.sql);
  if (!sqlCheck.valid) {
    throw new Error(`Unsafe migration SQL rejected: ${sqlCheck.error}`);
  }

  const nextVersion = Math.max(meta.maxVersion || spec.version || 1, spec.version || 1) + 1;
  const candidateSpec = JSON.parse(JSON.stringify(spec));
  candidateSpec.version = nextVersion;
  candidateSpec.fields.push({
    slug: plan.field.slug,
    label: plan.field.label,
    type: plan.field.type || 'text',
    options: plan.field.options,
    pii: plan.field.pii || 'none',
    publicVisibility: plan.field.publicVisibility || 'clerk_only',
    required: false,
  });

  const specCheck = validateCivicSpec(candidateSpec, { allowHashedPin: true });
  if (!specCheck.valid) {
    throw new Error(`Candidate spec invalid: ${specCheck.errors.join('; ')}`);
  }

  const shadowFile = path.join(appDir(slug), 'shadow.sqlite');
  createSnapshot(slug, shadowFile);

  const shadowDb = openDb(shadowFile);
  let rowsBefore = 0;
  let rowsAfter = 0;
  let sampleValue = '';
  try {
    rowsBefore = shadowDb.prepare('SELECT COUNT(*) AS c FROM records').get().c;
    for (const stmt of sqlCheck.statements) {
      shadowDb.exec(stmt);
    }
    rowsAfter = shadowDb.prepare('SELECT COUNT(*) AS c FROM records').get().c;
    const col = ensureSafeIdentifier(plan.field.slug);
    const first = shadowDb.prepare(`SELECT ${col} AS v FROM records LIMIT 1`).get();
    sampleValue = first?.v ?? '';
  } finally {
    shadowDb.close();
  }

  // Verify PII privacy masking on the newly added column on shadow DB BEFORE approval!
  const addedFieldSpec = candidateSpec.fields[candidateSpec.fields.length - 1];
  const publicPreviewOfNewCol = maskValueByPolicy('車椅子あり（2名介助）', addedFieldSpec);
  const shadowPrivacyProtected =
    addedFieldSpec.pii === 'none' || !publicPreviewOfNewCol.includes('車椅子あり');

  return {
    passed: rowsBefore === rowsAfter && shadowPrivacyProtected,
    rowsBefore,
    rowsAfter,
    rowsLost: Math.max(0, rowsBefore - rowsAfter),
    shadowPrivacyProtected,
    addedFieldVisibility: addedFieldSpec.publicVisibility,
    publicPreviewOfNewCol,
    shadowDbPath: shadowFile,
    sampleMigratedValue: sampleValue,
    sqlStatements: sqlCheck.statements,
    candidateSpec,
    specDiff: {
      fromVersion: spec.version || 1,
      toVersion: nextVersion,
      addedField: plan.field,
      sql: plan.sql,
    },
  };
}

export function applyShadowMigration(slug, { plan, approverName = '佐藤 課長（防災福祉課）' }) {
  const shadowResult = testShadowMigration(slug, plan);
  if (!shadowResult.passed) {
    throw new Error('Shadow migration verification failed — refusing to touch production DB');
  }

  const currentSpec = getAppSpec(slug);
  const prevVersion = currentSpec.version || 1;
  const nextVersion = shadowResult.candidateSpec.version;
  const now = new Date().toISOString();

  // Save pre-mutation rollback snapshot of prevVersion
  const prevSnap = path.join(historyDir(slug), `v${prevVersion}`, 'snapshot.sqlite');
  createSnapshot(slug, prevSnap);
  fs.writeFileSync(path.join(historyDir(slug), `v${prevVersion}`, 'spec.json'), JSON.stringify(currentSpec, null, 2));

  // Apply verified additive SQL statements to prod.sqlite (idempotent if column already exists from prior rollback)
  const db = openDb(dbPath(slug));
  try {
    const existingCols = new Set(db.prepare('PRAGMA table_info(records)').all().map((c) => c.name));
    for (const stmt of shadowResult.sqlStatements) {
      const m = stmt.match(/ADD\s+COLUMN\s+([a-z][a-z0-9_]{0,40})/i);
      if (m && existingCols.has(m[1])) continue;
      db.exec(stmt);
    }
  } finally {
    db.close();
  }

  // Record in SEPARATE immutable audit.sqlite!
  appendAudit(
    slug,
    approverName,
    'DAY2_MIGRATION_APPLIED',
    `Stamped 承認 (v${prevVersion} → v${nextVersion}): ${plan.ringiTitleJa} | ${shadowResult.rowsAfter} rows migrated, 0 lost`
  );

  fs.writeFileSync(specPath(slug), JSON.stringify(shadowResult.candidateSpec, null, 2), 'utf8');
  const nextDir = path.join(historyDir(slug), `v${nextVersion}`);
  fs.mkdirSync(nextDir, { recursive: true });
  const nextSnap = path.join(nextDir, 'snapshot.sqlite');
  createSnapshot(slug, nextSnap);
  fs.writeFileSync(path.join(nextDir, 'spec.json'), JSON.stringify(shadowResult.candidateSpec, null, 2));
  fs.writeFileSync(
    path.join(nextDir, 'ringi.json'),
    JSON.stringify({ version: nextVersion, approverName, approvedAt: now, plan, shadowResult: { rowsBefore: shadowResult.rowsBefore, rowsAfter: shadowResult.rowsAfter, rowsLost: 0 } }, null, 2)
  );

  const meta = getAppMeta(slug);
  meta.maxVersion = Math.max(meta.maxVersion || 1, nextVersion);
  meta.lastBackupAt = now;
  meta.approvedAt = now;
  meta.approverName = approverName;
  meta.versions = [
    ...(meta.versions || []).filter((v) => v.version !== nextVersion),
    {
      version: nextVersion,
      createdAt: now,
      summary: `${plan.ringiTitleJa} (${shadowResult.rowsAfter} rows, 0 lost)`,
      snapshotPath: nextSnap,
    },
  ];
  saveAppMeta(slug, meta);

  recordAppInBrain(slug, shadowResult.candidateSpec, `Day-2 Migration v${nextVersion}: ${plan.ringiTitleJa} (0 rows lost)`);
  return { summary: getAppSummary(slug), shadowResult };
}

/**
 * Non-Destructive 1-Click Rollback ("Rollback NEVER loses field rescue updates!"):
 * Because MachiBox enforces strictly additive schema migrations (ALTER TABLE ADD COLUMN),
 * rolling back reverts civic-spec.json to v<targetVersion> (hiding the new column immediately)
 * while KEEPING prod.sqlite live resident/rescue updates AND immutable audit.sqlite 100% intact!
 */
export function rollbackApp(slug, targetVersion, approverName = '佐藤 課長（防災福祉課）') {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const currentVersion = spec.version || 1;
  const vNum = targetVersion == null ? Math.max(1, currentVersion - 1) : Number(targetVersion);
  if (!Number.isInteger(vNum) || vNum < 1) {
    throw new Error('targetVersion must be a positive integer');
  }

  const vDir = path.join(historyDir(slug), `v${vNum}`);
  const oldSpecFile = path.join(vDir, 'spec.json');
  if (!fs.existsSync(oldSpecFile)) {
    throw new Error(`Rollback spec v${vNum} not found`);
  }

  const restoredSpec = JSON.parse(fs.readFileSync(oldSpecFile, 'utf8'));
  fs.writeFileSync(specPath(slug), JSON.stringify(restoredSpec, null, 2), 'utf8');

  appendAudit(
    slug,
    approverName,
    'ROLLBACK_EXECUTED',
    `Rolled back schema spec from v${currentVersion} → v${vNum} (zero resident/rescue data lost; immutable audit.sqlite preserved)`
  );

  const meta = getAppMeta(slug);
  meta.lastRollbackAt = new Date().toISOString();
  saveAppMeta(slug, meta);

  recordAppInBrain(slug, restoredSpec, `Non-destructive rollback v${currentVersion} → v${vNum} (0 resident updates lost)`);
  return getAppSummary(slug);
}

/**
 * Manager-Verified Safe App Deletion:
 * Requires exact slug confirmation, writes final APP_DELETED entry to immutable audit.sqlite,
 * and archives the app folder into `data/trash/<slug>-<ts>` (preserving local municipal audit records)
 * while removing it cleanly from active `data/apps/`.
 */
export function deleteApp(slug, { actorName = '課長', confirmSlug = '' } = {}) {
  const cleanSlug = String(slug || '').trim();
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(cleanSlug)) {
    return { status: 400, error: 'Invalid app slug' };
  }
  const spec = getAppSpec(cleanSlug);
  if (!spec) return { status: 404, error: 'App not found' };
  if (String(confirmSlug || '').trim() !== cleanSlug) {
    return { status: 400, error: `確認用アプリID（${cleanSlug}）が一致しません / Confirmation slug mismatch` };
  }

  appendAudit(cleanSlug, actorName, 'APP_DELETED', `Manager verified deletion of "${spec.titleJa}" (${cleanSlug})`);

  const srcDir = appDir(cleanSlug);
  const trashRoot = path.resolve(process.cwd(), 'data/trash');
  fs.mkdirSync(trashRoot, { recursive: true });
  const archivedDir = path.join(trashRoot, `${cleanSlug}-${Date.now()}`);
  try {
    fs.renameSync(srcDir, archivedDir);
  } catch {
    fs.cpSync(srcDir, archivedDir, { recursive: true });
    fs.rmSync(srcDir, { recursive: true, force: true });
  }
  return { status: 200, ok: true, deletedSlug: cleanSlug, archivedAt: archivedDir };
}

/**
 * Save a validated AI-generated bespoke standalone UI (`data/apps/<slug>/ui.html`)
 * and record its provenance in meta.json + immutable audit.sqlite.
 */
export function saveCustomAppUi(
  slug,
  { html, provider = 'Gemini', architecture = 'interactive-map', architectureLabelJa = '', actorName = 'machibox-factory' } = {}
) {
  const spec = getAppSpec(slug);
  if (!spec) throw new Error(`App not found: ${slug}`);
  const file = path.join(appDir(slug), 'ui.html');
  fs.writeFileSync(file, String(html || ''), 'utf8');
  const now = new Date().toISOString();
  const customUi = {
    enabled: true,
    provider: String(provider || 'Gemini'),
    architecture: String(architecture || 'interactive-map'),
    architectureLabelJa: String(architectureLabelJa || ''),
    generatedAt: now,
    bytes: Buffer.byteLength(String(html || ''), 'utf8'),
    url: `/api/apps/${slug}/ui`,
  };
  const meta = getAppMeta(slug);
  meta.customUi = customUi;
  saveAppMeta(slug, meta);
  appendAudit(slug, actorName, 'CUSTOM_UI_GENERATED', `Generated bespoke UI (${customUi.architecture}) via ${customUi.provider} (${customUi.bytes} bytes)`);
  return { customUi, summary: getAppSummary(slug) };
}

export function getCustomAppUiHtml(slug) {
  const file = path.join(appDir(slug), 'ui.html');
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, 'utf8');
}
