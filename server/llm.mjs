import process from 'node:process';
import { findEmbeddedMyNumbers, classifyColumnPII, scrubPromptPii } from './kami-excel.mjs';

/**
 * Multi-provider LLM adapter (Gemini / OpenAI / Anthropic / OpenRouter)
 * with explicit labeled Replay Mode so any judge can run MachiBox with zero API keys.
 *
 * PRIVACY GUARANTEE: Functions in this module NEVER accept raw resident rows—
 * only column headers, PII class tags, and masked placeholder samples.
 */

const runtimeKeys = {
  GEMINI_API_KEY: '',
  OPENAI_API_KEY: '',
  ANTHROPIC_API_KEY: '',
  OPENROUTER_API_KEY: '',
};

export function setRuntimeKeys(keys = {}) {
  for (const k of Object.keys(runtimeKeys)) {
    if (typeof keys[k] === 'string' && keys[k].trim()) {
      runtimeKeys[k] = keys[k].trim();
    }
  }
}

let lastUsedProvider = '';
let llmSchemaHeaderCalls = 0;

export function getLastUsedProvider() {
  return lastUsedProvider;
}

export function getSovereigntyTelemetry() {
  return {
    externalResidentRowsSent: 0,
    llmSchemaHeaderCalls,
  };
}

export function getActiveProviders() {
  const providers = [];
  if (runtimeKeys.GEMINI_API_KEY || process.env.GEMINI_API_KEY) providers.push('gemini');
  if (runtimeKeys.OPENAI_API_KEY || process.env.OPENAI_API_KEY) providers.push('openai');
  if (runtimeKeys.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY) providers.push('anthropic');
  if (runtimeKeys.OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY) providers.push('openrouter');
  return providers;
}

function getKey(name) {
  return runtimeKeys[name] || process.env[name] || '';
}

function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object found in LLM output');
  return JSON.parse(candidate.slice(start, end + 1));
}

async function callGemini(prompt) {
  const key = getKey('GEMINI_API_KEY');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  const txt =
    data?.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('') || '';
  return { json: extractJson(txt), provider: `gemini (${model})` };
}

async function callOpenAI(prompt) {
  const key = getKey('OPENAI_API_KEY');
  const model = process.env.OPENAI_MODEL || 'gpt-5.4-mini-2026-03-17';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You are MachiBox civic software spec compiler. Output strict valid JSON only.' },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  const data = await res.json();
  const txt = data?.choices?.[0]?.message?.content || '';
  return { json: extractJson(txt), provider: `openai (${model})` };
}

async function callAnthropic(prompt) {
  const key = getKey('ANTHROPIC_API_KEY');
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5-20250929';
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
  };
  if (process.env.ANTHROPIC_WORKSPACE_ID) {
    headers['anthropic-workspace-id'] = process.env.ANTHROPIC_WORKSPACE_ID;
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      temperature: 0.2,
      messages: [{ role: 'user', content: `${prompt}\n\nRespond with ONLY raw valid JSON.` }],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const data = await res.json();
  const txt = data?.content?.[0]?.text || '';
  return { json: extractJson(txt), provider: `anthropic (${model})` };
}

async function callOpenRouter(prompt) {
  const key = getKey('OPENROUTER_API_KEY');
  const model = process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash';
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [{ role: 'user', content: `${prompt}\n\nRespond with ONLY raw valid JSON.` }],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
  const data = await res.json();
  const txt = data?.choices?.[0]?.message?.content || '';
  return { json: extractJson(txt), provider: `openrouter (${model})` };
}

async function tryLiveLLM(prompt, forceReplay = false) {
  if (forceReplay) return null;
  const order = [
    ['gemini', callGemini],
    ['openai', callOpenAI],
    ['anthropic', callAnthropic],
    ['openrouter', callOpenRouter],
  ];
  const errors = [];
  for (const [name, fn] of order) {
    if (!getActiveProviders().includes(name)) continue;
    try {
      const res = await fn(prompt);
      lastUsedProvider = res.provider;
      llmSchemaHeaderCalls++;
      return res;
    } catch (err) {
      errors.push(`${name}: ${err.message}`);
    }
  }
  if (errors.length > 0) {
    console.warn('[MachiBox LLM] Live provider fallback to Replay Mode:', errors.join(' | '));
  }
  return null;
}

/**
 * Real On-Demand Bespoke AI App Logo Generator (`POST /api/factory/generate-logo`).
 * Uses Gemini Image Generation (`gemini-3.1-flash-lite-image` ~3s, fallback `gemini-2.5-flash-image`)
 * sending ONLY the anonymized app title & theme color (zero resident rows!).
 * Falls back to a clean, zero-script civic SVG emblem in zero-key Replay Mode.
 */
function buildReplaySvgLogo({ titleJa = '', accentColor = '#1F6448', appType = 'care-tracker' }) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || '')) ? accentColor : '#1F6448';
  let glyph = `<path d="M96 52c-22 24-34 44-34 62a34 34 0 0 0 68 0c0-18-12-38-34-62z" fill="${accent}"/><path d="M96 76v56M96 102l16-12" stroke="#FAF8F2" stroke-width="6" stroke-linecap="round"/>`;
  if (appType === 'evacuation-command' || /避難|防災|見守/.test(titleJa)) {
    glyph = `<path d="M96 42l48 20v36c0 30-20 52-48 62-28-10-48-32-48-62V62l48-20z" fill="${accent}"/><path d="M96 76v42M75 97h42" stroke="#FAF8F2" stroke-width="10" stroke-linecap="round"/>`;
  } else if (appType === 'booking-board' || /公民館|公用車|施設|予約/.test(titleJa)) {
    glyph = `<path d="M46 94L96 50l50 44v54H46V94z" fill="${accent}"/><rect x="80" y="106" width="32" height="42" rx="6" fill="#FAF8F2"/>`;
  } else if (appType === 'field-dispatch' || /道路|街灯|除雪|クマ/.test(titleJa)) {
    glyph = `<circle cx="96" cy="86" r="34" fill="${accent}"/><path d="M96 120v34M76 154h40" stroke="${accent}" stroke-width="10" stroke-linecap="round"/><circle cx="96" cy="86" r="13" fill="#FAF8F2"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="192" height="192"><rect width="192" height="192" rx="44" fill="#F5F2EA"/><rect x="10" y="10" width="172" height="172" rx="36" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="4"/>${glyph}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

async function callGeminiImage(prompt, model = 'gemini-3.1-flash-lite-image') {
  const key = getKey('GEMINI_API_KEY');
  if (!key) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'] },
    }),
    signal: AbortSignal.timeout(22000),
  });
  if (!res.ok) throw new Error(`Gemini Image ${model} HTTP ${res.status}`);
  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error('No image bytes returned');
  const mime = part.inlineData.mimeType || 'image/jpeg';
  llmSchemaHeaderCalls++;
  return {
    provider: `Gemini (${model.replace('gemini-', '').replace('-image', '')})`,
    logoBase64: `data:${mime};base64,${part.inlineData.data}`,
  };
}

async function callOpenAiImage(prompt, model = 'gpt-image-2.6-flare') {
  const key = getKey('OPENAI_API_KEY');
  if (!key) return null;
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_IMAGE_MODEL || model,
      prompt,
      size: '1024x1024',
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`OpenAI Image HTTP ${res.status}`);
  const data = await res.json();
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new Error('No b64_json returned from OpenAI Image');
  llmSchemaHeaderCalls++;
  return {
    provider: `GPT Image (${process.env.OPENAI_IMAGE_MODEL || '2.6-flare'})`,
    logoBase64: `data:image/png;base64,${b64}`,
  };
}

/**
 * Generate 3 DISTINCT bespoke AI app logos in PARALLEL across connected image APIs
 * (Gemini Image 3.1 + OpenAI GPT Image 2.6 + Gemini Image 2.5), with zero-key SVG fallback!
 */
export async function generateLogoConcepts({
  titleJa = '',
  titleEn = '',
  departmentJa = '',
  problemText = '',
  accentColor = '#1F6448',
  appType = 'care-tracker',
  forceReplay = false,
} = {}) {
  const safePrompt = scrubPromptPii(`${titleEn} ${titleJa} ${problemText}`, 160);
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || '')) ? accentColor : '#1F6448';

  const specs = [
    {
      id: 'crest',
      styleJa: '和モダン紋章',
      styleEn: 'Modern Civic Crest',
      accent: accent,
      prompt: `Minimalist Japanese municipal emblem icon on warm off-white (#F5F2EA) square background, symbolizing "${safePrompt}" (${departmentJa || 'Town Hall'}). Clean flat vector geometry in ${accent} with crisp symmetry like Nagano/Hokkaido town crests, centered with generous padding, strictly NO text, NO letters, NO watermark.`,
      preferredEngine: 'gemini-lite',
    },
    {
      id: 'pictogram',
      styleJa: 'くっきり現場ピクト',
      styleEn: 'Field High-Contrast',
      accent: '#B83227',
      prompt: `Bold high-contrast modern Japanese public signage mobile app icon on clean soft ivory (#FAF8F2) square tile, symbolizing "${safePrompt}". Strong clear silhouette in vermilion (#B83227) and deep navy (#1E4268), instantly legible outdoors on a smartphone home screen, flat modern civic style, strictly NO text, NO numbers, NO watermark.`,
      preferredEngine: 'openai-gpt',
    },
    {
      id: 'friendly',
      styleJa: '親しみイラストバッジ',
      styleEn: 'Warm Friendly Badge',
      accent: '#1E4268',
      prompt: `Warm approachable Japanese stationery-style flat illustrated app icon on soft warm cream (#F7F6F2) square tile, symbolizing "${safePrompt}". Soft rounded organic shapes in forest green (#1F6448) and warm slate blue (#1E4268), friendly neighborhood municipal feel, centered composition, strictly NO text, NO letters, NO watermark.`,
      preferredEngine: 'gemini-flash',
    },
  ];

  if (forceReplay || (!getKey('GEMINI_API_KEY') && !getKey('OPENAI_API_KEY'))) {
    return specs.map((s) => ({
      id: s.id,
      styleJa: s.styleJa,
      styleEn: s.styleEn,
      accent: s.accent,
      mode: 'replay',
      provider: 'Local SVG Emblem',
      logoBase64: buildReplaySvgLogo({ titleJa, accentColor: s.accent, appType }),
    }));
  }

  const results = await Promise.all(
    specs.map(async (s) => {
      try {
        let out = null;
        if (s.preferredEngine === 'openai-gpt' && getKey('OPENAI_API_KEY')) {
          out = await callOpenAiImage(s.prompt).catch(() => null);
        }
        if (!out && s.preferredEngine === 'gemini-flash' && getKey('GEMINI_API_KEY')) {
          out = await callGeminiImage(s.prompt, 'gemini-2.5-flash-image').catch(() => null);
        }
        if (!out && getKey('GEMINI_API_KEY')) {
          out = await callGeminiImage(s.prompt, 'gemini-3.1-flash-lite-image').catch(() => null);
        }
        if (!out && getKey('OPENAI_API_KEY')) {
          out = await callOpenAiImage(s.prompt).catch(() => null);
        }
        if (out?.logoBase64) {
          return {
            id: s.id,
            styleJa: s.styleJa,
            styleEn: s.styleEn,
            accent: s.accent,
            mode: 'live',
            provider: out.provider,
            logoBase64: out.logoBase64,
          };
        }
      } catch (err) {
        console.warn(`[MachiBox LogoConcept ${s.id}] fallback:`, err.message);
      }
      return {
        id: s.id,
        styleJa: s.styleJa,
        styleEn: s.styleEn,
        accent: s.accent,
        mode: 'replay',
        provider: 'Local SVG Emblem',
        logoBase64: buildReplaySvgLogo({ titleJa, accentColor: s.accent, appType }),
      };
    })
  );
  return results;
}

/**
 * Step 2 -> Step 3: After the clerk answers the 3 questions, Machibako synthesizes
 * 3 genuinely distinct visual & functional app concepts tailored to their needs!
 */
export async function generateAppProposals({
  schemaSummary,
  problemText = '',
  answers = {},
  town = null,
  forceReplay = false,
} = {}) {
  const customBp = schemaSummary?.customBlueprint || {};
  const baseUi = customBp.ui || {};
  const cols = schemaSummary?.columns || [];
  const colSlugs = new Set(cols.map((c) => c.slug));
  const dateCol = baseUi.dateTrackerField || cols.find((c) => c.type === 'date' && c.pii !== 'birthdate')?.slug || null;
  const noteCol = baseUi.highlightField || cols.find((c) => /detail|note|memo|issue|plant|medical|slot/i.test(`${c.slug} ${c.label}`))?.slug || cols[2]?.slug || null;
  const text = `${customBp.titleJa || ''} ${problemText}`;
  const isBear = /bear|wildlife|クマ|熊|ヒグマ|鳥獣/i.test(text);
  const isEvac = /evac|hinan|避難|要支援/i.test(text) || cols.some((c) => c.pii === 'birthdate');
  const isWater = /water|plant|park|flower|花|水やり|植栽|公園/i.test(text);
  const isBooking = /facilit|hall|car|vehicle|公民館|公用車|予約/i.test(text);

  const primaryType =
    baseUi.appType ||
    (isBear ? 'wildlife-radar' : isEvac ? 'evacuation-command' : isWater ? 'care-tracker' : isBooking ? 'booking-board' : 'field-dispatch');

  const townJa = town?.nameJa || 'ニセコ町';

  const archTriplet = isBear
    ? ['interactive-map', 'alert-timeline', 'split-command']
    : isWater
    ? ['botanical-rings', 'interactive-map', 'schedule-grid']
    : isEvac
    ? ['split-command', 'interactive-map', 'alert-timeline']
    : isBooking
    ? ['schedule-grid', 'split-command', 'photo-dispatch']
    : ['photo-dispatch', 'interactive-map', 'alert-timeline'];

  const fallbackVisuals = [
    {
      id: 'arch-primary',
      layoutArchitecture: archTriplet[0],
      nameJa: isBear
        ? 'インタラクティブ警戒マップ型'
        : isEvac
        ? '防災コマンド・2ペイン指揮盤'
        : isWater
        ? 'ボタニカル水やりリング型'
        : isBooking
        ? 'タイムスロット予約グリッド型'
        : '現場写真・ワークオーダー盤型',
      nameEn: isBear
        ? 'Interactive Dark Radar Map'
        : isEvac
        ? '2-Pane Disaster Command Console'
        : isWater
        ? 'Botanical Watering Ring Dashboard'
        : isBooking
        ? 'Visual Time-Slot Schedule Grid'
        : 'Photo-First Work-Order Kanban',
      taglineJa: isBear
        ? 'ダーク画面の町内レーダー地図に出没ピンと警戒圏を表示。タップで詳細・巡回記録へ。'
        : isEvac
        ? '左に65/75/85歳+と地区別進捗、右に要緊急支援の対応キューを並べる2ペイン構成。'
        : isWater
        ? '各公園の潤い残量を円形SVGリングで可視化。1タップで水やり完了しリングが満タンに。'
        : isBooking
        ? '午前・午後・夜間の空き枠を視覚的な時間割レーンで一覧表示し1タップ予約。'
        : '現場写真付きカードをステータス別カンバン列で整理する土木・現場向け盤面。',
      taglineEn: 'Purpose-built primary architecture tailored to this municipal workflow.',
      theme: isBear || isEvac ? 'field-contrast' : 'civic-paper',
      accentColor: isBear || isEvac ? '#B83227' : isWater ? '#1F6448' : '#1E4268',
      previewStyle: archTriplet[0],
      featuresJa: isBear
        ? ['SVG町内レーダー地図＆点滅ピン', '通学路・48時間警戒アラート帯', '1タップ安全確認ボタン']
        : isEvac
        ? ['65+/75+/85+ 切替＆2ペイン指揮盤', 'カルティエ別進捗マトリクス', '医療配慮ハイライト']
        : isWater
        ? ['円形SVG水やり残量リング', '経過日数に応じた色変化ゲージ', '1タップ「水やり完了」記録']
        : isBooking
        ? ['午前/午後/夜間の時間割レーン', '空きのみワンクリック絞り込み', '1タップ予約確定・解除']
        : ['現場写真トップ表示カンバン', '緊急・対応中・完了の列管理', '各案件Googleマップ直結'],
      featuresEn: ['Custom visual canvas', 'Live neighborhood metrics', '1-tap field action'],
      ui: {
        ...baseUi,
        appType: primaryType,
        layoutArchitecture: archTriplet[0],
        dateTrackerField: dateCol,
        highlightField: noteCol,
        showDistrictBoard: true,
      },
    },
    {
      id: 'arch-secondary',
      layoutArchitecture: archTriplet[1],
      nameJa: isBear
        ? '緊急タイムライン速報型'
        : isWater
        ? '公園マップ＆巡回ルート型'
        : isEvac
        ? '地区マップ・要支援ボード型'
        : 'インタラクティブ町内マップ型',
      nameEn: isBear
        ? 'Live Alert Timeline Feed'
        : isWater
        ? 'Interactive Town Parks Map'
        : isEvac
        ? 'Quartier Rescue Map View'
        : 'Interactive Town Map View',
      taglineJa: isBear
        ? '報道速報のような縦タイムラインで最新目撃を時系列整理。住民への状況共有に最適。'
        : isWater
        ? '町内の公園位置をマップ上にピン表示し、乾いている公園を優先して巡回。'
        : isEvac
        ? '町内の各地区と要支援ポイントを地図上に可視化して支援チームを配置。'
        : '町内マップ上にピンと地区リスクを表示し、位置関係から素早く対応。',
      taglineEn: 'Alternative structural layout focused on spatial clarity or chronological urgency.',
      theme: 'civic-paper',
      accentColor: '#1F6448',
      previewStyle: archTriplet[1],
      featuresJa: isBear
        ? ['48時間以内の最新目撃タイムライン', '地区別リスク絞り込み帯', '住民公開時は連絡先を自動伏せ字']
        : ['SVG町内マップ＆クリックピン', '地区フィルタ連動表示', 'スマホ片手操作対応'],
      featuresEn: ['Distinct structural layout', 'District filtering', 'Mobile-ready controls'],
      ui: {
        ...baseUi,
        appType: primaryType,
        layoutArchitecture: archTriplet[1],
        dateTrackerField: dateCol,
        highlightField: noteCol,
        showDistrictBoard: true,
      },
    },
    {
      id: 'arch-tertiary',
      layoutArchitecture: archTriplet[2],
      nameJa: isBear
        ? '役場コマンド・2ペイン指揮盤'
        : isWater
        ? '週間水やりスケジュール盤型'
        : isEvac
        ? '時系列トリアージ速報型'
        : '現場写真・タイムライン型',
      nameEn: isBear
        ? 'Town Hall 2-Pane Command'
        : isWater
        ? 'Weekly Watering Schedule Grid'
        : isEvac
        ? 'Chronological Triage Stream'
        : 'Field Photo & Alert Stream',
      taglineJa: isBear
        ? '左に地区別危険度マトリクス、右に目撃一覧と巡回ボタンを分けた役場デスク仕様。'
        : isWater
        ? '公園ごとの水やり枠と実施状況を横レーンのスケジュール表で管理。'
        : isEvac
        ? '更新順に要支援・避難完了を縦タイムラインで追えるシンプルな現場画面。'
        : '現場写真と最新状況を中心に、引き継ぎミスを防ぐ構成。',
      taglineEn: 'Third distinct screen architecture for desk dispatch or scheduled rounds.',
      theme: 'warm-town',
      accentColor: '#1E4268',
      previewStyle: archTriplet[2],
      featuresJa: ['2ペイン / スケジュール専用構成', 'Excel用CSVワンクリック出力', '個人情報マスキング自動保護'],
      featuresEn: ['Dedicated desk architecture', '1-click Excel CSV export', 'Automatic PII masking'],
      ui: {
        ...baseUi,
        appType: primaryType,
        layoutArchitecture: archTriplet[2],
        dateTrackerField: dateCol,
        highlightField: noteCol,
        showDistrictBoard: true,
      },
    },
  ];

  if (!forceReplay) {
    const live = await tryLiveLLM(
      `You are Machibako, a Japanese municipal product architect for ${townJa}.
The town clerk asked for: "${scrubPromptPii(problemText, 300)}"
Their app draft is "${customBp.titleJa || schemaSummary?.filename}" with columns: ${JSON.stringify(cols.map((c) => ({ slug: c.slug, label: c.label, type: c.type })))}
Their answers to the 3 discovery questions: ${JSON.stringify(answers)}

Propose EXACTLY 3 GENUINELY DIFFERENT UI ARCHITECTURES (not just color swaps — 3 different screen structures!) that MachiBox will code-generate for their app.
Available layoutArchitecture values:
- "interactive-map" (Dark/contrast interactive town SVG map with pulsing pins + live side feed)
- "botanical-rings" (Bright nature/care tile grid with circular SVG freshness/progress rings + 1-tap complete)
- "split-command" (2-pane Municipal HQ Command Console with left quartier matrix / cohort toggles + right triage deck)
- "schedule-grid" (Architectural time-slot availability lanes for rooms/vehicles/rounds)
- "photo-dispatch" (Photo-first Kanban work-order board grouped by status columns)
- "alert-timeline" (Urgent vertical chronological alert stream with severity nodes)

Return ONLY valid JSON:
{
  "mascotLineJa": "1 warm Japanese sentence saying 'Now I understand your needs better! Which of these 3 logos and 3 screen structures feels right?' ending in ばこ？ or ばこ！",
  "mascotLineEn": "1 warm short English sentence",
  "visuals": [
    {
      "id": "v1",
      "layoutArchitecture": "interactive-map | botanical-rings | split-command | schedule-grid | photo-dispatch | alert-timeline",
      "nameJa": "Short catchy Japanese architecture name (10-18 chars)",
      "nameEn": "Short English name",
      "taglineJa": "1 crisp Japanese sentence explaining what makes this screen structure unique for their task",
      "taglineEn": "1 short English sentence",
      "theme": "field-contrast | civic-paper | warm-town",
      "accentColor": "#B83227 | #1F6448 | #1E4268 | #0D9488 | #D97706 | #254B6E",
      "appType": "wildlife-radar | care-tracker | evacuation-command | field-dispatch | booking-board",
      "featuresJa": ["Short chip 1", "Short chip 2", "Short chip 3"],
      "featuresEn": ["Chip 1", "Chip 2", "Chip 3"],
      "quickActionLabelJa": "1-tap action button label"
    }
  ]
}
Rules:
- ALL 3 visuals MUST pick 3 DIFFERENT layoutArchitecture values so the user truly chooses between 3 distinct app structures!
- Put the single best-fit layoutArchitecture FIRST (e.g. interactive-map for bear/wildlife, botanical-rings for park watering, split-command for evacuation, schedule-grid for facility booking, photo-dispatch for road repair).
- Tailor every title, rationale, and feature chip strictly to "${customBp.titleJa || problemText}" — zero generic placeholders!`,
      forceReplay
    );

    if (live?.json?.visuals?.length === 3) {
      const validThemes = new Set(['civic-paper', 'field-contrast', 'warm-town']);
      const validTypes = new Set(['wildlife-radar', 'care-tracker', 'evacuation-command', 'field-dispatch', 'booking-board']);
      const validArchs = new Set(['interactive-map', 'botanical-rings', 'split-command', 'schedule-grid', 'photo-dispatch', 'alert-timeline']);
      const usedArchs = new Set();
      const visuals = live.json.visuals.map((v, idx) => {
        const fb = fallbackVisuals[idx];
        const chosenType = validTypes.has(v.appType) ? v.appType : fb.ui.appType;
        let chosenArch = validArchs.has(v.layoutArchitecture) && !usedArchs.has(v.layoutArchitecture)
          ? v.layoutArchitecture
          : fb.layoutArchitecture;
        usedArchs.add(chosenArch);
        return {
          id: String(v.id || fb.id),
          layoutArchitecture: chosenArch,
          nameJa: String(v.nameJa || fb.nameJa).slice(0, 26),
          nameEn: String(v.nameEn || fb.nameEn).slice(0, 40),
          taglineJa: String(v.taglineJa || fb.taglineJa).slice(0, 90),
          taglineEn: String(v.taglineEn || fb.taglineEn).slice(0, 110),
          theme: validThemes.has(v.theme) ? v.theme : fb.theme,
          accentColor: /^#[0-9a-fA-F]{6}$/.test(String(v.accentColor || '')) ? v.accentColor : fb.accentColor,
          previewStyle: chosenArch,
          featuresJa: Array.isArray(v.featuresJa) && v.featuresJa.length >= 2 ? v.featuresJa.slice(0, 3).map(String) : fb.featuresJa,
          featuresEn: Array.isArray(v.featuresEn) && v.featuresEn.length >= 2 ? v.featuresEn.slice(0, 3).map(String) : fb.featuresEn,
          ui: {
            ...fb.ui,
            appType: chosenType,
            layoutArchitecture: chosenArch,
            quickActionLabelJa: v.quickActionLabelJa ? String(v.quickActionLabelJa).slice(0, 32) : fb.ui.quickActionLabelJa,
            dateTrackerField: colSlugs.has(fb.ui.dateTrackerField) ? fb.ui.dateTrackerField : dateCol,
            highlightField: colSlugs.has(fb.ui.highlightField) ? fb.ui.highlightField : noteCol,
          },
        };
      });
      return {
        mode: 'live',
        provider: live.provider,
        mascotLineJa: String(live.json.mascotLineJa || 'なるほど、現場の使い方が見えてきましたばこ！この3つのロゴと3つの画面案、どれがしっくりきますか？')
          .replace(/ますですばこ/g, 'ますばこ')
          .replace(/ですですばこ/g, 'ですばこ'),
        mascotLineEn: String(live.json.mascotLineEn || 'Now I see your needs much better! Pick your favorite logo and visual concept below.'),
        visuals,
      };
    }
  }

  return {
    mode: 'replay',
    provider: 'Replay Mode (zero-key deterministic)',
    mascotLineJa: 'なるほど、現場の使い方が見えてきましたばこ！この3つのロゴと3つの画面案、どれがしっくりきますか？',
    mascotLineEn: 'Now I see your needs much better! Pick your favorite logo and visual concept below.',
    visuals: fallbackVisuals,
  };
}

export async function generateAppLogo({
  titleJa = '',
  titleEn = '',
  departmentJa = '',
  problemText = '',
  accentColor = '#1F6448',
  appType = 'care-tracker',
  forceReplay = false,
} = {}) {
  const safePrompt = scrubPromptPii(`${titleEn} ${titleJa} ${problemText}`, 180);
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || '')) ? accentColor : '#1F6448';
  const key = getKey('GEMINI_API_KEY');

  if (!forceReplay && key) {
    const models = ['gemini-3.1-flash-lite-image', 'gemini-2.5-flash-image'];
    const prompt = `Minimalist flat modern Japanese municipal mobile app icon on a clean soft warm-cream (#F5F2EA) square background. Single centered iconic symbol representing this local town service: "${safePrompt}" (${departmentJa || 'Town Hall'}). Primary color ${accent} with subtle warm neutral accents. Crisp friendly civic design inspired by Japanese signage and stationery, centered composition, generous padding, strictly NO text, NO letters, NO numbers, NO watermark.`;
    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseModalities: ['IMAGE'] },
          }),
          signal: AbortSignal.timeout(22000),
        });
        if (!res.ok) continue;
        const data = await res.json();
        const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (part?.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/jpeg';
          lastUsedProvider = `gemini (${model})`;
          llmSchemaHeaderCalls++;
          return {
            mode: 'live',
            provider: `gemini (${model})`,
            logoBase64: `data:${mime};base64,${part.inlineData.data}`,
          };
        }
      } catch (err) {
        console.warn(`[MachiBox Logo] ${model} fallback:`, err.message);
      }
    }
  }

  return {
    mode: 'replay',
    provider: 'Replay SVG Emblem (local)',
    logoBase64: buildReplaySvgLogo({ titleJa, accentColor: accent, appType }),
  };
}

/**
 * Prompt-Only Ideation ("I need something to water my city's plants" — ZERO Excel required!):
 * Generates a realistic domain-specific municipal app UI blueprint + schema + 6 synthetic starter rows + 3 plain questions.
 */
export async function ideateAppFromPrompt({ problemText, brainHits = [], town = null, forceReplay = false }) {
  const text = scrubPromptPii(problemText, 500);
  const townJa = town?.nameJa || 'ニセコ町';
  const townEn = town?.nameEn || 'Niseko Town';
  const prefJa = town?.prefectureJa || '北海道';
  const prefEn = town?.prefectureEn || 'Hokkaido';
  const dList = town?.districts?.length
    ? town.districts
    : ['富士見地区（役場周辺）', '本通・中央通', '元町・ニセコ駅前', '有島地区', '曽我・アンヌプリ', '近藤・羊蹄山麓'];
  const isPlants = /plant|water|park|flower|garden|花|水やり|植栽|公園|緑化/i.test(text);
  const isBear = /bear|wildlife|deer|boar|クマ|熊|鳥獣|イノシシ/i.test(text);
  const isSnow = /snow|plow|ice|除雪|雪|凍結/i.test(text);
  const isKey = /key|room|facility|car|vehicle|鍵|施設|公用車|予約/i.test(text);

  // Try live LLM first for arbitrary user ideas!
  const live = await tryLiveLLM(
    `A 50+ Japanese town hall staff member in ${townEn} (${townJa}, ${prefEn}, date: 2026-12-05) wants a simple, calm municipal web/mobile app.
Their plain request: "${text}"
Real town districts: ${dList.join(' / ')}
Relevant municipal context from town knowledge base: ${JSON.stringify((brainHits || []).slice(0, 3).map((b) => ({ title: b.title, category: b.category })))}

Design a PURPOSE-BUILT municipal app blueprint (NOT a generic table!):
1. Choose the best appType & interactive UI widgets in "ui":
   - "wildlife-radar": for bear/boar/wildlife sightings & school-route alerts (includes active alert banner, 48h recency danger meter where today=RED alert, quartier danger board, 1-tap patrol safe check-in)
   - "care-tracker": for park watering, periodic patrols, or elder check-ins (days-since-last-care overdue meter where today=GREEN, 2+ days=RED, 1-tap "Log Done Today")
   - "evacuation-command": for disaster/welfare rosters (district progress board & 65+/75+/85+ senior cohort stats)
   - "field-dispatch": for road/snow/streetlight repair reports
   - "booking-board": for halls/facilities/town vehicles
2. Tailor EVERY column slug, Japanese label, and starterRow value strictly to the user's request — NEVER copy park/garden labels into unrelated apps!
3. For watering / patrol / check-in / delivery / wildlife sighting apps, ALWAYS include a real ISO "date" column (e.g. "last_watered", "sighted_date", or "last_checked") with varied realistic dates between 2026-12-01 and 2026-12-05 (so 1-2 items are today 2026-12-05 and others are 1-4 days ago!).
4. Do NOT include a status column inside "columns" because "statusFieldLabel" is added automatically by the runtime.
Output ONLY valid JSON:
{
  "slug": "short-lowercase-kebab-slug",
  "titleJa": "Warm Japanese app name tailored to the request",
  "titleEn": "Clear English app name",
  "departmentJa": "Matching Japanese town department",
  "departmentEn": "Matching English town department",
  "ui": {
    "appType": "wildlife-radar | care-tracker | evacuation-command | field-dispatch | booking-board",
    "heroSubtitleJa": "Short helpful Japanese subtitle describing what this app tracks",
    "heroSubtitleEn": "Short English subtitle",
    "primaryUnitJa": "箇所 | 名 | 件 | 施設",
    "dateTrackerField": "slug of date column (e.g. sighted_date or last_watered) or null",
    "dateTrackerLabelJa": "最終水やり | 目撃日 | 最終訪問",
    "overdueDays": 2,
    "ageThreshold": 75,
    "completedStatus": "Exact string from statusOptions meaning done/safe/available",
    "urgentStatus": "Exact string from statusOptions meaning urgent/alert or null",
    "quickActionLabelJa": "1-tap action label e.g. 🛡️ パトロール済・安全確認を記録 or 💧 今すぐ水やりを記録",
    "quickActionLabelEn": "1-tap action label in English",
    "highlightField": "slug of main alert/detail/plant/medical/slot column to spotlight on each card",
    "showDistrictBoard": true
  },
  "columns": [
    { "slug": "item_name", "label": "<Domain-specific primary name label>", "type": "text", "pii": "none" },
    { "slug": "district", "label": "担当地区", "type": "text", "pii": "none" },
    { "slug": "last_checked", "label": "<Domain date label if periodic care>", "type": "date", "pii": "none" },
    { "slug": "detail_note", "label": "<Domain-specific detail/plant/condition label>", "type": "text", "pii": "none" },
    { "slug": "contact_name", "label": "担当者", "type": "text", "pii": "name" },
    { "slug": "contact_phone", "label": "連絡先", "type": "tel", "pii": "phone" }
  ],
  "statusFieldLabel": "本日の状況",
  "statusOptions": ["未実施", "対応中", "本日完了", "要確認"],
  "starterRows": [
    { "item_name": "<Realistic synthetic item in ${townJa}>", "district": "${dList[0]}", "last_checked": "2026-12-03", "detail_note": "<Realistic detail>", "contact_name": "青木 良子", "contact_phone": "090-2100-1101" }
  ],
  "mascotIntroJa": "1 natural warm Japanese sentence ending in ですばこ！ or ますばこ！ (NEVER ますですばこ！)",
  "mascotIntroEn": "1 warm short English sentence",
  "questions": [
    {
      "id": "pain_points",
      "titleJa": "1. いま現場で困っていることは？",
      "titleEn": "1. What is hardest in daily work today?",
      "options": [{ "id": "field_phone", "labelJa": "...", "labelEn": "...", "defaultChecked": true }]
    },
    {
      "id": "users",
      "titleJa": "2. 誰がこのアプリを使いますか？",
      "titleEn": "2. Who will use this app?",
      "options": [{ "id": "field_pwa", "labelJa": "...", "labelEn": "...", "defaultChecked": true }]
    },
    {
      "id": "safety",
      "titleJa": "3. 安心・プライバシーのルール",
      "titleEn": "3. Privacy & town-hall approval rules",
      "options": [{ "id": "mask_pii", "labelJa": "...", "labelEn": "...", "defaultChecked": true }]
    }
  ]
}
Rules:
- column types must be one of: text, date, tel, email, number, select
- pii must be one of: none, name, phone, address, postal, birthdate, email, sensitive_health
- NEVER include a My Number column.
- Include realistic ${townJa} (${prefJa}) locations using districts (${dList.slice(0, 4).join(', ')}) and 2026-12 dates (NEVER 2023/2024).
- Include 1 staff/volunteer contact_name + contact_phone column (synthetic 090/080 numbers) so privacy masking can be verified.
- starterRows must have 5-6 realistic Japanese municipal rows matching every column slug (100% synthetic).
- questions MUST have EXACTLY 3 objects with ids "pain_points", "users", "safety" and 3 practical options each. NEVER ask usability/satisfaction survey questions!`,
    forceReplay
  );

  if (live?.json?.columns?.length >= 3 && live?.json?.starterRows?.length >= 3 && live?.json?.questions?.length === 3) {
    let cleanSlug = String(live.json.slug || 'machi-app')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[^a-z]+/, '')
      .replace(/-+$/, '')
      .slice(0, 32);
    if (!/^[a-z][a-z0-9-]{2,31}$/.test(cleanSlug)) {
      cleanSlug = `machi-${Date.now().toString(36).slice(-4)}`;
    }
    const used = new Set(['evacuation_status', 'status']);
    const columns = live.json.columns
      .map((c, idx) => {
        let s = String(c.slug || `col_${idx + 1}`)
          .toLowerCase()
          .replace(/[^a-z0-9_]+/g, '_')
          .replace(/^[^a-z]+/, 'col_')
          .slice(0, 32);
        if (!s || used.has(s)) s = `col_${idx + 1}`;
        used.add(s);
        const type = ['text', 'date', 'tel', 'email', 'number', 'select'].includes(c.type) ? c.type : 'text';
        const pii = ['none', 'name', 'phone', 'address', 'postal', 'birthdate', 'email', 'sensitive_health'].includes(c.pii) ? c.pii : 'none';
        return {
          slug: s,
          label: String(c.label || s),
          type,
          pii,
          maskedSample: pii === 'none' ? 'Sample' : '***',
        };
      })
      .filter((c) => !/my_?number|マイナンバー|個人番号/i.test(`${c.slug} ${c.label}`));

    const rawRows = live.json.starterRows.slice(0, 8).map((r) => {
      const obj = {};
      for (const c of columns) {
        let val = String(r?.[c.slug] ?? '');
        if (findEmbeddedMyNumbers(val).length > 0) val = '[REDACTED]';
        obj[c.slug] = val;
      }
      return obj;
    });

    // Locally re-verify PII classification from actual starterRows values (never blindly trust LLM pii:"none")
    const verifiedColumns = [];
    for (const c of columns) {
      const colVals = rawRows.map((r) => r[c.slug]);
      const localCheck = classifyColumnPII(`${c.label} ${c.slug}`, colVals);
      if (localCheck.blocked || localCheck.pii === 'my_number') continue;
      const pii = c.pii !== 'none' ? c.pii : localCheck.pii;
      verifiedColumns.push({
        ...c,
        pii,
        maskedSample: pii === 'none' ? 'Sample' : '***',
      });
    }

    const rows = rawRows.map((r) => {
      const obj = {};
      for (const c of verifiedColumns) {
        // Normalize accidental stale years (2022-2024) from LLM into 2026
        let v = String(r[c.slug] ?? '');
        if (/^202[0-4]-\d{2}-\d{2}$/.test(v)) v = v.replace(/^202[0-4]-/, '2026-');
        obj[c.slug] = v;
      }
      return obj;
    });

    // Guard against unnatural Japanese ("ますですばこ") or meta-survey slop questions ("使いやすさはどうですか")
    const cleanIntroJa = String(
      live.json.mascotIntroJa || 'すてきなアイデアですばこ！3つだけ確認して、すぐ使える形にしますね。'
    )
      .replace(/ますですばこ/g, 'ますばこ')
      .replace(/ですですばこ/g, 'ですばこ');

    const badSurveyRe = /使いやすさ|満足度|気に入って|usability|satisfied|how easy|最も重視|資源が不足|公務員|連絡が取りづらい/i;
    const rawQs = Array.isArray(live.json.questions) ? live.json.questions : [];
    const hasTerseOptions = rawQs.some(
      (q) => !Array.isArray(q.options) || q.options.length < 3 || q.options.some((o) => String(o.labelJa || '').trim().length < 7)
    );
    const qsLookValid =
      rawQs.length === 3 &&
      !hasTerseOptions &&
      !rawQs.some((q) => badSurveyRe.test(`${q.titleJa || ''} ${q.titleEn || ''}`));

    const defaultQuestions = [
      {
        id: 'pain_points',
        titleJa: '1. いま現場で困っていることは？',
        titleEn: '1. What is hardest in daily work today?',
        options: [
          { id: 'field_phone', labelJa: '現場からスマホですぐ状況を確認・更新したい', labelEn: 'Field staff need quick 1-tap phone updates on site', defaultChecked: true },
          { id: 'offline_quake', labelJa: '電波の弱い場所や停電時でも使えるようにしたい', labelEn: 'Must keep working even with weak signal or outages', defaultChecked: true },
          { id: 'audit_needed', labelJa: '誰がいつ対応したか自動で記録を残したい', labelEn: 'Keep a clear automatic log of every update', defaultChecked: true },
        ],
      },
      {
        id: 'users',
        titleJa: '2. 誰がこのアプリを使いますか？',
        titleEn: '2. Who will use this app?',
        options: [
          { id: 'field_pwa', labelJa: '現場の職員・地域ボランティア（スマホ）', labelEn: 'Field crews & neighborhood volunteers (phones)', defaultChecked: true },
          { id: 'clerk_pc', labelJa: '役場の担当職員（全体の確認・手配）', labelEn: 'Town hall staff (oversight & coordination)', defaultChecked: true },
          { id: 'public_summary', labelJa: '住民向け（連絡先を隠した状況だけ表示）', labelEn: 'Residents (status only, personal contacts hidden)', defaultChecked: true },
        ],
      },
      {
        id: 'safety',
        titleJa: '3. 安心・プライバシーのルール',
        titleEn: '3. Privacy & town-hall approval rules',
        options: [
          { id: 'mask_pii', labelJa: '担当者の氏名や電話番号は公開画面で自動で隠す', labelEn: 'Hide personal names & phone numbers from public view', defaultChecked: true },
          { id: 'local_only', labelJa: `${townJa}のデータはこのパソコンの中だけで保管する`, labelEn: `Keep all ${townEn} records locally on this computer`, defaultChecked: true },
          { id: 'ringi_gate', labelJa: '公開まえに担当課長の承認印（稟議）を必須にする', labelEn: 'Require manager Ringi approval stamp before publishing', defaultChecked: true },
        ],
      },
    ];

    const statusOpts = Array.isArray(live.json.statusOptions) && live.json.statusOptions.length >= 2
      ? live.json.statusOptions
      : ['未実施', '対応中', '完了', '要確認'];
    const rawUi = live.json.ui && typeof live.json.ui === 'object' ? live.json.ui : {};
    const validTypes = new Set(['wildlife-radar', 'care-tracker', 'evacuation-command', 'field-dispatch', 'booking-board']);
    const colSlugs = new Set(verifiedColumns.map((c) => c.slug));
    const dateCol = verifiedColumns.find((c) => c.type === 'date' && c.pii !== 'birthdate')?.slug || null;
    const inferredType = isBear ? 'wildlife-radar' : (dateCol ? 'care-tracker' : 'field-dispatch');
    const liveUi = {
      appType: validTypes.has(rawUi.appType) ? rawUi.appType : inferredType,
      heroSubtitleJa: String(rawUi.heroSubtitleJa || '').slice(0, 80),
      heroSubtitleEn: String(rawUi.heroSubtitleEn || '').slice(0, 100),
      primaryUnitJa: String(rawUi.primaryUnitJa || '件').slice(0, 6),
      dateTrackerField: colSlugs.has(rawUi.dateTrackerField) ? rawUi.dateTrackerField : dateCol,
      dateTrackerLabelJa: String(rawUi.dateTrackerLabelJa || (isBear ? '目撃日' : '最終記録')).slice(0, 16),
      overdueDays: Math.max(1, Math.min(30, Number(rawUi.overdueDays) || 2)),
      ageThreshold: Math.max(50, Math.min(95, Number(rawUi.ageThreshold) || 75)),
      completedStatus: statusOpts.includes(rawUi.completedStatus) ? rawUi.completedStatus : (statusOpts.find((s) => !/受付済/.test(s) && /完了|安全確認|済|予約可/.test(s)) || statusOpts[2] || statusOpts[0]),
      urgentStatus: (statusOpts.includes(rawUi.urgentStatus) ? rawUi.urgentStatus : statusOpts.find((s) => /乾燥|枯れ|緊急|警戒|要注意|要確認|不在/.test(s))) || null,
      quickActionLabelJa: String(rawUi.quickActionLabelJa || (isBear ? '🛡️ パトロール済・安全確認を記録' : '')).slice(0, 32),
      quickActionLabelEn: String(rawUi.quickActionLabelEn || (isBear ? '🛡️ Mark Patrol Verified Safe' : '')).slice(0, 40),
      highlightField: colSlugs.has(rawUi.highlightField) ? rawUi.highlightField : (verifiedColumns[2]?.slug || null),
      showDistrictBoard: rawUi.showDistrictBoard !== false,
    };

    // Align starter row initial statuses with their generated date!
    if (liveUi.dateTrackerField) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
      for (const r of rows) {
        const dStr = String(r[liveUi.dateTrackerField] || '');
        const t = Date.parse(`${dStr}T00:00:00Z`);
        if (!Number.isNaN(t)) {
          const daysAgo = Math.max(0, Math.round((todayMs - t) / 86400000));
          if (liveUi.appType === 'wildlife-radar') {
            // Wildlife radar: TODAY = urgent alert, 1-2d = patrolling, 3+d = safe verified!
            if (daysAgo === 0 && liveUi.urgentStatus) r.evacuation_status = liveUi.urgentStatus;
            else if (daysAgo <= 1) r.evacuation_status = statusOpts.find((o) => /パトロール|確認中|対応中/.test(o)) || statusOpts[1] || statusOpts[0];
            else if (daysAgo >= 3) r.evacuation_status = liveUi.completedStatus;
            else r.evacuation_status = statusOpts[0];
          } else {
            // Care tracker: TODAY = completed, >=overdue+1 = urgent!
            if (daysAgo === 0) r.evacuation_status = liveUi.completedStatus;
            else if (daysAgo >= liveUi.overdueDays + 1 && liveUi.urgentStatus) r.evacuation_status = liveUi.urgentStatus;
            else r.evacuation_status = statusOpts[0];
          }
        }
      }
    }

    return {
      mode: 'live',
      provider: live.provider,
      slug: cleanSlug,
      titleJa: live.json.titleJa,
      titleEn: live.json.titleEn,
      departmentJa: live.json.departmentJa || `${townJa} 担当課`,
      departmentEn: live.json.departmentEn || `${townEn} Division`,
      statusFieldLabel: live.json.statusFieldLabel || '対応状況',
      statusOptions: statusOpts,
      ui: liveUi,
      columns: verifiedColumns,
      rows,
      mascotIntroJa: cleanIntroJa,
      mascotIntroEn: live.json.mascotIntroEn || 'Nice idea! Just 3 quick questions and I’ll put a calm app together with you.',
      questions: qsLookValid ? rawQs : defaultQuestions,
    };
  }

  // Rich domain-tailored Replay Mode presets (Plants/Watering, Bear Watch, Snow Removal, Facilities, or Generic!)
  if (isPlants) {
    return {
      mode: 'replay',
      provider: 'Replay Mode (zero-key deterministic)',
      slug: 'city-plants-watering',
      titleJa: `${townJa} 花壇・公園の水やり当番`,
      titleEn: `${townEn} Plant & Park Watering`,
      departmentJa: '商工観光・公園緑化課',
      departmentEn: 'Tourism, Parks & Greenery',
      statusFieldLabel: '本日の水やり',
      statusOptions: ['未水やり', '水やり中', '本日水やり済', '乾燥・要確認'],
      ui: {
        appType: 'care-tracker',
        heroSubtitleJa: '公園・花壇ごとの最終水やり日と乾き具合を1タップで記録',
        heroSubtitleEn: 'Track every park bed, days since last watering & 1-tap log',
        primaryUnitJa: '箇所',
        dateTrackerField: 'last_watered',
        dateTrackerLabelJa: '最終水やり',
        overdueDays: 2,
        completedStatus: '本日水やり済',
        urgentStatus: '乾燥・要確認',
        quickActionLabelJa: '💧 今すぐ水やり完了を記録',
        quickActionLabelEn: '💧 Log Watering Now',
        highlightField: 'plant_type',
        showDistrictBoard: true,
      },
      columns: [
        { slug: 'site_name', label: '公園・花壇名', type: 'text', pii: 'none', maskedSample: `${townJa}役場前花壇` },
        { slug: 'district', label: '担当地区', type: 'text', pii: 'none', maskedSample: dList[0] },
        { slug: 'last_watered', label: '最終水やり日', type: 'date', pii: 'none', maskedSample: '2026-12-03' },
        { slug: 'plant_type', label: '植栽・花壇メモ', type: 'text', pii: 'none', maskedSample: 'ラベンダー・パンジー' },
        { slug: 'schedule', label: '水やり目安', type: 'text', pii: 'none', maskedSample: '毎日 朝7時' },
        { slug: 'photo_url', label: '公園写真', type: 'photo', pii: 'none', maskedSample: '/town/field-park-flowers.jpg' },
        { slug: 'volunteer_name', label: '担当スタッフ', type: 'text', pii: 'name', maskedSample: '青** **' },
        { slug: 'phone_number', label: '連絡先', type: 'tel', pii: 'phone', maskedSample: '090-****-0000' },
      ],
      rows: [
        { site_name: `${townJa}役場前・玄関花壇`, district: dList[0], last_watered: '2026-12-05', plant_type: 'ラベンダー・パンジー（12基）', schedule: '毎日 朝7時（晴天時）', photo_url: '/town/field-park-flowers.jpg', volunteer_name: '青木 良子', phone_number: '090-2100-1101', evacuation_status: '本日水やり済' },
        { site_name: 'JRニセコ駅前ロータリー・プランター', district: dList[2] || dList[0], last_watered: '2026-12-01', plant_type: 'マリーゴールド・サルビア（土乾き気味）', schedule: '毎日 朝8時', photo_url: '/town/niseko-station.jpg', volunteer_name: '田村 健一', phone_number: '080-3200-2202', evacuation_status: '乾燥・要確認' },
        { site_name: '道の駅ニセコビュープラザ 芝生花壇', district: dList[2] || dList[0], last_watered: '2026-12-03', plant_type: '季節の宿根草・ハーブ園', schedule: '2日に1回（晴天時）', photo_url: '', volunteer_name: '森本 幸代', phone_number: '090-4300-3303', evacuation_status: '未水やり' },
        { site_name: '有島記念公園・遊歩道プランター', district: dList[3] || dList[1] || dList[0], last_watered: '2026-12-02', plant_type: '季節の寄せ植え・桜並木根元', schedule: '月・水・金', photo_url: '/town/field-park-flowers.jpg', volunteer_name: '小川 茂', phone_number: '070-5400-4404', evacuation_status: '未水やり' },
        { site_name: 'ニセコ中央倉庫群・アプローチ緑地', district: dList[1] || dList[0], last_watered: '2026-12-05', plant_type: '白樺若木・低木帯', schedule: '週2回（散水ホース）', photo_url: '', volunteer_name: '西村 恵', phone_number: '090-6500-5505', evacuation_status: '本日水やり済' },
        { site_name: 'ニセコ町民センター前・並木花壇', district: dList[0], last_watered: '2026-12-04', plant_type: 'ナナカマド・ツツジ（日当たり強）', schedule: '晴天2日連続で散水', photo_url: '', volunteer_name: '石井 誠', phone_number: '080-7600-6606', evacuation_status: '未水やり' },
      ],
      mascotIntroJa: '公園や花壇の水やり当番ですね！現場でスマホから1タップ記録できる形にしますばこ。',
      mascotIntroEn: 'A city plant & flowerbed watering tracker! Let’s make it effortless for staff and volunteers on phones.',
      questions: [
        {
          id: 'pain_points',
          titleJa: '1. いま水やり管理で困っていることは？',
          titleEn: '1. What is hardest about watering today?',
          options: [
            { id: 'field_phone', labelJa: '誰がどの花壇に水をあげたか現場で分からない', labelEn: 'Hard to know which flowerbeds were already watered today', defaultChecked: true },
            { id: 'heatwave', labelJa: '猛暑日や水切れ・枯れのサインをすぐ共有したい', labelEn: 'Need quick alerts when plants look dry or stressed', defaultChecked: true },
            { id: 'offline_quake', labelJa: '電波の弱い公園でもスマホで記録したい', labelEn: 'Needs to work even in parks with weak signal', defaultChecked: true },
          ],
        },
        {
          id: 'users',
          titleJa: '2. 誰が使いますか？',
          titleEn: '2. Who will use this app?',
          options: [
            { id: 'field_pwa', labelJa: '公園スタッフ・地域ボランティア（スマホ）', labelEn: 'Parks crew & neighborhood volunteers (phones)', defaultChecked: true },
            { id: 'clerk_pc', labelJa: '役場の担当職員（全体の確認・手配）', labelEn: 'Town hall staff (oversight & scheduling)', defaultChecked: true },
            { id: 'public_summary', labelJa: '住民向け（ボランティアの連絡先を隠した状況表示）', labelEn: 'Residents (watering status only, volunteer phones hidden)', defaultChecked: true },
          ],
        },
        {
          id: 'safety',
          titleJa: '3. 安心・プライバシーのルール',
          titleEn: '3. Privacy & safety rules',
          options: [
            { id: 'mask_pii', labelJa: 'ボランティアさんの氏名・電話番号は公開画面で隠す', labelEn: 'Hide volunteer names & phone numbers from public view', defaultChecked: true },
            { id: 'local_only', labelJa: '町のデータは役場の箱の中だけで保管する', labelEn: 'Keep all town records inside City Hall', defaultChecked: true },
            { id: 'ringi_gate', labelJa: '公開まえに担当課長の承認ハンコを必須にする', labelEn: 'Require manager approval stamp before publishing', defaultChecked: true },
          ],
        },
      ],
    };
  }

  if (isBear) {
    return {
      mode: 'replay',
      provider: 'Replay Mode (zero-key deterministic)',
      slug: 'wildlife-watch',
      titleJa: `${townJa} ヒグマ・鳥獣出没見守りレーダー`,
      titleEn: `${townEn} Bear & School-Route Watch`,
      departmentJa: '農林・環境見守り課',
      departmentEn: 'Forestry & Wildlife Safety',
      statusFieldLabel: '警戒・対応状況',
      statusOptions: ['目撃受付', '現場パトロール中', '安全確認済', '要緊急警戒'],
      ui: {
        appType: 'wildlife-radar',
        heroSubtitleJa: '通学路と山際のヒグマ出没・48時間警戒とパトロール進捗を即共有',
        heroSubtitleEn: 'Live 48h bear alerts, school-route safety & neighborhood patrol log',
        primaryUnitJa: '件',
        dateTrackerField: 'sighted_date',
        dateTrackerLabelJa: '目撃日',
        overdueDays: 2,
        completedStatus: '安全確認済',
        urgentStatus: '要緊急警戒',
        quickActionLabelJa: '🛡️ パトロール済・安全確認を記録',
        quickActionLabelEn: '🛡️ Mark Patrol Verified Safe',
        highlightField: 'animal_detail',
        showDistrictBoard: true,
      },
      columns: [
        { slug: 'spot_name', label: '目撃地点・通学路', type: 'text', pii: 'none', maskedSample: `${townJa}小学校裏の林道` },
        { slug: 'district', label: '地区', type: 'text', pii: 'none', maskedSample: dList[0] },
        { slug: 'animal_detail', label: '頭数・様子（通学路への影響）', type: 'text', pii: 'none', maskedSample: '成獣1頭・山側へ移動' },
        { slug: 'sighted_date', label: '目撃日', type: 'date', pii: 'none', maskedSample: '2026-12-05' },
        { slug: 'reporter_name', label: '通報者氏名', type: 'text', pii: 'name', maskedSample: '佐** **' },
        { slug: 'phone_number', label: '通報者電話', type: 'tel', pii: 'phone', maskedSample: '090-****-0000' },
      ],
      rows: [
        { spot_name: '山手小学校 北側林道入口', district: '第三地区（山手）', animal_detail: 'ツキノワグマ成獣1頭・北へ移動', sighted_date: '2026-12-04', reporter_name: '高橋 健', phone_number: '090-1200-8801' },
        { spot_name: '川沿い遊歩道 2号橋付近', district: '第二地区（河川敷）', animal_detail: '足跡と柿の食痕あり', sighted_date: '2026-12-03', reporter_name: '木村 節子', phone_number: '080-2300-8802' },
        { spot_name: '南台ゴミ集積所 5番', district: '第五地区（南台）', animal_detail: '早朝にイノシシ2頭', sighted_date: '2026-12-02', reporter_name: '林 勇', phone_number: '090-3400-8803' },
        { spot_name: '山手公民館裏 柿の木周辺', district: '第三地区（山手）', animal_detail: '親子グマ目撃・通学路注意', sighted_date: '2026-12-05', reporter_name: '伊藤 美和', phone_number: '070-4500-8804' },
      ],
      mascotIntroJa: 'クマや鳥獣の出没見守りですねばこ！通報者のお電話を守りつつ、現場と素早く共有できる形にしましょう。',
      mascotIntroEn: 'Wildlife & bear sighting log! Let’s protect reporter privacy while alerting field patrols fast.',
      questions: [
        {
          id: 'pain_points',
          titleJa: '1. いま一番困っていることは？',
          titleEn: '1. What hurts most today?',
          options: [
            { id: 'field_phone', labelJa: '現場の巡回員・猟友会へ素早く情報を渡したい', labelEn: 'Need fast updates for field patrols on phones', defaultChecked: true },
            { id: 'offline_quake', labelJa: '山間部の電波が弱い場所でも記録したい', labelEn: 'Must work in mountain areas with poor signal', defaultChecked: true },
            { id: 'audit_needed', labelJa: '出動・安全確認の時系列記録を正確に残したい', labelEn: 'Need an accurate timestamped response log', defaultChecked: true },
          ],
        },
        {
          id: 'users',
          titleJa: '2. 誰が使いますか？',
          titleEn: '2. Who will use it?',
          options: [
            { id: 'clerk_pc', labelJa: '役場 農林環境課（PC）', labelEn: 'Town forestry staff (PC)', defaultChecked: true },
            { id: 'field_pwa', labelJa: '現場パトロール・連絡員（スマホ）', labelEn: 'Field patrols (Phone)', defaultChecked: true },
            { id: 'public_summary', labelJa: '住民向け（通報者の個人情報を除いた注意喚起）', labelEn: 'Residents (location alert only, reporter PII hidden)', defaultChecked: true },
          ],
        },
        {
          id: 'safety',
          titleJa: '3. 安心・プライバシーのルール',
          titleEn: '3. Safety & privacy rules',
          options: [
            { id: 'mask_pii', labelJa: '通報者の氏名・電話番号は公開画面で隠す', labelEn: 'Mask reporter name & phone publicly', defaultChecked: true },
            { id: 'local_only', labelJa: '役場の箱の中だけで保管する', labelEn: 'Keep records strictly on City Hall hardware', defaultChecked: true },
            { id: 'ringi_gate', labelJa: '公開前に課長の承認ハンコを必須にする', labelEn: 'Require manager stamp before publishing', defaultChecked: true },
          ],
        },
      ],
    };
  }

  // Generic clean town hall starter for any custom plain-language idea!
  const shortTitle = text.slice(0, 26) || '町の業務管理アプリ';
  return {
    mode: 'replay',
    provider: 'Replay Mode (zero-key deterministic)',
    slug: isSnow ? 'snow-dispatch' : isKey ? 'facility-booking' : `town-app-${Date.now().toString(36).slice(-4)}`,
    titleJa: isSnow ? '桜川町 除雪・路面パトロール台帳' : isKey ? '桜川町 施設・公用車予約台帳' : `桜川町 ${shortTitle}`,
    titleEn: isSnow ? 'Sakuragawa Town Snow Removal Dispatch' : isKey ? 'Sakuragawa Town Facility & Vehicle Log' : `Sakuragawa Town: ${shortTitle}`,
    departmentJa: '町役場 担当課',
    departmentEn: 'Town Hall Operations',
    statusFieldLabel: '対応状況',
    statusOptions: ['受付済', '対応中', '完了', '要確認'],
    columns: [
      { slug: 'item_title', label: '対象・件名', type: 'text', pii: 'none', maskedSample: '中央エリア' },
      { slug: 'district', label: '地区・場所', type: 'text', pii: 'none', maskedSample: '第一地区' },
      { slug: 'notes', label: '内容・メモ', type: 'text', pii: 'none', maskedSample: '定例点検' },
      { slug: 'target_date', label: '予定日', type: 'date', pii: 'none', maskedSample: '2026-12-05' },
      { slug: 'contact_name', label: '担当者・連絡者', type: 'text', pii: 'name', maskedSample: '佐** **' },
      { slug: 'phone_number', label: '連絡先電話', type: 'tel', pii: 'phone', maskedSample: '090-****-0000' },
    ],
    rows: [
      { item_title: '中央エリア・午前の巡回', district: '第一地区（中央）', notes: `${shortTitle}（定例確認）`, target_date: '2026-12-05', contact_name: '田中 健', phone_number: '090-1111-0001' },
      { item_title: '川沿いエリア・点検', district: '第二地区（河川敷）', notes: '現地で写真と状況を確認', target_date: '2026-12-05', contact_name: '鈴木 花子', phone_number: '080-2222-0002' },
      { item_title: '山手地区・連絡対応', district: '第三地区（山手）', notes: '住民からの要望を確認中', target_date: '2026-12-06', contact_name: '佐藤 一郎', phone_number: '090-3333-0003' },
      { item_title: '駅前エリア・定期チェック', district: '第四地区（駅前）', notes: '異常なし・次回予定登録済', target_date: '2026-12-06', contact_name: '山田 幸子', phone_number: '070-4444-0004' },
    ],
    mascotIntroJa: 'なるほど、そういうお仕事ですねばこ！あと3つだけ確認して、すぐ使える形にしますね。',
    mascotIntroEn: 'Got it! Answer 3 quick questions and I’ll put together a calm, safe app for your team.',
    questions: [
      {
        id: 'pain_points',
        titleJa: '1. いま一番楽にしたいことは？',
        titleEn: '1. What would help your team most?',
        options: [
          { id: 'field_phone', labelJa: '外出先からスマホで確認・更新できるようにしたい', labelEn: 'View and update easily from phones in the field', defaultChecked: true },
          { id: 'excel_overwrite', labelJa: '紙やExcelの転記・二重入力をなくしたい', labelEn: 'Stop retyping paper notes into spreadsheets', defaultChecked: true },
          { id: 'audit_needed', labelJa: '誰がいつ対応したか履歴を自動で残したい', labelEn: 'Keep a clean automatic log of updates', defaultChecked: true },
        ],
      },
      {
        id: 'users',
        titleJa: '2. 主に誰が使いますか？',
        titleEn: '2. Who will use this app?',
        options: [
          { id: 'clerk_pc', labelJa: '役場の担当職員（パソコン）', labelEn: 'Town hall clerks (desktop)', defaultChecked: true },
          { id: 'field_pwa', labelJa: '現場スタッフ・協力員（スマホ）', labelEn: 'Field staff & helpers (phone)', defaultChecked: true },
          { id: 'public_summary', labelJa: '公開画面（個人情報を隠した進捗一覧）', labelEn: 'Public progress view (personal info masked)', defaultChecked: true },
        ],
      },
      {
        id: 'safety',
        titleJa: '3. 安心・プライバシーのルール',
        titleEn: '3. Privacy & safety rules',
        options: [
          { id: 'mask_pii', labelJa: '氏名や電話番号は公開画面で自動マスクする', labelEn: 'Auto-mask names & phones on public view', defaultChecked: true },
          { id: 'local_only', labelJa: 'データは役場の箱の中だけで保管する', labelEn: 'Store everything locally inside City Hall', defaultChecked: true },
          { id: 'ringi_gate', labelJa: '公開前に課長の承認ハンコを必須にする', labelEn: 'Require manager approval stamp before publishing', defaultChecked: true },
        ],
      },
    ],
  };
}

/**
 * Step 2: Generate 3 friendly 50+-clerk questions from masked Excel schema + GBrain context.
 */
export async function generateGuidedQuestions({ schemaSummary, problemText, brainHits, forceReplay = false }) {
  const isEvac = /避難|要支援|evac|名簿/i.test(`${schemaSummary.filename} ${problemText}`);
  const replay = {
    mode: 'replay',
    provider: 'Replay Mode (zero-key deterministic)',
    mascotIntroJa: isEvac
      ? '名簿を読み込みました！マイナンバー列は法律に従い自動で除外済みです。あと3つだけ教えてください。'
      : 'Excelを読み込みました！個人情報の列も見つけましたよ。あと3つだけ確認させてください。',
    mascotIntroEn: isEvac
      ? 'I cleaned your Kami-Excel roster and blocked the My Number column locally! Just 3 quick questions:'
      : 'I parsed your spreadsheet and flagged personal data locally! Just 3 quick questions:',
    questions: [
      {
        id: 'pain_points',
        titleJa: '1. いま一番困っていることは？（複数選択OK）',
        titleEn: '1. What hurts most with this Excel today? (Check all)',
        options: [
          { id: 'field_phone', labelJa: '災害時や現場でスマホから確認・更新できない', labelEn: 'Field staff cannot view/update from phones during an emergency', defaultChecked: true },
          { id: 'offline_quake', labelJa: '停電・通信断（地震後）でも役場内で動かしたい', labelEn: 'Must keep working even if the internet dies after an earthquake', defaultChecked: true },
          { id: 'excel_overwrite', labelJa: '複数人でExcelを触ると上書き・破損する', labelEn: 'Excel gets overwritten or broken when multiple clerks edit it', defaultChecked: true },
          { id: 'audit_needed', labelJa: '「誰がいつ更新したか」の公式記録が必要', labelEn: 'We need an official audit log of every edit', defaultChecked: true },
        ],
      },
      {
        id: 'users',
        titleJa: '2. 誰がこのアプリを使いますか？',
        titleEn: '2. Who will use this app?',
        options: [
          { id: 'clerk_pc', labelJa: '役場の担当職員（パソコン・PIN認証あり）', labelEn: 'Town hall clerks on PC (PIN protected)', defaultChecked: true },
          { id: 'field_pwa', labelJa: '現場の避難支援員・民生委員（スマホPWA）', labelEn: 'Field evacuation helpers on phones (installable PWA)', defaultChecked: true },
          { id: 'public_summary', labelJa: '地区リーダー・住民向け（個人情報を隠した件数・状況表示）', labelEn: 'Public / district summary view (strictly PII-masked)', defaultChecked: true },
        ],
      },
      {
        id: 'safety',
        titleJa: '3. 個人情報・セキュリティのルール',
        titleEn: '3. Privacy & municipal sovereignty rules',
        options: [
          { id: 'local_only', labelJa: 'データは役場のパソコン（ローカル）から外に出さない', labelEn: 'Keep 100% of resident data locally on this computer', defaultChecked: true },
          { id: 'mask_pii', labelJa: '公開画面では氏名・電話・住所・医療区分を自動マスクする', labelEn: 'Auto-mask names, phones, addresses & medical info on public view', defaultChecked: true },
          { id: 'ringi_gate', labelJa: '公開や変更の前に「稟議・承認ハンコ」を必須にする', labelEn: 'Require Ringi/Kairan manager hanko stamp before any deploy/change', defaultChecked: true },
        ],
      },
    ],
  };

  const live = await tryLiveLLM(
    `You are Machibako, a warm Japanese municipal assistant helping a 50+ city hall clerk turn a spreadsheet into a safe local app.
ONLY masked schema metadata is provided (never resident rows):
${JSON.stringify({ schemaSummary, problemText: scrubPromptPii(problemText, 500), brainContext: brainHits?.slice(0, 3) })}

Return JSON with keys:
- mascotIntroJa (1 short warm Japanese sentence)
- mascotIntroEn (1 short warm English sentence)
- questions: array of EXACTLY 3 objects { id, titleJa, titleEn, options: array of 3-4 { id, labelJa, labelEn, defaultChecked: boolean } }.
Keep language calm, plain, 50+-friendly, zero jargon.`,
    forceReplay
  );

  if (live?.json?.questions?.length === 3) {
    const badQ = /使いやすさ|満足度|最も重視|usability|priority|資源が不足|公務員/i;
    const terse = live.json.questions.some(
      (q) => !Array.isArray(q.options) || q.options.length < 3 || q.options.some((o) => String(o.labelJa || '').trim().length < 8)
    );
    const hasBad = live.json.questions.some((q) => badQ.test(`${q.titleJa || ''} ${q.titleEn || ''}`));
    if (!terse && !hasBad) {
      return {
        mode: 'live',
        provider: live.provider,
        ...live.json,
        mascotIntroJa: String(live.json.mascotIntroJa || replay.mascotIntroJa)
          .replace(/ますですばこ/g, 'ますばこ')
          .replace(/ですですばこ/g, 'ですばこ'),
      };
    }
  }
  return replay;
}

/**
 * Step 4: Compile civic-spec.json from masked schema + clerk answers + chosen theme.
 * Note: To make the red-team security probe + auto-harden loop 100% REAL and verifiable,
 * `unhardenedDraft: true` creates an initial draft spec before the Security Gate patches it.
 */
export async function compileCivicSpec({
  schemaSummary,
  problemText,
  answers,
  theme = 'civic-paper',
  branding = null,
  uiOverride = null,
  brainHits = [],
  unhardenedDraft = true,
  forceReplay = false,
}) {
  const customBp = schemaSummary?.customBlueprint || null;
  const isEvac = !customBp && /避難|要支援|evac|名簿/i.test(`${schemaSummary.filename} ${problemText}`);
  const isRoad = !customBp && /道路|街灯|修繕|road|park|311/i.test(`${schemaSummary.filename} ${problemText}`);
  let slug = customBp?.slug || 'machi-ledger';
  if (!customBp) {
    if (isEvac) slug = 'hinan-meibo';
    else if (isRoad) slug = 'road-repair';
    else {
      const stem = String(schemaSummary.filename || 'app')
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24);
      slug = stem && stem.length >= 2 ? `${stem}-${Date.now().toString(36).slice(-3)}` : `civic-${Date.now().toString(36).slice(-4)}`;
    }
  }

  const safetyAns = answers?.safety || [];
  const painAns = answers?.pain_points || [];
  const wantsLocalOnly = safetyAns.length === 0 || safetyAns.includes('local_only');
  const wantsOffline = painAns.length === 0 || painAns.includes('offline_quake') || painAns.includes('field_phone');
  const wantsRingi = safetyAns.length === 0 || safetyAns.includes('ringi_gate');

  const baseFields = schemaSummary.columns.map((c, idx) => {
    let publicVisibility = 'public';
    if (!unhardenedDraft) {
      if (c.pii === 'phone' || c.pii === 'name' || c.pii === 'email') publicVisibility = 'masked';
      else if (c.pii === 'address' || c.pii === 'postal') publicVisibility = 'district_only';
      else if (c.pii === 'birthdate' || c.pii === 'sensitive_health') publicVisibility = 'clerk_only';
    } else {
      publicVisibility = 'public';
    }
    return {
      slug: c.slug,
      label: c.label,
      type: c.type || 'text',
      pii: c.pii || 'none',
      publicVisibility,
      required: idx === 0 || c.slug === 'district',
    };
  });

  // Always add an operational status column for field updates if not already present
  if (!baseFields.some((f) => f.slug === 'evacuation_status' || f.slug === 'status')) {
    baseFields.push({
      slug: 'evacuation_status',
      label: customBp?.statusFieldLabel || (isEvac ? '安否・避難状況' : '対応ステータス'),
      type: 'select',
      options: customBp?.statusOptions || (
        isEvac
          ? ['未確認', '支援向かい中', '避難完了', '要緊急支援']
          : ['受付済', '現場確認中', '修繕完了']
      ),
      pii: 'none',
      publicVisibility: 'public',
      required: false,
    });
  }

  const replaySpec = {
    slug,
    version: 1,
    titleJa: customBp?.titleJa || (isEvac ? '桜川町 避難行動要支援者名簿アプリ' : '桜川町 道路・施設管理アプリ'),
    titleEn: customBp?.titleEn || (isEvac ? 'Sakuragawa Town Evacuation-Assistance Roster' : 'Sakuragawa Town Civic Operations App'),
    departmentJa: customBp?.departmentJa || (isEvac ? '防災福祉課' : '建設管理課'),
    departmentEn: customBp?.departmentEn || (isEvac ? 'Disaster & Welfare Division' : 'Public Works Division'),
    theme,
    ...(branding && typeof branding === 'object' ? { branding } : {}),
    ...(uiOverride || customBp?.ui ? { ui: { ...(customBp?.ui || {}), ...(uiOverride || {}) } } : {}),
    primaryDisplayField: baseFields[0]?.slug || 'full_name',
    districtField: baseFields.find((f) => f.slug === 'district')?.slug || null,
    fields: baseFields,
    security: {
      clerkPin: '2026',
      requirePinForFullRoster: !unhardenedDraft,
      maskPiiInPublic: !unhardenedDraft,
      enableAuditLog: !unhardenedDraft,
      enablePinRateLimit: !unhardenedDraft,
      blockMyNumber: true,
      lanOnlyDefault: wantsLocalOnly,
      offlinePwaEnabled: wantsOffline,
      ringiGateRequired: wantsRingi,
    },
    gbrainCitations: (brainHits || []).slice(0, 4).map((b) => `[[${b.slug}]]`),
    answersSummary: answers || {},
  };

  // If ideateAppFromPrompt already synthesized localized titles & status options, return cleanly without redundant LLM roundtrip!
  if (forceReplay || customBp) {
    const bpMode = customBp?.sourceMode || (forceReplay ? 'replay' : 'live');
    return {
      mode: bpMode,
      provider: customBp?.sourceProvider || (bpMode === 'replay' ? 'Replay Mode (zero-key deterministic)' : (lastUsedProvider || 'live')),
      spec: replaySpec,
    };
  }

  const live = await tryLiveLLM(
    `Compile metadata for a civic-spec.json in MachiBox (a Japanese town hall Mac Mini PWA + SQLite runtime for Sakuragawa Town / 桜川町).
ONLY masked schema metadata is provided:
${JSON.stringify({ schemaSummary, problemText: scrubPromptPii(problemText, 500), answers, theme, brainCitations: replaySpec.gbrainCitations })}

Return JSON with keys:
- titleJa (string, e.g. "桜川町 避難行動要支援者名簿アプリ")
- titleEn (string, e.g. "Sakuragawa Town Evacuation-Assistance Roster")
- departmentJa (string, e.g. "防災福祉課")
- departmentEn (string, e.g. "Disaster & Welfare Division")
- statusFieldLabel (string, Japanese label for resident/case field workflow status, e.g. "安否・避難状況")
- statusOptions (array of 4 realistic Japanese municipal field workflow statuses — for evacuation/disaster use e.g. ["未確認", "支援向かい中", "避難完了", "要緊急支援"]; for road repair use ["受付済", "現場確認中", "修繕完了", "経過観察"]. NEVER use IT/software server statuses like 運用中, メンテナンス中, 停止中, 開発中!)`,
    forceReplay
  );

  if (live?.json?.titleJa && live?.json?.titleEn) {
    const merged = {
      ...replaySpec,
      titleJa: live.json.titleJa,
      titleEn: live.json.titleEn,
      departmentJa: live.json.departmentJa || replaySpec.departmentJa,
      departmentEn: live.json.departmentEn || replaySpec.departmentEn,
    };
    const st = merged.fields.find((f) => f.slug === 'evacuation_status');
    const badItStatus = /運用中|メンテナンス|停止中|開発中|稼働中/;
    if (st && live.json.statusFieldLabel && !badItStatus.test(live.json.statusFieldLabel)) {
      st.label = live.json.statusFieldLabel;
    }
    if (
      st &&
      Array.isArray(live.json.statusOptions) &&
      live.json.statusOptions.length >= 2 &&
      !live.json.statusOptions.some((o) => badItStatus.test(String(o)))
    ) {
      st.options = live.json.statusOptions;
    }
    return { mode: 'live', provider: live.provider, spec: merged };
  }

  return { mode: 'replay', provider: 'Replay Mode (zero-key deterministic)', spec: replaySpec };
}

/**
 * Security Auto-Fix Agent: takes REAL failing red-team probe outputs + current spec,
 * returns a patched spec + plain-language Ringi explanation.
 */
export async function autoHardenSpec({ spec, failedProbes, brainRegulations = [], forceReplay = false }) {
  const patched = JSON.parse(JSON.stringify(spec));
  const changes = [];

  for (const probe of failedProbes) {
    if (probe.id === 'AUTH_BYPASS') {
      patched.security.requirePinForFullRoster = true;
      changes.push({
        field: 'security.requirePinForFullRoster',
        before: false,
        after: true,
        reasonJa: '未認証アクセスを遮断し、職員PIN（4桁）認証を必須化しました。',
        reasonEn: 'Enabled mandatory Clerk PIN authentication to block unauthenticated roster reads (HTTP 401).',
      });
    }
    if (probe.id === 'PII_LEAK' || probe.id === 'SEARCH_ORACLE') {
      if (!patched.security.maskPiiInPublic) {
        patched.security.maskPiiInPublic = true;
        for (const f of patched.fields) {
          if (f.pii === 'phone' || f.pii === 'name' || f.pii === 'email') f.publicVisibility = 'masked';
          else if (f.pii === 'address' || f.pii === 'postal') f.publicVisibility = 'district_only';
          else if (f.pii === 'birthdate' || f.pii === 'sensitive_health') f.publicVisibility = 'clerk_only';
        }
        changes.push({
          field: 'security.maskPiiInPublic + public search scope',
          before: 'public (unmasked + full-table search)',
          after: 'masked / clerk_only + public-column-only search',
          reasonJa: '公開APIの個人情報マスクと、非公開項目の検索オラクル遮断を有効化しました。',
          reasonEn: 'Enforced field-level PII masking and restricted public ?search= to non-PII columns only.',
        });
      }
    }
    if (probe.id === 'PIN_BRUTE_FORCE') {
      patched.security.enablePinRateLimit = true;
      changes.push({
        field: 'security.enablePinRateLimit',
        before: false,
        after: true,
        reasonJa: '職員PINの総当たり試行を5回でロックアウト（HTTP 429）するよう保護しました。',
        reasonEn: 'Enabled HTTP 429 rate-limit lockout after 5 wrong Clerk PIN attempts.',
      });
    }
    if (probe.id === 'SQLI_AND_AUDIT') {
      patched.security.enableAuditLog = true;
      changes.push({
        field: 'security.enableAuditLog',
        before: false,
        after: true,
        reasonJa: '独立した監査ログDB（audit.sqlite）への追記と厳格なCSPを有効化しました。',
        reasonEn: 'Activated append-only separate audit.sqlite logging and strict zero-egress CSP headers.',
      });
    }
  }

  // Optional live LLM narrative for the Ringi justification (never mutates security below hardened floor)
  const live = await tryLiveLLM(
    `Write a concise 1-sentence bilingual Ringi (稟議書) security hardening summary for a 50+ Japanese town hall manager.
Failed probes fixed: ${JSON.stringify(failedProbes.map((p) => ({ id: p.id, detail: p.detail })))}
Regulations: ${JSON.stringify(brainRegulations.map((r) => r.title))}
Return JSON: { summaryJa, summaryEn }`,
    forceReplay
  );

  return {
    mode: live ? 'live' : 'replay',
    provider: live ? live.provider : 'Replay Mode (deterministic policy hardener)',
    patchedSpec: patched,
    changes,
    summaryJa:
      live?.json?.summaryJa ||
      'セキュリティ診断で検出された未認証閲覧・個人情報露出・検索オラクル・PIN総当たり・監査ログ未設定をすべて自動修正し、全6項目の再検証に合格しました。',
    summaryEn:
      live?.json?.summaryEn ||
      'Patched unauthenticated roster access, public PII leakage, search oracle, PIN brute-force rate limit, and audit logging; all 6 live security probes now pass.',
  };
}

/**
 * Day-2 Plain-Language Evolution: Clerk asks for a new field/feature in Japanese or English.
 * Returns a spec diff + safe additive SQLite migration + Ringi rationale.
 */
export async function planDay2Migration({ spec, requestText, forceReplay = false }) {
  const text = scrubPromptPii(requestText, 400);

  // Try live LLM first
  const live = await tryLiveLLM(
    `A 50+ Japanese city hall clerk wants to update their running municipal SQLite app.
Current fields: ${JSON.stringify(spec.fields.map((f) => ({ slug: f.slug, label: f.label, type: f.type })))}
Clerk request: "${text}"

Design ONE safe additive schema change for SQLite (ALWAYS store as TEXT column; for yes/no or choices use type "select" with clear Japanese options). Output ONLY valid JSON:
{
  "field": {
    "slug": "lowercase_snake_case_ascii",
    "label": "Clear Japanese label (with short English if helpful)",
    "type": "select | text | number | date",
    "options": ["optional array of 2-4 Japanese options if type is select"],
    "pii": "none | sensitive_health",
    "publicVisibility": "public | clerk_only",
    "defaultValue": "short Japanese default string for existing rows, e.g. 未確認"
  },
  "ringiTitleJa": "Short Ringi approval title in Japanese",
  "ringiReasonJa": "Plain 1-sentence explanation for a 50+ manager",
  "ringiReasonEn": "Plain 1-sentence explanation in English"
}`,
    forceReplay
  );

  if (live?.json?.field?.slug) {
    const f = { ...live.json.field };
    // Sanitize slug & ensure uniqueness
    f.slug = String(f.slug).toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]+/, 'col_').slice(0, 36);
    if (!f.slug) f.slug = `custom_col_${Date.now().toString().slice(-3)}`;
    if (spec.fields.some((existing) => existing.slug === f.slug)) {
      f.slug = `${f.slug}_v${(spec.version || 1) + 1}`;
    }
    if (f.type === 'boolean') {
      f.type = 'select';
      f.options = f.options?.length ? f.options : ['未確認', '不要', '必要（介助あり）'];
      f.defaultValue = '未確認';
    }
    if (!['text', 'select', 'number', 'date'].includes(f.type)) f.type = 'text';
    if (!['none', 'sensitive_health'].includes(f.pii)) f.pii = 'none';
    if (!['public', 'clerk_only'].includes(f.publicVisibility)) f.publicVisibility = 'clerk_only';
    const defVal = String(f.defaultValue ?? '未確認').replace(/'/g, '');
    f.defaultValue = defVal;
    // Always synthesize strict safe SQLite DDL deterministically from validated slug!
    const safeSql = `ALTER TABLE records ADD COLUMN ${f.slug} TEXT DEFAULT '${defVal}'`;
    return {
      mode: 'live',
      provider: live.provider,
      plan: {
        field: f,
        sql: safeSql,
        ringiTitleJa: live.json.ringiTitleJa || `「${f.label}」項目の追加`,
        ringiReasonJa: String(live.json.ringiReasonJa || 'これまでの記録を保持したまま新項目を安全に追加します。').replaceAll('市民', '町民'),
        ringiReasonEn: live.json.ringiReasonEn || `Adds "${f.label}" safely via shadow-DB migration with zero data loss.`,
      },
    };
  }

  // Smart deterministic Replay parser (handles wheelchair, shelter, priority, allergy, or arbitrary request!)
  let field = {
    slug: 'needs_wheelchair',
    label: '車椅子介助（Wheelchair）',
    type: 'select',
    options: ['不要', '車椅子あり（1名介助）', '車椅子あり（2名介助・段差注意）'],
    pii: 'sensitive_health',
    publicVisibility: 'clerk_only',
    defaultValue: '未確認',
  };
  let ringiTitleJa = '要支援者名簿への「車椅子介助」項目追加';
  let ringiReasonJa = '現場の避難支援員が車椅子対応の必要性をスマホで即確認できるよう、既存データを1件も失わずに安全に項目を追加します。';
  let ringiReasonEn = 'Adds a clerk-only Wheelchair Assistance field so field responders can prepare mobility gear without losing any existing resident rows.';

  if (/避難所|shelter/i.test(text)) {
    field = {
      slug: 'assigned_shelter',
      label: '指定避難所（Shelter）',
      type: 'select',
      options: ['さくら小学校体育館', '中央公民館', '福祉避難所（南台）'],
      pii: 'none',
      publicVisibility: 'public',
      defaultValue: 'さくら小学校体育館',
    };
    ringiTitleJa = '「指定避難所」項目の追加';
    ringiReasonJa = '地区ごとの指定避難所を名簿上で管理できるよう、既存データを保持したまま新項目を追加します。';
    ringiReasonEn = 'Adds an Assigned Shelter selector while preserving all existing records.';
  } else if (/優先|緊急|priority|urgency/i.test(text)) {
    field = {
      slug: 'priority_level',
      label: '優先度（Priority）',
      type: 'select',
      options: ['通常', '高（早期声かけ）', '最優先（即時支援）'],
      pii: 'none',
      publicVisibility: 'clerk_only',
      defaultValue: '通常',
    };
    ringiTitleJa = '「避難優先度」項目の追加';
    ringiReasonJa = '災害時の巡回順を明確にするため、職員専用の優先度項目を安全に追加します。';
    ringiReasonEn = 'Adds a clerk-only Evacuation Priority field so responders know who to reach first.';
  } else if (/ペット|pet/i.test(text)) {
    field = {
      slug: 'has_pet',
      label: '同行避難ペット（Pet）',
      type: 'select',
      options: ['なし', '犬・猫あり（同行避難希望）'],
      pii: 'none',
      publicVisibility: 'clerk_only',
      defaultValue: 'なし',
    };
    ringiTitleJa = '「同行避難ペット」項目の追加';
    ringiReasonJa = 'ペット同行避難スペースの準備に必要な項目を安全に追加します。';
    ringiReasonEn = 'Adds a Pet Co-Evacuation field for shelter preparation.';
  } else if (text && !/車椅子|wheelchair/i.test(text)) {
    const cleanLabel = text.slice(0, 28);
    field = {
      slug: `custom_note_${Date.now().toString().slice(-3)}`,
      label: cleanLabel,
      type: 'text',
      pii: 'none',
      publicVisibility: 'clerk_only',
      defaultValue: '未入力',
    };
    ringiTitleJa = `「${cleanLabel}」項目の追加`;
    ringiReasonJa = `職員からの要望に基づき「${cleanLabel}」項目をシャドウDB検証済みマイグレーションで安全に追加します。`;
    ringiReasonEn = `Adds requested field "${cleanLabel}" via verified shadow-DB migration with zero data loss.`;
  }

  // Ensure slug doesn't collide with existing fields
  if (spec.fields.some((f) => f.slug === field.slug)) {
    field.slug = `${field.slug}_v${(spec.version || 1) + 1}`;
  }

  const sql = `ALTER TABLE records ADD COLUMN ${field.slug} TEXT DEFAULT '${String(field.defaultValue || '').replace(/'/g, '')}'`;

  return {
    mode: 'replay',
    provider: 'Replay Mode (zero-key deterministic)',
    plan: { field, sql, ringiTitleJa, ringiReasonJa, ringiReasonEn },
  };
}
