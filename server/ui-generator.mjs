/**
 * server/ui-generator.mjs
 *
 * Real AI-generated bespoke standalone frontend (`data/apps/<slug>/ui.html`)
 * compiled on top of MachiBox's hardened sovereign backend.
 *
 * Security & Reliability Guarantees:
 * - Backend still enforces SQLite persistence, PII masking on /public/records,
 *   Manager/Clerk PIN + session cookie auth, rate limiting, and audit.sqlite.
 * - Server injects a verified `window.MachiBox` runtime SDK so generated UIs
 *   never guess auth headers, PIN modals, or CRUD routes.
 * - Server validates HTML structure, zero external <script src>, presence of
 *   MachiBox.onData live binding, and parses every <script> block with Node's
 *   `vm.Script` before writing ui.html to disk.
 */

import vm from 'node:vm';

function getKey(name) {
  return (process.env[name] || '').trim();
}

export const ARCHITECTURE_PROFILES = {
  'interactive-map': {
    id: 'interactive-map',
    labelJa: 'インタラクティブ警戒マップ型',
    labelEn: 'Interactive Town Radar Map',
    paletteJa: 'ダークレーダー・高コントラスト',
    promptBrief: `LAYOUT ARCHITECTURE: INTERACTIVE TOWN RADAR / LOCATION MAP (DARK TACTICAL THEME).
- Visual World: Deep midnight radar slate background (#0B1220), elevated dark cards (#111B2E) with subtle crisp borders (rgba(148,163,184,0.18)), bright high-contrast white text (#F8FAFC), glowing vermilion red (#EF4444) for urgent/recent alerts, amber (#F59E0B) for active patrols, emerald (#10B981) for verified safe areas.
- Hero Structure:
  1. Compact sleek dark tactical top bar with the app logo image (36x36 rounded), Japanese title, live pulsing status indicator pill, Staff/Public segmented toggle, "+ 追加" button (when staff), CSV button (when staff), and subtle "標準表示" switch.
  2. Urgent alert banner (when urgent or recent 48h records exist) styled like a high-contrast emergency ticker.
  3. SPLIT TWO-COLUMN MAIN WORKSPACE on desktop (stacked cleanly on mobile):
     - LEFT/MAIN (55%): A rich, custom interactive SVG Town Map (viewBox="0 0 640 420") showing stylized topographic contours, town river/road paths, labeled quartier/district polygons derived dynamically from the records' districts, radar concentric sweep rings, and LIVE DATA-DRIVEN CLICKABLE PINS placed inside each record's district zone! Urgent or <=48h pins pulse with animated red SVG rings. Clicking a pin selects that record and filters/highlights it in the right feed; clicking a district polygon filters by district! Include a map legend bar at the bottom of the map.
     - RIGHT (45%): Scrollable Live Sighting / Field Incident Feed with district filter chips and status filter pills. Each card shows crisp severity badge, recency pill (e.g. "本日" / "2日前"), highlighted alert note, Google Maps jump link (MachiBox.mapUrl(rec)), and a prominent 1-tap action button calling MachiBox.patch(rec.id, ...) when in Staff mode (plus Edit button).`,
  },
  'botanical-rings': {
    id: 'botanical-rings',
    labelJa: 'ボタニカル水やりリング型',
    labelEn: 'Botanical Moisture Rings Dashboard',
    paletteJa: 'ボタニカルグリーン・和モダン',
    promptBrief: `LAYOUT ARCHITECTURE: BOTANICAL WATERING & CARE RING DASHBOARD (SUNLIT FRESH NATURE THEME).
- Visual World: Fresh sunlit sage-linen canvas (#F0F5F1), crisp white rounded floating cards (#FFFFFF) with soft botanical elevation shadows, deep forest emerald (#15803D) primary ink/accents, bright aqua-sky (#0284C7) water gauges, warm terracotta-orange (#EA580C) overdue alerts.
- Hero Structure:
  1. Airy botanical top navigation bar with the app logo (40x40 rounded), app title, subtitle, Staff/Public segmented toggle, "+ 追加" & CSV buttons (when staff), and subtle "標準表示" toggle.
  2. HERO HYDRATION SUMMARY CARD: Soft emerald-to-teal gradient banner with a large circular SVG overall completion dial on the left, live summary stats ("要水やり", "本日完了", "総箇所数"), and large tactile filter tabs ("⚠️ 要水やり優先", "すべて", plus district pills).
  3. MAIN CANVAS: A responsive 2-to-3 column grid of VISUAL BOTANICAL CARE TILES (completely unlike a flat table!). Every tile features:
     - Top photo strip if rec has a safe photo_url, OR a soft botanical colored header band.
     - A prominent CIRCULAR SVG MOISTURE / FRESHNESS RING (radius 28, stroke-dasharray animated) computed live from MachiBox.daysAgo(rec[dateField]): 0-1 days = 95% full aqua/emerald ("本日・潤い十分"), 2-3 days = 55% amber ("まもなく水やり"), 4+ days = 18% terracotta red ("要水やり・急ぎ")!
     - Days-since-last-care badge, plant/park care note highlight box, district pill, Map button.
     - Full-width tactile 1-tap button at the bottom of the tile ("💧 今すぐ水やり完了を記録") when in Staff mode that updates the status to completed AND sets the date tracker field to today's YYYY-MM-DD via MachiBox.patch(...) so the circular ring visibly fills to 100% live!`,
  },
  'split-command': {
    id: 'split-command',
    labelJa: '防災コマンド・2ペイン指揮盤',
    labelEn: 'Emergency 2-Pane Command Console',
    paletteJa: '防災ネイビー＆朱赤コントラスト',
    promptBrief: `LAYOUT ARCHITECTURE: 2-PANE MUNICIPAL DISASTER / OPERATIONS COMMAND CONSOLE.
- Visual World: Authoritative Japanese Disaster HQ header in deep navy (#0F172A) with a thin vermilion alert accent bar (#DC2626), crisp cool-slate workspace (#F1F5F9), pure white high-legibility operational cards (#FFFFFF), crimson urgent borders (#DC2626), emerald verified badges (#059669).
- Hero Structure:
  1. Full-width Deep Navy Command Header with app logo, title, town badge, live completion fraction ("完了 X / Y"), Staff/Public segmented switch, "+ 追加", CSV, and "標準表示" buttons.
  2. TRUE 2-PANE COMMAND LAYOUT on desktop (collapses cleanly to stacked on mobile):
     - LEFT COMMAND RAIL (320px fixed on desktop):
       a) If birthdate/age data exists (analytics.ageStats.hasAgeData): Interactive SENIOR COHORT FILTER PANEL with bold 3-button toggle ("65歳+", "75歳+", "85歳+") showing exact live headcount and a toggle button to filter ONLY that age cohort!
       b) QUARTIER TRIAGE MATRIX: Vertical list of clickable district rows, each with district name, dual-color progress bar (green completed + red urgent), exact counts, and senior count if available. Clicking filters the right operations deck!
     - RIGHT OPERATIONS DECK (flex: 1):
       a) Compact search input + status pill strip + sort-urgent-first behavior.
       b) High-legibility Triage Queue Cards: Urgent items pinned at top with thick crimson left bar, computed live age badge (MachiBox.calcAge when staff unlocked), highlighted medical/support note banner in warm amber/rose, clickable tel: phone button (staff only — masked automatically in public mode), Map link, Edit button, and bold 1-tap status progression buttons (e.g. "✅ 避難完了", "🚑 要緊急支援") calling MachiBox.patch(...)!`,
  },
  'schedule-grid': {
    id: 'schedule-grid',
    labelJa: 'タイムスロット予約ボード型',
    labelEn: 'Visual Time-Slot Schedule Board',
    paletteJa: 'シビックインディゴ＆ティール',
    promptBrief: `LAYOUT ARCHITECTURE: ARCHITECTURAL CIVIC FACILITY & RESOURCE SCHEDULE BOARD.
- Visual World: Crisp modern Japanese public-architecture aesthetic — pale cool stone canvas (#F4F6FA), crisp white card grid (#FFFFFF) with hairline slate borders (#E2E8F0), deep civic indigo (#1E3A8A) primary chrome, vibrant teal (#0D9488) "空き / Available" slots, warm amber (#D97706) "利用中 / Reserved", coral (#E11D48) "保守・不可".
- Hero Structure:
  1. Clean architectural header with app logo, title, quick availability counter pills ("空き X件", "利用中 Y件"), Staff/Public segmented switch, "+ 追加", CSV, and "標準表示".
  2. Interactive filter ribbon: quick availability toggle ("空きのみ表示" / "すべて"), district/category pills, and keyword search.
  3. VISUAL TIMETABLE / SLOT LANES MATRIX:
     - Render every facility/vehicle/resource as a sleek horizontal schedule lane (desktop) / structured slot card (mobile) displaying:
       * Left lane header: Facility/resource name, district/area subtitle, capacity/equipment metadata, Google Maps link.
       * Center visual 3-block time-slot bar ("午前 09-12", "午後 13-17", "夜間 18-21") visually highlighted based on the record's time-slot/schedule field and status (bright teal for open, indigo/amber for booked)!
       * Right action cell: Crisp large status pill + 1-tap toggle button in Staff mode ("📅 予約済にする" / "✅ 空きに戻す") calling MachiBox.patch(...) plus Edit button.`,
  },
  'photo-dispatch': {
    id: 'photo-dispatch',
    labelJa: '現場写真・ワークオーダー盤型',
    labelEn: 'Field Photo Work-Order Kanban',
    paletteJa: 'パブリックワークス・アンバー＆スレート',
    promptBrief: `LAYOUT ARCHITECTURE: PUBLIC WORKS PHOTO-FIRST WORK-ORDER KANBAN BOARD.
- Visual World: Crisp civic engineering palette — warm stone concrete canvas (#F5F4F0), charcoal dark top bar (#1C1917) with safety-amber (#D97706) accent stripe, crisp white work-order cards (#FFFFFF), bold severity tags (crimson, amber, emerald).
- Hero Structure:
  1. Dark charcoal public-works header bar with safety-amber bottom border, app logo, Japanese title, live open-ticket badge, Staff/Public toggle, "+ 新規通報", CSV, and "標準表示".
  2. Compact KPI & Filter toolbar: search input, district filter chips, and view switch ("カンバン表示" vs "リスト表示" on desktop!).
  3. PHOTO-FIRST WORK-ORDER BOARD:
     - On desktop Kanban mode, group records into crisp vertical status columns (derived dynamically from statusField.options, e.g. 緊急/受付済 -> 対応中 -> 完了) with column count badges! On mobile, render clean tabbed status lanes.
     - Each Work-Order Card highlights the field photo prominently at top (if safe photo_url exists, else a stylized minimal location blueprint strip), location title, district tag, highlighted issue description box, Map jump link, Edit button, and a fast 1-tap "次の工程へ進める / 完了にする" button calling MachiBox.patch(...)!`,
  },
  'alert-timeline': {
    id: 'alert-timeline',
    labelJa: '緊急タイムライン速報型',
    labelEn: 'Live Civic Alert Timeline Feed',
    paletteJa: '速報ホワイト＆クリムゾン',
    promptBrief: `LAYOUT ARCHITECTURE: HIGH-URGENCY EDITORIAL NEWSROOM / ALERT TIMELINE STREAM.
- Visual World: Ultra-crisp Japanese public broadcast alert style — clean white & pale ash canvas (#F8FAFC), bold crimson/ink header strip (#991B1B / #111827), crisp vertical left timeline spine with glowing color-coded dots, ultra-legible typography.
- Hero Structure:
  1. Broadcast-style header with app logo, title, live alert badge count, Staff/Public switch, "+ 追加", CSV, and "標準表示".
  2. Top horizontal District Risk Ribbon (scrollable high-contrast status pills per quartier showing live counts and instant filtering).
  3. VERTICAL TIMELINE STREAM:
     - Group records cleanly by urgency/recency ("🔴 直近・最優先" vs "📋 巡回・確認済") along a crisp vertical timeline rail with circular status nodes on the left.
     - Each timeline entry card displays date/recency stamp prominently, location & district, highlighted advisory callout, Google Maps button, masked reporter info (auto-handled by API), and 1-tap staff confirmation button calling MachiBox.patch(...)!`,
  },
};

export function pickDefaultArchitecture(appType = '', text = '') {
  const s = `${appType} ${text}`;
  if (/wildlife|bear|クマ|熊|ヒグマ|鳥獣|snow|除雪|patrol/i.test(s)) return 'interactive-map';
  if (/care-tracker|water|plant|park|flower|花|水やり|公園|植栽/i.test(s)) return 'botanical-rings';
  if (/evacuation|hinan|避難|要支援|welfare|高齢/i.test(s)) return 'split-command';
  if (/booking|facilit|hall|car|vehicle|公民館|公用車|予約/i.test(s)) return 'schedule-grid';
  if (/road|repair|pothole|道路|補修|修繕|dispatch/i.test(s)) return 'photo-dispatch';
  return 'interactive-map';
}

export function getArchitectureProfile(archId, appType = '', text = '') {
  if (archId && ARCHITECTURE_PROFILES[archId]) return ARCHITECTURE_PROFILES[archId];
  return ARCHITECTURE_PROFILES[pickDefaultArchitecture(appType, text)];
}

/**
 * Validate AI-generated standalone HTML before writing to disk:
 * - Complete HTML document with <style> and <script>
 * - Binds live data via MachiBox.onData
 * - No untrusted external <script src=...>
 * - Every inline <script> parses cleanly via Node vm.Script
 */
export function validateGeneratedUiHtml(rawHtml) {
  const html = String(rawHtml || '').trim();
  const errors = [];
  if (html.length < 1200) errors.push('HTML output too short');
  if (!/<style[\s>]/i.test(html) || !/<\/style>/i.test(html)) errors.push('Missing <style> block');
  if (!/<script[\s>]/i.test(html) || !/<\/script>/i.test(html)) errors.push('Missing <script> block');
  if (!/<\/html>/i.test(html)) errors.push('Truncated HTML (missing </html>)');
  if (!/MachiBox[\s\S]*onData/i.test(html)) errors.push('Missing live MachiBox.onData binding');

  // Disallow any external <script src="..."> (only inline scripts + injected MachiBox SDK allowed)
  if (/<script[^>]+src\s*=/i.test(html)) {
    errors.push('External <script src> tags are forbidden for offline sovereignty & security');
  }

  // Extract and syntax-check every <script> block via Node vm.Script
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let scriptCount = 0;
  while ((match = scriptRe.exec(html)) !== null) {
    const code = match[1].trim();
    if (!code) continue;
    scriptCount++;
    try {
      new vm.Script(code, { filename: `generated-ui-script-${scriptCount}.js` });
    } catch (err) {
      errors.push(`JS syntax error in script #${scriptCount}: ${err.message}`);
    }
  }
  if (scriptCount === 0) errors.push('No executable <script> content found');

  return { ok: errors.length === 0, errors };
}

function stripMarkdownFences(text) {
  let s = String(text || '').trim();
  const fence = s.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const idx = s.search(/<!doctype html|<html/i);
  if (idx > 0) s = s.slice(idx);
  // Strip any external http/https stylesheet/preconnect links so zero-egress CSP never logs warnings
  s = s.replace(/<link\b[^>]*href=["']https?:\/\/[^"']*["'][^>]*>\s*/gi, '');
  return s.trim();
}

async function callGeminiRawHtml(prompt) {
  const key = getKey('GEMINI_API_KEY');
  if (!key) return null;
  const model = process.env.GEMINI_UI_MODEL || 'gemini-3.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 16384,
        thinkingConfig: { thinkingBudget: 1024 },
      },
    }),
    signal: AbortSignal.timeout(70000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Gemini UI HTTP ${res.status}: ${txt.slice(0, 180)}`);
  }
  const data = await res.json();
  const text =
    data?.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('') || '';
  return { provider: `Gemini (${model})`, html: stripMarkdownFences(text) };
}

async function callOpenAiRawHtml(prompt) {
  const key = getKey('OPENAI_API_KEY');
  if (!key) return null;
  const model = process.env.OPENAI_UI_MODEL || process.env.OPENAI_MODEL || 'gpt-5.4-mini-2026-03-17';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content:
            'You are an award-winning Japanese civic product designer and frontend engineer. Output ONLY a single complete standalone HTML5 document starting with <!DOCTYPE html> and ending with </html>. Zero markdown fences, zero prose.',
        },
        { role: 'user', content: prompt },
      ],
      max_completion_tokens: 14000,
    }),
    signal: AbortSignal.timeout(70000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`OpenAI UI HTTP ${res.status}: ${txt.slice(0, 180)}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  return { provider: `OpenAI (${model})`, html: stripMarkdownFences(text) };
}

/**
 * Build the prompt that instructs Gemini / OpenAI to generate a genuinely
 * bespoke, visually distinct, fully functional standalone app UI.
 */
function buildUiGenerationPrompt({ spec, town, sampleRecords = [], architectureProfile, designBrief = '' }) {
  const safeSpec = {
    slug: spec.slug,
    titleJa: spec.titleJa,
    titleEn: spec.titleEn,
    subtitleJa: spec.subtitleJa,
    departmentJa: spec.departmentJa,
    primaryDisplayField: spec.primaryDisplayField,
    districtField: spec.districtField,
    accentColor: spec.branding?.accentColor || '#1F6448',
    logoUrl: spec.branding?.logoUrl || '/mascots/sakuragawa-crest.png',
    ui: spec.ui || {},
    fields: (spec.fields || []).map((f) => ({
      slug: f.slug,
      label: f.label,
      type: f.type,
      options: f.options || [],
      publicVisibility: f.publicVisibility,
      pii: f.pii || 'none',
    })),
  };

  // Mask any sensitive strings in sample records before sending to external LLM!
  const safeSample = (sampleRecords || []).slice(0, 4).map((r) => {
    const out = { id: r.id };
    for (const f of spec.fields || []) {
      if (f.pii && f.pii !== 'none' && f.publicVisibility !== 'public') {
        out[f.slug] = f.pii === 'birthdate' ? '1948-05-10' : '(masked)';
      } else {
        out[f.slug] = String(r[f.slug] ?? '').slice(0, 60);
      }
    }
    return out;
  });

  const statusField = (spec.fields || []).find((f) => f.slug === 'evacuation_status' || f.slug === 'status');
  const dateField =
    spec.ui?.dateTrackerField ||
    (spec.fields || []).find((f) => f.type === 'date' && f.pii !== 'birthdate')?.slug ||
    '';

  return `Build a COMPLETELY BESPOKE, production-grade standalone HTML5 + CSS3 + Vanilla JS Japanese municipal web app UI for:
- Municipality: ${town?.prefectureJa || '北海道'} ${town?.nameJa || 'ニセコ町'}
- App Title: ${safeSpec.titleJa} (${safeSpec.titleEn || safeSpec.slug})
- Department: ${safeSpec.departmentJa || '役場担当課'}
- Logo Image URL: ${safeSpec.logoUrl}
- Primary Accent Hint: ${safeSpec.accentColor}
- Extra Design Request: ${designBrief || 'Make this app feel unmistakably purpose-built for this exact task, never like a generic CRUD table.'}

${architectureProfile.promptBrief}

APP DATA SCHEMA (REAL FIELDS FROM SQLITE):
${JSON.stringify(safeSpec, null, 2)}

SAMPLE RECORDS SHAPE (ACTUAL DATA WILL LOAD LIVE AT RUNTIME):
${JSON.stringify(safeSample, null, 2)}

STATUS FIELD SLUG: ${statusField?.slug || 'status'} | OPTIONS: ${JSON.stringify(statusField?.options || [])}
DATE TRACKER FIELD SLUG: ${dateField || '(none)'}

CRITICAL RUNTIME SDK — \`window.MachiBox\` IS ALREADY INJECTED BY THE SERVER BEFORE YOUR SCRIPT RUNS!
You MUST use \`window.MachiBox\` for ALL data, mutations, and navigation (do NOT write your own fetch() calls or hardcoded mock data arrays!):
1. \`MachiBox.onData((state) => { ... })\`
   Called automatically when live data arrives and after every update/role switch!
   \`state\` contains:
   - \`state.spec\` (full app spec: titleJa, departmentJa, primaryDisplayField, districtField, fields[], ui{}, branding{logoUrl, accentColor})
   - \`state.town\` ({ nameJa, prefectureJa })
   - \`state.role\` ('public' | 'clerk')
   - \`state.isStaff\` (boolean — true ONLY when role==='clerk' and authenticated! Show edit/add/patch/CSV controls ONLY when state.isStaff is true!)
   - \`state.records\` (array of live SQLite rows; in public mode sensitive fields are already masked by the server)
   - \`state.analytics\` ({ total, completedCount, completionPct, inProgressCount, urgentCount, overdueCount, recent48hCount, ageStats: { hasAgeData, over65, over75, over85, avgAge }, districts: [{ name, district, total, completed, inProgress, urgent, pct, overdueCount, recent48hCount, over65, over75, over85 }] })
   - \`state.loading\` (boolean)
   - \`state.paused\` (object | null — if truthy, show a clean Japanese maintenance pause card with state.paused.pausedReason and a button calling MachiBox.goHome())
2. \`await MachiBox.patch(recordId, { [fieldSlug]: newValue, ... })\` — saves immediately to SQLite + audit.sqlite and triggers onData() re-render!
3. \`MachiBox.switchRole('public' | 'clerk')\` — toggles between Public resident view and Staff mode (server/host handles PIN modal automatically!).
4. \`MachiBox.openAdd()\` — opens the native hardened Add Record modal (with photo upload).
5. \`MachiBox.openEdit(recordId)\` — opens the native Edit Record modal.
6. \`MachiBox.exportCsv()\` — downloads UTF-8 BOM Excel CSV.
7. \`MachiBox.goHome()\` — returns to MachiBox Studio.
8. \`MachiBox.toggleClassic()\` — switches to classic fallback view.
9. Helpers already provided on \`MachiBox\`:
   - \`MachiBox.escapeHtml(str)\` — ALWAYS escape every dynamic string before interpolating into innerHTML!
   - \`MachiBox.daysAgo(dateStr)\` — returns integer days since YYYY-MM-DD (0 = today) or null
   - \`MachiBox.calcAge(birthStr)\` — returns integer age in years or null
   - \`MachiBox.todayIso()\` — returns today's YYYY-MM-DD
   - \`MachiBox.mapUrl(rec)\` — returns privacy-safe Google Maps URL or ''
   - \`MachiBox.isSafePhoto(url)\` — returns true if url is a safe local photo path

STRICT ENGINEERING RULES (NON-NEGOTIABLE):
- ZERO external \`<script src="...">\` or external \`<link href="http...">\` tags! 100% zero-egress self-contained HTML + CSS + inline SVG + vanilla JS so it runs completely offline on the municipal computer with zero CSP warnings! Use crisp Japanese system typography: \`font-family: "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", system-ui, -apple-system, sans-serif;\`.
- NEVER use inline \`onclick="..."\` with interpolated strings! Use \`data-action="..."\` + \`data-id="..."\` attributes and ONE delegated \`document.addEventListener('click', ...)\` + \`document.addEventListener('input', ...)\` handler so clicks NEVER break on Japanese quotes or re-renders!
- NEVER show raw unmasked PII in public mode — simply display whatever \`rec[f.slug]\` arrives from \`state.records\` (already masked by server), and visibly mark masked values subtly with a soft muted pill when \`val.includes('***') || val.includes('🔒')\`.
- When \`state.isStaff\` is false (Public mode), hide the "+ 追加", "編集", "CSV", and 1-tap write buttons cleanly, and show a subtle helpful pill "公開ビュー（個人情報保護済）" + clear "職員モード" toggle button in the top bar.
- Responsive design MUST look crisp and uncluttered at BOTH desktop (1280px wide) AND phone/iframe (320px–390px wide, zero horizontal overflow!).
- Include smooth micro-interactions, tasteful CSS transitions, tabular numbers (\`font-variant-numeric: tabular-nums\`), and crisp visual polish that feels like a real handcrafted Japanese civic app.
- Output ONLY the complete HTML document starting with \`<!DOCTYPE html>\` and ending with \`</html>\`. No markdown fences, no commentary.`;
}

/**
 * Generate a bespoke standalone `ui.html` using live Gemini / OpenAI models,
 * strictly syntax-checked via Node `vm.Script`.
 */
export async function generateBespokeAppUi({
  spec,
  town = null,
  sampleRecords = [],
  architecture = '',
  designBrief = '',
  preferredProvider = 'gemini',
  forceReplay = false,
} = {}) {
  const archProfile = getArchitectureProfile(
    architecture || spec?.ui?.layoutArchitecture,
    spec?.ui?.appType,
    `${spec?.titleJa || ''} ${spec?.subtitleJa || ''} ${designBrief}`
  );

  if (forceReplay || (!getKey('GEMINI_API_KEY') && !getKey('OPENAI_API_KEY'))) {
    return {
      ok: false,
      mode: 'replay',
      provider: 'Classic Vue Runtime',
      architecture: archProfile.id,
      reason: 'Offline/replay mode — using deterministic Vue runtime.',
    };
  }

  const prompt = buildUiGenerationPrompt({
    spec,
    town,
    sampleRecords,
    architectureProfile: archProfile,
    designBrief,
  });

  const attempts =
    preferredProvider === 'openai'
      ? [callOpenAiRawHtml, callGeminiRawHtml]
      : [callGeminiRawHtml, callOpenAiRawHtml];

  let lastError = '';
  for (const runner of attempts) {
    try {
      const out = await runner(prompt);
      if (!out?.html) continue;
      const check = validateGeneratedUiHtml(out.html);
      if (check.ok) {
        return {
          ok: true,
          mode: 'live',
          provider: out.provider,
          architecture: archProfile.id,
          architectureLabelJa: archProfile.labelJa,
          html: out.html,
          bytes: Buffer.byteLength(out.html, 'utf8'),
          lines: out.html.split('\n').length,
        };
      }
      lastError = `Validation failed (${out.provider}): ${check.errors.join('; ')}`;
      console.warn('[MachiBox UI Generator]', lastError);
    } catch (err) {
      lastError = err.message;
      console.warn('[MachiBox UI Generator] Provider error:', err.message);
    }
  }

  return {
    ok: false,
    mode: 'fallback',
    provider: 'Classic Vue Runtime',
    architecture: archProfile.id,
    reason: lastError || 'No UI provider succeeded',
  };
}

/**
 * Server-injected verified runtime SDK injected into `GET /api/apps/:slug/ui`.
 * Keeps 100% of MachiBox security, PIN auth, PII masking, offline safety, and
 * parent modal integration completely outside LLM code generation!
 */
export function buildMachiBoxBridgeScript(slug) {
  const safeSlug = JSON.stringify(String(slug || ''));
  return `<script id="machibox-runtime-sdk">
(function () {
  const SLUG = ${safeSlug};
  const params = new URLSearchParams(window.location.search);
  const listeners = new Set();

  const state = {
    slug: SLUG,
    role: params.get('role') === 'clerk' ? 'clerk' : 'public',
    lang: params.get('lang') === 'en' ? 'en' : 'ja',
    clerkPin: '',
    pinVerified: false,
    sessionUser: null,
    isStaff: false,
    spec: null,
    town: { nameJa: 'ニセコ町', prefectureJa: '北海道' },
    records: [],
    analytics: { total: 0, completed: 0, inProgress: 0, urgent: 0, overdueCount: 0, recent48hCount: 0, ageStats: { hasAgeData: false, over65: 0, over75: 0, over85: 0 }, districts: [] },
    loading: true,
    paused: null,
    error: '',
  };

  function emit() {
    state.isStaff = state.role === 'clerk' && (state.pinVerified || Boolean(state.sessionUser));
    for (const fn of listeners) {
      try { fn({ ...state }); } catch (err) { console.error('[MachiBox UI render error]', err); }
    }
  }

  function showToast(msg) {
    let el = document.getElementById('__mb_toast');
    if (!el) {
      el = document.createElement('div');
      el.id = '__mb_toast';
      el.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#0F172A;color:#F8FAFC;padding:9px 16px;border-radius:999px;font-size:13px;font-weight:700;box-shadow:0 10px 28px rgba(0,0,0,0.28);z-index:99999;pointer-events:none;transition:opacity 0.2s;font-family:system-ui,-apple-system,sans-serif;';
      document.body.appendChild(el);
    }
    el.textContent = String(msg || '');
    el.style.opacity = '1';
    clearTimeout(el.__t);
    el.__t = setTimeout(() => { el.style.opacity = '0'; }, 2400);
  }

  function authHeaders(extra) {
    const h = Object.assign({}, extra || {});
    if (state.clerkPin) h['X-Clerk-Pin'] = state.clerkPin;
    return h;
  }

  function postParent(payload) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(Object.assign({ source: 'machibox-custom-ui', slug: SLUG }, payload), window.location.origin);
      return true;
    }
    return false;
  }

  async function initSession() {
    try {
      const [meRes, townRes] = await Promise.all([
        fetch('/api/auth/me', { credentials: 'same-origin' }),
        fetch('/api/town', { credentials: 'same-origin' }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        if (me.authenticated && me.user) {
          state.sessionUser = me.user;
          if (!params.get('role')) state.role = 'clerk';
        }
      }
      if (townRes.ok) {
        const td = await townRes.json();
        if (td.town) state.town = td.town;
      }
    } catch {}
  }

  async function refresh() {
    state.loading = !state.spec;
    state.error = '';
    state.paused = null;
    try {
      const isClerkAttempt = state.role === 'clerk' && (state.pinVerified || Boolean(state.sessionUser));
      const endpoint = isClerkAttempt
        ? '/api/apps/' + encodeURIComponent(SLUG) + '/clerk/records'
        : '/api/apps/' + encodeURIComponent(SLUG) + '/public/records';

      const res = await fetch(endpoint, {
        credentials: 'same-origin',
        headers: isClerkAttempt ? authHeaders() : {},
      });
      const data = await res.json();

      if (res.status === 423 || data.paused) {
        state.paused = data;
        if (data.spec) state.spec = data.spec;
        state.records = [];
        state.loading = false;
        emit();
        return;
      }

      if (res.status === 401 || res.status === 429) {
        state.pinVerified = false;
        state.sessionUser = null;
        state.role = 'public';
        state.loading = false;
        return refresh();
      }

      if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
      state.spec = data.spec || state.spec;
      state.records = Array.isArray(data.records) ? data.records : [];
      if (data.town) state.town = data.town;
      const rawA = data.analytics || {};
      const dList = (rawA.districtBreakdown || rawA.districts || []).map((d) => Object.assign({ name: d.district || d.name || '' }, d));
      state.analytics = Object.assign({}, rawA, {
        total: Number(rawA.total || state.records.length || 0),
        completed: Number(rawA.completedCount ?? rawA.completed ?? 0),
        completedCount: Number(rawA.completedCount ?? rawA.completed ?? 0),
        completionPct: Number(rawA.completionPct ?? 0),
        inProgress: Number(rawA.inProgressCount ?? rawA.inProgress ?? 0),
        inProgressCount: Number(rawA.inProgressCount ?? rawA.inProgress ?? 0),
        urgent: Number(rawA.urgentCount ?? rawA.urgent ?? 0),
        urgentCount: Number(rawA.urgentCount ?? rawA.urgent ?? 0),
        overdueCount: Number(rawA.dateStats?.overdueCount ?? rawA.overdueCount ?? 0),
        recent48hCount: Number(rawA.dateStats?.recent48hCount ?? rawA.recent48hCount ?? 0),
        todayCount: Number(rawA.dateStats?.todayCount ?? 0),
        ageStats: rawA.ageStats || { hasAgeData: false, over65: 0, over75: 0, over85: 0, avgAge: null },
        districts: dList,
        districtBreakdown: dList,
      });
      state.loading = false;
      emit();
    } catch (err) {
      state.error = err.message || 'Load failed';
      state.loading = false;
      emit();
    }
  }

  async function patch(id, updates) {
    if (!state.isStaff) {
      showToast('職員モードに切り替えてください');
      return false;
    }
    try {
      const res = await fetch('/api/apps/' + encodeURIComponent(SLUG) + '/records/' + encodeURIComponent(id), {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(updates || {}),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || '更新に失敗しました');
        return false;
      }
      showToast('保存しました');
      await refresh();
      postParent({ type: 'records-changed' });
      return true;
    } catch (err) {
      showToast(err.message || '通信エラー');
      return false;
    }
  }

  async function switchRole(nextRole) {
    const target = nextRole === 'clerk' ? 'clerk' : 'public';
    if (target === 'public') {
      state.role = 'public';
      postParent({ type: 'role-changed', role: 'public' });
      return refresh();
    }
    if (state.sessionUser || state.pinVerified) {
      state.role = 'clerk';
      postParent({ type: 'role-changed', role: 'clerk' });
      return refresh();
    }
    if (postParent({ type: 'request-clerk-auth' })) return;
    const pin = window.prompt('職員PINを入力してください');
    if (!pin) return;
    state.clerkPin = pin.trim();
    state.pinVerified = true;
    state.role = 'clerk';
    return refresh();
  }

  window.addEventListener('message', (ev) => {
    if (ev.origin !== window.location.origin) return;
    const d = ev.data || {};
    if (d.source !== 'machibox-host') return;
    if (d.type === 'sync') {
      if (d.role) state.role = d.role;
      if (typeof d.pinVerified === 'boolean') state.pinVerified = d.pinVerified;
      if (typeof d.clerkPin === 'string') state.clerkPin = d.clerkPin;
      if (d.sessionUser !== undefined) state.sessionUser = d.sessionUser;
      if (d.lang) state.lang = d.lang;
      refresh();
    }
  });

  window.MachiBox = {
    slug: SLUG,
    getState: () => ({ ...state }),
    onData(cb) {
      if (typeof cb === 'function') {
        listeners.add(cb);
        if (state.spec || state.paused) cb({ ...state });
      }
      return () => listeners.delete(cb);
    },
    refresh,
    patch,
    switchRole,
    openAdd() {
      if (!postParent({ type: 'open-add' })) showToast('標準表示から新規追加してください');
    },
    openEdit(id) {
      if (!postParent({ type: 'open-edit', id })) showToast('標準表示から編集してください');
    },
    exportCsv() {
      if (!postParent({ type: 'export-csv' })) {
        window.location.href = '/api/apps/' + encodeURIComponent(SLUG) + '/export.csv';
      }
    },
    goHome() {
      if (window.top) window.top.location.href = '/studio';
    },
    toggleClassic() {
      if (!postParent({ type: 'toggle-classic' })) {
        window.location.href = '/a/' + encodeURIComponent(SLUG) + '?view=classic';
      }
    },
    toast: showToast,
    escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },
    todayIso() {
      const now = new Date();
      return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    },
    daysAgo(val) {
      if (!val) return null;
      const m = String(val).match(/(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})/);
      if (!m) return null;
      const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      if (Number.isNaN(dt.getTime())) return null;
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return Math.max(0, Math.round((today - dt) / 86400000));
    },
    calcAge(birthVal) {
      if (!birthVal) return null;
      const m = String(birthVal).match(/(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})/);
      if (!m) return null;
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (y < 1900 || y > 2030) return null;
      const now = new Date();
      let age = now.getFullYear() - y;
      if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
      return age >= 0 && age <= 125 ? age : null;
    },
    isSafePhoto(val) {
      return /^\\/(town|api\\/apps\\/[a-z0-9-]+\\/photos\\/)[a-zA-Z0-9._\\/-]+$/.test(String(val || '').trim());
    },
    mapUrl(rec) {
      if (!rec || !state.spec) return '';
      const prefix = ((state.town.prefectureJa || '') + (state.town.nameJa || '')).trim();
      const fields = state.spec.fields || [];
      let loc = '';
      for (const f of fields) {
        if (state.role === 'public' && f.publicVisibility !== 'public') continue;
        const v = String(rec[f.slug] || '').trim();
        if (!v || v.includes('***') || v.includes('🔒')) continue;
        if (/location|spot|site|facility|place|address|場所|地点|施設|公園|住所/i.test(f.slug + ' ' + f.label)) {
          loc = v;
          break;
        }
      }
      if (!loc && state.spec.districtField) loc = String(rec[state.spec.districtField] || '').replace(/（.*）/, '');
      if (!loc) return '';
      return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((prefix + ' ' + loc).trim());
    },
  };

  initSession().then(() => {
    refresh();
    postParent({ type: 'ready' });
  });
})();
</script>`;
}

export function injectBridgeIntoUiHtml(html, slug) {
  const sdk = buildMachiBoxBridgeScript(slug);
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n${sdk}`);
  }
  return `${sdk}\n${html}`;
}
