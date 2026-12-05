<script setup>
import { ref, computed, onMounted } from 'vue';
import MachibakoSays from '../components/MachibakoSays.vue';
import RingiStamp from '../components/RingiStamp.vue';

const lang = ref('ja');
const activeTab = ref('create'); // 'create' | 'manage' | 'brain'
const showInspector = ref(false);
const showSettings = ref(false);

const status = ref(null);
const apps = ref([]);

// Wizard state (Steps 1 -> 2 -> 3 -> 4)
const step = ref(1);
const busy = ref(false);
const errorBanner = ref('');

// Step 1: Kami-Excel Import
const importData = ref(null);
const problemText = ref('');

// Step 2: Guided 3 Questions + 3 Visual Themes
const questionsData = ref(null);
const selectedAnswers = ref({});
const selectedTheme = ref('civic-paper');

const THEMES = [
  {
    id: 'civic-paper',
    nameJa: '市役所デスク（標準）',
    nameEn: 'Civic Paper (Standard)',
    descJa: '目に優しい和紙色と藍色。50代以上の職員に読みやすい標準デザイン。',
    descEn: 'Calm warm paper & indigo. High readability for 50+ town hall staff.',
    swatch: ['#FAF7F2', '#1B2A4A', '#C83E2B'],
  },
  {
    id: 'field-contrast',
    nameJa: '現場パトロール（高視認）',
    nameEn: 'Field High-Contrast',
    descJa: '屋外・災害現場のスマホ画面でもはっきり見える高コントラスト設計。',
    descEn: 'Extra-bold outdoor readability for disaster field phones.',
    swatch: ['#EEF2F6', '#0F172A', '#C2410C'],
  },
  {
    id: 'warm-town',
    nameJa: '温もりタウン（住民向け）',
    nameEn: 'Warm Town Portal',
    descJa: '親しみやすい深緑とクリーム色。地域住民・民生委員との共有に最適。',
    descEn: 'Welcoming forest green & cream for community coordination.',
    swatch: ['#FDF8F1', '#1D5B4C', '#C83E2B'],
  },
];

// Step 3: Provisioned App + Red-Team Security Probes + Ringi Approval
const provisioned = ref(null);
const redteamBefore = ref(null);
const hardenResult = ref(null);
const activeProbeReport = computed(() => hardenResult.value?.afterReport || redteamBefore.value);
const approverName = ref('佐藤 課長（防災福祉課）');
const managerPin = ref('8888'); // Separation of duties: Manager PIN (8888) != Field Clerk PIN (2026)
const approvalResult = ref(null);
const stampedLive = ref(false);

// Manage & Day-2 tab
const selectedAppSlug = ref('');
const managedDetail = ref(null);
const day2Request = ref('車椅子介助（needs wheelchair）列を追加して');
const day2PlanResult = ref(null);
const day2Stamped = ref(false);
const day2Message = ref('');
const phoneFrameKey = ref(0);
const showPhonePreview = ref(true);

function printRingi() {
  window.print();
}

async function launchFromBrainPlaybook(uc) {
  activeTab.value = 'create';
  step.value = 1;
  customWhisper.value = null;
  if (/evacuation|避難/i.test(uc.slug + uc.title)) {
    await loadSampleExcel('evacuation');
  } else if (/road|道路/i.test(uc.slug + uc.title)) {
    await loadSampleExcel('roads');
  } else {
    importData.value = null;
    problemText.value = `${uc.title} — ${uc.excerpt}`;
    customWhisper.value = lang.value === 'ja'
      ? {
          pose: 'happy',
          headline: `「${uc.title.slice(0, 14)}…」ですね！`,
          say: 'この業務のExcelファイル（.xlsx / .csv）をここにアップロードしていただければ、すぐ設計を始めますばこ！',
          sub: `参照プレイブック: [[${uc.slug}]]`,
        }
      : {
          pose: 'happy',
          headline: `Ready for ${uc.title.slice(0, 26)}!`,
          say: 'Upload your town’s .xlsx or .csv for this workflow, and I’ll inspect it locally right away!',
          sub: `Playbook loaded: [[${uc.slug}]]`,
        };
  }
}

// GBrain tab
const brainList = ref({ status: null, useCases: [], regulations: [], appLogs: [] });
const brainQuery = ref('');
const brainSearchResult = ref(null);
const activeBrainDoc = ref(null);

// Settings state
const settingsPublicUrl = ref('');
const settingsForceReplay = ref(false);
const settingsKeys = ref({ GEMINI_API_KEY: '', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', OPENROUTER_API_KEY: '' });

// Talkative Konpe-style Machibako voice & quick-ask chips
const tipIndex = ref(0);
const customWhisper = ref(null); // { pose?, headline, say, sub }

const quickChips = computed(() =>
  lang.value === 'ja'
    ? [
        { id: 'mynumber', label: '💬 なぜマイナンバーを除外？' },
        { id: 'quake', label: '📡 地震でネットが切れたら？' },
        { id: 'rollback', label: '⏪ 変更を間違えたら戻せる？' },
        { id: 'macmini', label: '📦 なぜ役場の箱で動かすの？' },
      ]
    : [
        { id: 'mynumber', label: '💬 Why block My Number?' },
        { id: 'quake', label: '📡 What if Wi-Fi dies?' },
        { id: 'rollback', label: '⏪ Can I undo changes?' },
        { id: 'macmini', label: '📦 Why a box in City Hall?' },
      ]
);

function handleMachibakoChip(chip) {
  const jaMap = {
    mynumber: {
      pose: 'alert',
      headline: '法律で取り扱いが厳しく制限されていますばこ！',
      say: 'マイナンバーは一般業務の台帳に混ぜて保存できない決まりです。だから役場の箱の中で見つけた瞬間に自動で外しますばこ！',
      sub: '出典 GBrain: [[regulations/my-number-act]]（チェックディジット検証）',
    },
    quake: {
      pose: 'working',
      headline: 'ネットが切れても動きますばこ！',
      say: 'スマホに入れたPWAと役場のMac Miniだけで動き続けます。通信が切れている間の安否更新も、つながり次第自動で同期しますばこ。',
      sub: '出典 GBrain: [[use-cases/01-evacuation-roster]]',
    },
    rollback: {
      pose: 'happy',
      headline: 'ボタンひとつで元どおりですばこ！',
      say: '本番を触るまえにコピーDBでテストします。変更のあとでも1クリックで前の画面とデータに戻せて安心ですばこ！',
      sub: '出典 GBrain: [[regulations/procurement-ringi-kairan]] · 独立監査DBに全記録を保存',
    },
    macmini: {
      pose: 'happy',
      headline: '住民の大切な名簿を役場の外に出しませんばこ！',
      say: 'クラウドに預けず役場の1台の箱で動かせるので、小さな町役場でも安心して運用できますばこ。',
      sub: '出典 GBrain: [[regulations/three-layer-separation]] · [[regulations/procurement-ringi-kairan]]',
    },
  };
  const enMap = {
    mynumber: {
      pose: 'alert',
      headline: 'Restricted by Japan’s My Number Act!',
      say: 'Individual Numbers cannot be stored in general municipal apps—so I verify the 12-digit check-digit locally and drop the column before saving.',
      sub: 'GBrain citation: [[regulations/my-number-act]]',
    },
    quake: {
      pose: 'working',
      headline: 'Keeps running with zero internet!',
      say: 'The installed phone PWA + City Hall Mac Mini SQLite keep working offline. Field updates queue locally and auto-sync when connectivity returns.',
      sub: 'GBrain citation: [[use-cases/01-evacuation-roster]]',
    },
    rollback: {
      pose: 'happy',
      headline: '1-click undo — DB and all!',
      say: 'Every Day-2 change runs on a VACUUM INTO shadow clone first. Rollback restores both schema and data while keeping audit.sqlite intact.',
      sub: 'GBrain citation: [[regulations/procurement-ringi-kairan]]',
    },
    macmini: {
      pose: 'happy',
      headline: 'Citizen data stays inside City Hall!',
      say: 'One affordable local box runs 24/7 with zero SaaS lock-in, aligned with Japanese municipal network separation guidelines.',
      sub: 'GBrain citation: [[regulations/three-layer-separation]]',
    },
  };
  customWhisper.value = (lang.value === 'ja' ? jaMap : enMap)[chip.id] || null;
}

const tipsJa = [
  { headline: 'おまかせくださいばこ！', say: '住民のお名前や電話番号は役場の箱から外に出ません。職員さんだけで安心して使えますばこ！' },
  { headline: '神Excelもお手のものですばこ！', say: '和暦や「〃」や全角数字も、ぜんぶ自動で読みやすく整えますばこ。' },
  { headline: 'ハンコを押すまで公開しませんばこ！', say: '課長さんの承認ハンコを押すまで本番には出ないので、何度でも安心して確認できますばこ。' },
  { headline: '災害の現場でも動きますばこ！', say: 'ネットが切れてもスマホPWAから名簿を見られるので、避難支援の現場でも安心ですばこ。' },
];
const tipsEn = [
  { headline: 'Leave it to me!', say: 'Zero resident rows ever leave City Hall—only masked column headers touch the LLM.' },
  { headline: 'Kami-Excel? Handled!', say: 'I normalize 和暦 era dates, full-width digits, and 〃 dittos 100% locally.' },
  { headline: 'Hanko = Deploy Gate!', say: 'Nothing goes live until you stamp 承認 on the Ringi sheet—and rollback is 1 click.' },
  { headline: 'Quake-proof local box!', say: 'Even if the internet goes dark, your Mac Mini and installed phone PWA keep running.' },
];

function tapMachibako() {
  const arr = lang.value === 'ja' ? tipsJa : tipsEn;
  const pick = arr[tipIndex.value % arr.length];
  customWhisper.value = {
    pose: 'happy',
    headline: pick.headline,
    say: pick.say,
    sub: lang.value === 'ja' ? '（もう一度タップで別のひとこと）' : '(Tap Machibako again for another note)',
  };
  tipIndex.value++;
}

function selectTheme(th) {
  selectedTheme.value = th.id;
  customWhisper.value = lang.value === 'ja'
    ? {
        pose: 'happy',
        headline: '見やすいデザインですねばこ！',
        say: `「${th.nameJa}」を選びましたばこ。次は安全チェックを実行してみましょう！`,
        sub: th.descJa,
      }
    : {
        pose: 'happy',
        headline: 'Nice look!',
        say: `Picked "${th.nameEn}". Ready to build the SQLite app and run live security probes!`,
        sub: th.descEn,
      };
}

const mascotPose = computed(() => {
  if (customWhisper.value?.pose) return customWhisper.value.pose;
  if (errorBanner.value) return 'alert';
  if (busy.value) return 'working';
  if (activeTab.value === 'create') {
    if (step.value === 1 && importData.value?.blockedColumns?.length) return 'alert';
    if (step.value === 3 && activeProbeReport.value && !activeProbeReport.value.allPassed) return 'alert';
    if (step.value === 3 && !stampedLive.value) return 'working';
  }
  return 'happy';
});

const mascotSpeech = computed(() => {
  if (customWhisper.value) return customWhisper.value;
  if (busy.value) {
    return lang.value === 'ja'
      ? { headline: 'いそいで確認していますばこ…', say: '役場の箱の中でローカル検査を進めています。少々お待ちくださいね。', sub: '' }
      : { headline: 'Working on it…', say: 'Running local verification on the City Hall Mac Mini.', sub: '' };
  }
  if (activeTab.value === 'brain') {
    return lang.value === 'ja'
      ? {
          headline: '自治体の知恵袋（GBrain）ですばこ！',
          say: '日本の自治体事例12件とルールをローカル検索できます。気になるカードを押してみてくださいばこ！',
          sub: 'Markdown + [[wikilinks]] で法令どうしが繋がっています。',
        }
      : {
          headline: 'Meet my local Municipal GBrain!',
          say: '12 real Japanese town hall playbooks + 4 legal guides indexed in embedded PGLite. Click any card to traverse [[wikilinks]]!',
          sub: 'Powered by garrytan/gbrain (PGLite + pgvector + CJK FTS).',
        };
  }
  if (activeTab.value === 'manage') {
    if (day2PlanResult.value && !day2Stamped.value) {
      return lang.value === 'ja'
        ? {
            headline: '0件ロス！安全に足せましたばこ！',
            say: `コピーDBで全${day2PlanResult.value.shadowResult.rowsAfter}件の移行テスト合格です！ハンコを押せばスマホにも反映されますばこ。`,
            sub: '万が一のときも1クリックで前のバージョンに戻せます（監査記録も消えません）。',
          }
        : {
            headline: '0 rows lost — shadow test passed!',
            say: `Migrated all ${day2PlanResult.value.shadowResult.rowsAfter} rows on a VACUUM INTO clone! Stamp 承認 to update phones live.`,
            sub: 'Pre-change SQLite snapshot saved for 1-click rollback.',
          };
    }
    return lang.value === 'ja'
      ? {
          headline: '公開あとの変更もおまかせですばこ！',
          say: '「車椅子介助を足したい」など普段の言葉で頼むだけ。先にコピーDBで試すので壊れませんばこ！',
          sub: 'QRコードをスマホで読み取ると現場用PWAとしてホーム画面に入れられます。',
        }
      : {
          headline: 'Day-2 ops? Leave it to me!',
          say: 'Ask for changes in plain words—I test every SQL migration on a shadow clone first!',
          sub: 'Scan the QR code on a phone to install the standalone PWA.',
        };
  }

  // Create wizard speech (Polite ですばこ / RED alarm -> GREEN relief -> Stamped thanks!)
  if (step.value === 1) {
    if (importData.value?.blockedColumns?.length) {
      return lang.value === 'ja'
        ? {
            headline: 'たいへん！マイナンバー列を見つけましたばこ！',
            say: 'この名簿にはマイナンバーが入っていたので、保存せずに自動で外しましたばこ。和暦や「〃」も整えましたよ！',
            sub: `和暦 ${importData.value.stats.warekiConvertedCount}件・〃 ${importData.value.stats.dittoFilledCount}件を自動整形済み · 住民データは1件も外へ送信しません`,
          }
        : {
            headline: 'Hold on — My Number column caught!',
            say: 'Refused locally under Japan’s My Number Act before saving anything to disk! Also cleaned your Kami-Excel quirks.',
            sub: `${importData.value.stats.warekiConvertedCount} 和暦 dates & ${importData.value.stats.dittoFilledCount} 〃 dittos normalized locally`,
          };
    }
    return lang.value === 'ja'
      ? {
          headline: 'こんにちは！まちばこですばこ！',
          say: 'お困りのExcelファイルをここに入れてください。パソコンが苦手でも、順番に安全にアプリを作れますばこ！',
          sub: 'まずは下の「避難行動要支援者名簿（神Excel）」でお試しください。',
        }
      : {
          headline: 'Leave it to me! Drop your Kami-Excel!',
          say: 'Hi, I’m Machibako! No coding or cloud setup—click the Evacuation Roster below to watch me clean & harden it.',
          sub: 'All resident rows stay 100% inside City Hall’s Mac Mini.',
        };
  }
  if (step.value === 2) {
    return lang.value === 'ja'
      ? {
          headline: 'あと3つだけ教えてくださいばこ！',
          say: questionsData.value?.mascotIntroJa || 'チェックを入れて見やすい色を選ぶだけで、安全な設計書を作りますばこ。',
          sub: 'GBrainの自治体ルールを自動で組み込んでいます。',
        }
      : {
          headline: 'Just 3 quick checkboxes!',
          say: questionsData.value?.mascotIntroEn || 'Pick your town’s rules & favorite calm theme—I’ll compile a strict civic-spec.json!',
          sub: 'Grounded in local GBrain Japanese municipal regulations.',
        };
  }
  if (step.value === 3) {
    if (activeProbeReport.value && !activeProbeReport.value.allPassed) {
      return lang.value === 'ja'
        ? {
            headline: 'たいへん！電話番号が丸見えですばこ！',
            say: '公開前の安全テストで未認証閲覧や検索漏れが見つかりました。赤いボタンを押していただければ、ぜんぶ直して再検査しますばこ！',
            sub: '6項目の実機HTTPテストに合格するまで公開をロックしています。',
          }
        : {
            headline: 'Alert — phone numbers & side channels exposed!',
            say: 'Live HTTP probes caught unauthenticated access, PII leakage, search oracle & missing rate limit! Click Auto-Harden to fix & re-probe.',
            sub: 'Publishing is blocked (HTTP 403) until all 6 live probes pass GREEN.',
          };
    }
    if (activeProbeReport.value?.allPassed && !stampedLive.value) {
      return lang.value === 'ja'
        ? {
            headline: 'よかった！ぜんぶ安全になりましたばこ！',
            say: '6つの安全テストがすべて合格です！下の稟議書を確認して、赤い「承認」ハンコを押してくださいばこ！',
            sub: 'この名簿はPINを知っている職員さんだけが見られますばこ。',
          }
        : {
            headline: 'Relieved — all 6 probes GREEN!',
            say: 'Every live HTTP & side-channel check passed! Review the Ringi sheet and stamp 承認 to publish.',
            sub: 'We didn’t fight Japanese bureaucracy—we made its stamp the deploy gate.',
          };
    }
    return lang.value === 'ja'
      ? {
          headline: 'おつかれさまでした！公開完了ですばこ！',
          say: '役場のMac Miniで動き始めました！右のQRコードをスマホで読み取ると、現場からすぐ使えますばこ。',
          sub: '初期職員PINは「2026」（作成画面でのみ案内）・公開画面は個人情報を自動マスク中。',
        }
      : {
          headline: 'All done — published live on City Hall’s box!',
          say: 'Stamped 承認! Scan the QR on a phone to install the PWA (initial demo Clerk PIN: 2026) or try Day-2 migration.',
          sub: 'Every record lives in prod.sqlite and every action in immutable audit.sqlite.',
        };
  }
  return { headline: '', say: '', sub: '' };
});

async function refreshStatus() {
  const res = await fetch('/api/status');
  status.value = await res.json();
  apps.value = status.value.apps || [];
  settingsPublicUrl.value = status.value.publicUrl || '';
  settingsForceReplay.value = Boolean(status.value.llm?.forceReplay);
  if (!selectedAppSlug.value && apps.value.length > 0) {
    selectedAppSlug.value = apps.value[0].slug;
  }
}

async function loadBrainList() {
  const res = await fetch('/api/brain/list');
  brainList.value = await res.json();
}

async function runBrainSearch() {
  if (!brainQuery.value.trim()) {
    brainSearchResult.value = null;
    return;
  }
  const res = await fetch(`/api/brain/query?q=${encodeURIComponent(brainQuery.value.trim())}`);
  brainSearchResult.value = await res.json();
}

async function openBrainDoc(slug) {
  const res = await fetch(`/api/brain/doc?slug=${encodeURIComponent(slug)}`);
  if (res.ok) activeBrainDoc.value = await res.json();
}

function renderSafeMarkdown(md) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const fmtInline = (line) =>
    esc(line)
      .replace(/`([^`]+)`/g, '<code class="md-code">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  const lines = String(md || '').split(/\r?\n/);
  const out = [];
  let inList = false;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^###\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h4>${fmtInline(line.replace(/^###\s+/, ''))}</h4>`);
    } else if (/^##\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h3>${fmtInline(line.replace(/^##\s+/, ''))}</h3>`);
    } else if (/^#\s+/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<h2>${fmtInline(line.replace(/^#\s+/, ''))}</h2>`);
    } else if (/^>\s?/.test(line)) {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<blockquote>${fmtInline(line.replace(/^>\s?/, ''))}</blockquote>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${fmtInline(line.replace(/^[-*]\s+/, ''))}</li>`);
    } else if (line.trim() === '---') {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push('<hr />');
    } else if (line.trim() === '') {
      if (inList) { out.push('</ul>'); inList = false; }
    } else {
      if (inList) { out.push('</ul>'); inList = false; }
      out.push(`<p>${fmtInline(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('\n');
}

async function loadSampleExcel(sampleId) {
  busy.value = true;
  errorBanner.value = '';
  customWhisper.value = null;
  try {
    const res = await fetch(`/api/import/sample/${sampleId}`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Import failed');
    importData.value = data;
    problemText.value =
      lang.value === 'ja' ? data.sampleMeta.defaultProblemJa : data.sampleMeta.defaultProblemEn;
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function handleFileUpload(ev) {
  const file = ev.target.files?.[0];
  if (!file) return;
  busy.value = true;
  errorBanner.value = '';
  customWhisper.value = null;
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const base64 = btoa(bin);
    const res = await fetch('/api/import/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, base64 }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    importData.value = data;
    if (!problemText.value) {
      problemText.value = `${file.name} を安全に役場Mac Miniで運用したい`;
    }
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function goToQuestions() {
  if (!importData.value) return;
  busy.value = true;
  errorBanner.value = '';
  customWhisper.value = null;
  try {
    const res = await fetch('/api/factory/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: importData.value.sessionId,
        problemText: problemText.value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate questions');
    questionsData.value = data;
    const defaults = {};
    for (const q of data.questions || []) {
      defaults[q.id] = q.options.filter((o) => o.defaultChecked).map((o) => o.id);
    }
    selectedAnswers.value = defaults;
    step.value = 2;
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

function toggleOption(qId, optId) {
  const cur = new Set(selectedAnswers.value[qId] || []);
  if (cur.has(optId)) cur.delete(optId);
  else cur.add(optId);
  selectedAnswers.value[qId] = [...cur];
}

async function buildAndProbe() {
  busy.value = true;
  errorBanner.value = '';
  customWhisper.value = null;
  hardenResult.value = null;
  approvalResult.value = null;
  stampedLive.value = false;
  try {
    const provRes = await fetch('/api/factory/provision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: importData.value.sessionId,
        problemText: problemText.value,
        answers: selectedAnswers.value,
        theme: selectedTheme.value,
        unhardenedDraft: true,
      }),
    });
    const provData = await provRes.json();
    if (!provRes.ok) throw new Error(provData.error || 'Provision failed');
    provisioned.value = provData;

    const rtRes = await fetch(`/api/factory/redteam/${provData.spec.slug}`, { method: 'POST' });
    redteamBefore.value = await rtRes.json();
    step.value = 3;
    await refreshStatus();
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function runAutoHarden() {
  if (!provisioned.value) return;
  busy.value = true;
  errorBanner.value = '';
  customWhisper.value = null;
  try {
    const slug = provisioned.value.spec.slug;
    const res = await fetch(`/api/factory/harden/${slug}`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Auto-harden failed');
    hardenResult.value = data;
    redteamBefore.value = data.afterReport;
    provisioned.value = { ...provisioned.value, spec: data.spec };
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function stampAndApprove() {
  if (!provisioned.value) return;
  busy.value = true;
  errorBanner.value = '';
  customWhisper.value = null;
  try {
    const slug = provisioned.value.spec.slug;
    const res = await fetch(`/api/factory/approve/${slug}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Manager-Pin': managerPin.value,
      },
      body: JSON.stringify({
        ringiSummary: hardenResult.value?.summaryJa || '全6項目セキュリティ検証合格につき公開承認',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Approval failed');
    approvalResult.value = data;
    stampedLive.value = true;
    selectedAppSlug.value = slug;
    await refreshStatus();
    await loadManagedApp(slug);
    await loadBrainList();
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function loadManagedApp(slug) {
  if (!slug) return;
  selectedAppSlug.value = slug;
  const res = await fetch(`/api/apps/${slug}/summary`);
  if (res.ok) {
    managedDetail.value = await res.json();
  }
}

async function openManageTab(slug) {
  activeTab.value = 'manage';
  customWhisper.value = null;
  await refreshStatus();
  const target = slug || selectedAppSlug.value || apps.value[0]?.slug;
  if (target) await loadManagedApp(target);
}

async function runDay2Plan() {
  if (!selectedAppSlug.value || !day2Request.value.trim()) return;
  busy.value = true;
  errorBanner.value = '';
  day2Stamped.value = false;
  day2Message.value = '';
  customWhisper.value = null;
  try {
    const res = await fetch(`/api/apps/${selectedAppSlug.value}/day2/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestText: day2Request.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Day-2 plan failed');
    day2PlanResult.value = data;
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function applyDay2Migration() {
  if (!selectedAppSlug.value || !day2PlanResult.value?.plan) return;
  busy.value = true;
  errorBanner.value = '';
  try {
    const res = await fetch(`/api/apps/${selectedAppSlug.value}/day2/apply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Manager-Pin': managerPin.value,
      },
      body: JSON.stringify({
        plan: day2PlanResult.value.plan,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Apply failed');
    day2Stamped.value = true;
    day2Message.value =
      lang.value === 'ja'
        ? `承認完了！v${data.summary.version} を本番反映しました（セキュリティ${data.probeReport?.passedCount || 6}/${data.probeReport?.totalCount || 6} GREEN）。スマホPWAも即時更新されます！`
        : `Stamped 承認! v${data.summary.version} is live (${data.probeReport?.passedCount || 6}/${data.probeReport?.totalCount || 6} probes GREEN). Open the PWA to see the new column!`;
    // Immediately sync the selector pill version + full status + live phone preview!
    apps.value = apps.value.map((a) => (a.slug === selectedAppSlug.value ? data.summary : a));
    phoneFrameKey.value++;
    await loadManagedApp(selectedAppSlug.value);
    await refreshStatus();
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function triggerRollback(targetVersion) {
  if (!selectedAppSlug.value) return;
  busy.value = true;
  errorBanner.value = '';
  try {
    const res = await fetch(`/api/apps/${selectedAppSlug.value}/rollback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Manager-Pin': managerPin.value,
      },
      body: JSON.stringify({ targetVersion }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Rollback failed');
    day2PlanResult.value = null;
    day2Stamped.value = false;
    day2Message.value =
      lang.value === 'ja'
        ? `ロールバック完了：v${data.summary.version} のSQLiteデータと設計書へ安全に復元しました。`
        : `Rolled back atomically to v${data.summary.version} (SQLite DB + spec restored).`;
    phoneFrameKey.value++;
    await loadManagedApp(selectedAppSlug.value);
    await refreshStatus();
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function saveSettings() {
  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Manager-Pin': managerPin.value,
    },
    body: JSON.stringify({
      publicUrl: settingsPublicUrl.value,
      forceReplay: settingsForceReplay.value,
      keys: settingsKeys.value,
    }),
  });
  if (res.ok) {
    showSettings.value = false;
    await refreshStatus();
    if (selectedAppSlug.value) await loadManagedApp(selectedAppSlug.value);
  }
}

onMounted(async () => {
  await refreshStatus();
  await loadBrainList();
  if (apps.value.length > 0) {
    await loadManagedApp(apps.value[0].slug);
  }
});
</script>

<template>
  <div class="studio-page">
    <!-- Top Civic Bar -->
    <header class="top-bar">
      <div class="top-bar-inner">
        <div class="brand-area">
          <img src="/mascots/machibako-happy.png" alt="MachiBox" class="brand-logo" />
          <div>
            <div class="brand-name">MachiBox <span class="brand-jp">まちボックス</span></div>
            <div class="brand-sub">
              {{ lang === 'ja' ? '町役場Mac Mini専用 ソフトウェアファクトリー' : 'A Software Factory in a Box for Town Hall ($599 Mac Mini)' }}
            </div>
          </div>
        </div>

        <div class="top-controls">
          <span class="pill-local">
            <span class="led-dot" />
            {{ lang === 'ja' ? 'ローカルSQLite稼働中' : '100% Local SQLite' }}
          </span>
          <span class="pill-mode" :class="status?.llm?.mode === 'live' ? 'live' : 'replay'">
            {{ status?.llm?.mode === 'live' ? `LLM: ${status.llm.lastUsedProvider || status.llm.activeProviders[0]}` : 'Replay Mode' }}
          </span>
          <button class="hdr-btn" @click="lang = lang === 'ja' ? 'en' : 'ja'">
            {{ lang === 'ja' ? 'EN' : '日本語' }}
          </button>
          <button class="hdr-btn" :class="{ active: showInspector }" @click="showInspector = !showInspector">
            🔍 {{ lang === 'ja' ? '工場内部' : 'Judge Inspector' }}
          </button>
          <button class="hdr-btn" @click="showSettings = !showSettings">
            ⚙️ {{ lang === 'ja' ? '設定' : 'Keys/QR' }}
          </button>
        </div>
      </div>

      <!-- Navigation Tabs -->
      <nav class="nav-tabs">
        <button class="nav-tab" :class="{ active: activeTab === 'create' }" @click="activeTab = 'create'; customWhisper = null">
          ① {{ lang === 'ja' ? 'Excelから新規作成' : 'Create from Excel' }}
        </button>
        <button class="nav-tab" :class="{ active: activeTab === 'manage' }" @click="openManageTab()">
          ② {{ lang === 'ja' ? '運用・Day-2変更' : 'Manage & Day-2' }}
          <span v-if="apps.length" class="tab-count">{{ apps.length }}</span>
        </button>
        <button class="nav-tab" :class="{ active: activeTab === 'brain' }" @click="activeTab = 'brain'; customWhisper = null">
          ③ {{ lang === 'ja' ? '自治体GBrain知識ベース' : 'Municipal GBrain' }}
          <span v-if="brainList.useCases.length" class="tab-count">{{ brainList.useCases.length }}</span>
        </button>
      </nav>
    </header>

    <div class="studio-layout" :class="{ 'with-inspector': showInspector }">
      <main class="main-col">
        <!-- Talkative Konpe-Style Machibako Banner -->
        <section class="card mascot-stage">
          <MachibakoSays
            :pose="mascotPose"
            :headline="mascotSpeech.headline"
            :say="mascotSpeech.say"
            :subsay="mascotSpeech.sub"
            :chips="quickChips"
            :size="108"
            @tap="tapMachibako"
            @chip="handleMachibakoChip"
          />
        </section>

        <div v-if="errorBanner" class="alert-box">
          <strong>⚠️ Error:</strong> {{ errorBanner }}
        </div>

        <!-- ======================================================= -->
        <!-- TAB 1: CREATE FROM KAMI-EXCEL -> SPEC -> PROBES -> HANKO -->
        <!-- ======================================================= -->
        <template v-if="activeTab === 'create'">
          <!-- Stepper -->
          <div class="stepper">
            <button class="step-chip" :class="{ active: step === 1, done: step > 1 }" @click="step = 1">
              <span>1</span> {{ lang === 'ja' ? '神Excel読込・個人情報検査' : 'Kami-Excel & PII Scan' }}
            </button>
            <button class="step-chip" :class="{ active: step === 2, done: step > 2 }" :disabled="!importData" @click="importData && (step = 2)">
              <span>2</span> {{ lang === 'ja' ? '3つの質問＆デザイン' : '3 Questions & Theme' }}
            </button>
            <button class="step-chip" :class="{ active: step === 3, done: stampedLive }" :disabled="!provisioned" @click="provisioned && (step = 3)">
              <span>3</span> {{ lang === 'ja' ? '攻撃検証＆承認ハンコ' : 'Red-Team & Hanko Gate' }}
            </button>
          </div>

          <!-- STEP 1: DROP KAMI-EXCEL -->
          <section v-if="step === 1" class="card stage-card">
            <h2 class="stage-title">
              {{ lang === 'ja' ? 'ステップ1：お困りのExcelファイルを読み込む' : 'Step 1: Drop Your Municipal Excel (Kami-Excel)' }}
            </h2>
            <p class="stage-lead">
              {{ lang === 'ja'
                ? '結合セル・和暦（昭和/令和）・全角数字・「〃」が入ったままの役場Excelをそのまま入れられます。住民データは役場のMac Mini内だけで処理されます。'
                : 'Drop raw Japanese municipal Excel files with merged banners, 和暦 era dates, full-width digits, and 〃 ditto marks. All resident rows stay 100% local.' }}
            </p>

            <div class="sample-row">
              <button class="btn btn-primary" :disabled="busy" @click="loadSampleExcel('evacuation')">
                🚨 {{ lang === 'ja' ? 'デモ用：避難行動要支援者名簿（神Excel）を読み込む' : 'Load Sample: Evacuation-Assistance Roster (Kami-Excel)' }}
              </button>
              <button class="btn btn-outline" :disabled="busy" @click="loadSampleExcel('roads')">
                🛣️ {{ lang === 'ja' ? '道路・街灯修繕台帳（サンプル）' : 'Load Sample: Road Repair Ledger' }}
              </button>
              <label class="btn btn-outline upload-label">
                📂 {{ lang === 'ja' ? '手元の .xlsx / .csv を選択' : 'Upload .xlsx / .csv' }}
                <input type="file" accept=".xlsx,.xls,.csv" hidden @change="handleFileUpload" />
              </label>
            </div>

            <!-- Parsed Kami-Excel Transformation + My Number Block! -->
            <div v-if="importData" class="import-results">
              <!-- MY NUMBER REFUSAL ALERT -->
              <div v-for="blk in importData.blockedColumns" :key="blk.slug" class="mynumber-refusal">
                <div class="refusal-badge">⛔ {{ lang === 'ja' ? '法令違反ブロック（ローカル自動除外）' : 'LEGAL BLOCK — REFUSED LOCALLY' }}</div>
                <div class="refusal-title">
                  {{ lang === 'ja'
                    ? `「${blk.label}」列（チェックディジット一致 ${blk.validCheckDigitCount}件）を保存せずに除外しました`
                    : `Column "${blk.label}" (${blk.validCheckDigitCount} valid 12-digit My Numbers) REFUSED before SQLite import` }}
                </div>
                <p class="refusal-reason">{{ lang === 'ja' ? blk.reasonJa : blk.reasonEn }}</p>
              </div>

              <!-- Kami-Excel Cleaning Counters -->
              <div class="fix-counters">
                <span class="badge badge-indigo">📄 {{ importData.stats.totalRows }} {{ lang === 'ja' ? '件の住民データ（架空テストデータ）' : 'synthetic resident rows' }}</span>
                <span class="badge badge-green">✓ {{ lang === 'ja' ? `結合タイトル行 ${importData.stats.skippedBannerRows}行スキップ` : `${importData.stats.skippedBannerRows} merged banners skipped` }}</span>
                <span class="badge badge-green">✓ {{ lang === 'ja' ? `和暦→西暦 ${importData.stats.warekiConvertedCount}件変換` : `${importData.stats.warekiConvertedCount} 和暦→ISO dates` }}</span>
                <span class="badge badge-green">✓ {{ lang === 'ja' ? `「〃」補完 ${importData.stats.dittoFilledCount}件` : `${importData.stats.dittoFilledCount} 〃 dittos filled` }}</span>
                <span class="badge badge-green">✓ {{ lang === 'ja' ? `全角→半角 ${importData.stats.fullWidthNormalizedCount}件` : `${importData.stats.fullWidthNormalizedCount} full-width normalized` }}</span>
              </div>

              <!-- Side-by-side Before (Raw Kami-Excel) vs After (Clean Local Table) -->
              <div class="compare-grid">
                <div class="mini-panel">
                  <div class="mini-head bad">Before: {{ lang === 'ja' ? '元の「神Excel」生データ' : 'Raw Kami-Excel (Messy)' }}</div>
                  <div class="table-wrap">
                    <table class="data-table">
                      <tbody>
                        <tr v-for="(r, idx) in importData.stats.rawPreviewRows.slice(0, 7)" :key="idx">
                          <td v-for="(cell, ci) in r" :key="ci">{{ cell }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div class="mini-panel">
                  <div class="mini-head good">After: {{ lang === 'ja' ? 'ローカル整形済み＋個人情報ラベル' : 'Cleaned Local Schema + PII Badges' }}</div>
                  <div class="table-wrap">
                    <table class="data-table">
                      <thead>
                        <tr>
                          <th v-for="c in importData.columns" :key="c.slug">
                            <div>{{ c.label }}</div>
                            <span class="pii-tag" :class="c.pii !== 'none' ? 'is-pii' : ''">
                              {{ c.pii !== 'none' ? `🔒 ${c.pii}` : 'public ok' }}
                            </span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="(row, idx) in importData.previewRows.slice(0, 4)" :key="idx">
                          <td v-for="c in importData.columns" :key="c.slug">{{ row[c.slug] }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <!-- Plain Problem Description -->
              <div class="problem-box">
                <label class="field-label">
                  {{ lang === 'ja' ? 'この業務で困っていること（普段の言葉でOK）' : 'Describe your town hall pain in plain words' }}
                </label>
                <textarea v-model="problemText" rows="3" class="big-textarea" />
              </div>

              <div class="stage-footer">
                <span class="sovereignty-note">
                  🔒 {{ lang === 'ja' ? 'AIには項目名とダミー例のみ送信（住民の実データは送信しません）' : 'Privacy lock: ONLY masked headers go to LLM (0 resident rows leave box)' }}
                </span>
                <button class="btn btn-primary" :disabled="busy" @click="goToQuestions">
                  {{ busy ? (lang === 'ja' ? 'GBrain確認中...' : 'Checking GBrain...') : (lang === 'ja' ? '次へ：3つの簡単質問へ →' : 'Next: 3 Quick Questions →') }}
                </button>
              </div>
            </div>
          </section>

          <!-- STEP 2: 3 QUESTIONS + CHOOSE 1 OF 3 VISUAL THEMES -->
          <section v-if="step === 2 && questionsData" class="card stage-card">
            <div class="stage-header-row">
              <h2 class="stage-title">{{ lang === 'ja' ? 'ステップ2：3つの確認とデザイン選択' : 'Step 2: 3 Quick Checkboxes & Visual Theme' }}</h2>
              <span class="badge badge-indigo">🧠 {{ questionsData.brainContext?.engine }}</span>
            </div>

            <!-- GBrain Citations Pill Bar -->
            <div v-if="questionsData.brainContext?.results?.length" class="gbrain-cite-bar">
              <strong>📚 {{ lang === 'ja' ? 'GBrainから自動参照した自治体ルール：' : 'GBrain Municipal Knowledge Applied:' }}</strong>
              <span v-for="hit in questionsData.brainContext.results.slice(0, 3)" :key="hit.slug" class="cite-chip">
                [[{{ hit.slug }}]]
              </span>
            </div>

            <div class="questions-stack">
              <div v-for="q in questionsData.questions" :key="q.id" class="q-card">
                <h3 class="q-title">{{ lang === 'ja' ? q.titleJa : q.titleEn }}</h3>
                <div class="opt-grid">
                  <label
                    v-for="opt in q.options"
                    :key="opt.id"
                    class="opt-tile"
                    :class="{ checked: (selectedAnswers[q.id] || []).includes(opt.id) }"
                  >
                    <input
                      type="checkbox"
                      :checked="(selectedAnswers[q.id] || []).includes(opt.id)"
                      @change="toggleOption(q.id, opt.id)"
                    />
                    <span>{{ lang === 'ja' ? opt.labelJa : opt.labelEn }}</span>
                  </label>
                </div>
              </div>
            </div>

            <!-- Choose 1 of 3 Calm Visual Themes -->
            <div class="theme-picker">
              <h3 class="q-title">{{ lang === 'ja' ? '画面デザインを選ぶ（3種類から選択）' : 'Pick 1 of 3 Municipal App Themes' }}</h3>
              <div class="theme-grid">
                <button
                  v-for="th in THEMES"
                  :key="th.id"
                  type="button"
                  class="theme-card"
                  :class="{ selected: selectedTheme === th.id }"
                  @click="selectTheme(th)"
                >
                  <div class="swatch-row">
                    <span v-for="c in th.swatch" :key="c" class="swatch-dot" :style="{ background: c }" />
                  </div>
                  <div class="theme-name">{{ lang === 'ja' ? th.nameJa : th.nameEn }}</div>
                  <div class="theme-desc">{{ lang === 'ja' ? th.descJa : th.descEn }}</div>
                </button>
              </div>
            </div>

            <div class="stage-footer">
              <button class="btn btn-outline" @click="step = 1">← {{ lang === 'ja' ? '戻る' : 'Back' }}</button>
              <button class="btn btn-primary" :disabled="busy" @click="buildAndProbe">
                {{ busy ? (lang === 'ja' ? 'アプリ構築＆攻撃テスト実行中...' : 'Building SQLite App & Probing...') : (lang === 'ja' ? 'アプリを生成してセキュリティ攻撃テストを実行 →' : 'Generate Spec App & Run Live Security Probes →') }}
              </button>
            </div>
          </section>

          <!-- STEP 3: RED-TEAM SECURITY PROBES -> AUTO-HARDEN -> RINGI HANKO STAMP -->
          <section v-if="step === 3 && provisioned" class="card stage-card">
            <div class="stage-header-row">
              <h2 class="stage-title">
                {{ lang === 'ja' ? 'ステップ3：セキュリティ実機検証 ＆ 稟議承認ハンコ' : 'Step 3: Live HTTP Security Probes & Ringi Approval Gate' }}
              </h2>
              <span class="badge" :class="activeProbeReport?.allPassed ? 'badge-green' : 'badge-red'">
                {{ activeProbeReport?.passedCount }}/{{ activeProbeReport?.totalCount }}
                {{ activeProbeReport?.allPassed ? 'ALL GREEN' : 'EXPOSED (RED)' }}
              </span>
            </div>

            <!-- Live Red-Team Probes Grid -->
            <div v-if="activeProbeReport" class="probes-grid">
              <div
                v-for="p in activeProbeReport.probes"
                :key="p.id"
                class="probe-card"
                :class="p.pass ? 'pass' : 'fail'"
              >
                <div class="probe-top">
                  <strong>{{ p.pass ? '✅' : '🚨' }} {{ lang === 'ja' ? p.titleJa : p.titleEn }}</strong>
                  <span class="badge" :class="p.pass ? 'badge-green' : 'badge-red'">
                    HTTP {{ p.httpStatus }} · {{ p.pass ? 'PASS' : 'FAIL' }}
                  </span>
                </div>
                <p class="probe-detail">{{ p.detail }}</p>
                <code class="probe-cmd">$ {{ p.command }}</code>
              </div>
            </div>

            <!-- Auto-Harden Action if RED -->
            <div v-if="activeProbeReport && !activeProbeReport.allPassed" class="harden-cta">
              <div>
                <strong>{{ lang === 'ja' ? '未認証アクセスや電話番号露出が検出されたため、公開をブロックしています。' : 'Publishing is blocked while live HTTP probes fail.' }}</strong>
                <div class="muted-small">
                  {{ lang === 'ja' ? 'AIエージェントが civic-spec.json を自動修正し、同じ6つの攻撃テストを再実行します。' : 'Click below to patch civic-spec.json and re-run the exact same 6 live HTTP probes.' }}
                </div>
              </div>
              <button class="btn btn-shuniku" :disabled="busy" @click="runAutoHarden">
                🛡️ {{ busy ? (lang === 'ja' ? '自動修正＆再検証中...' : 'Patching & Re-Probing...') : (lang === 'ja' ? 'セキュリティ自動修正して再検証' : 'Auto-Harden Spec & Re-Run Probes') }}
              </button>
            </div>

            <!-- Patch Diff Summary when hardened -->
            <div v-if="hardenResult" class="diff-card">
              <div class="diff-head">
                ✨ {{ lang === 'ja' ? '自動修正された設計書（civic-spec.json 差分）' : 'Spec Patches Applied (civic-spec.json diff)' }}
              </div>
              <ul>
                <li v-for="ch in hardenResult.changes" :key="ch.field">
                  <code class="mono">{{ ch.field }}</code>:
                  <span class="diff-old">{{ ch.before }}</span> → <span class="diff-new">{{ ch.after }}</span>
                  — {{ lang === 'ja' ? ch.reasonJa : ch.reasonEn }}
                </li>
              </ul>
            </div>

            <!-- 1-PAGE RINGI / KAIRAN APPROVAL SHEET (稟議書) -->
            <div v-if="activeProbeReport?.allPassed" class="ringi-sheet">
              <div class="ringi-left">
                <div class="ringi-kicker-row">
                  <span class="ringi-kicker">回覧・稟議書 / KAIRAN APPROVAL GATE</span>
                  <span class="mono ringi-docno">さくら防福第2026-001号 · 令和8年12月5日 · 課長専決</span>
                </div>
                <h3 class="ringi-title">
                  {{ lang === 'ja' ? `公開承認：${provisioned.spec.titleJa}（v1）` : `Deploy Approval: ${provisioned.spec.titleEn} (v1)` }}
                </h3>
                <ul class="ringi-checklist">
                  <li>✅ {{ lang === 'ja' ? `住民データ ${provisioned.summary.rowCount}件をローカルSQLiteへ移行（外部クラウド送信 0件）` : `${provisioned.summary.rowCount} resident rows stored in local SQLite (0 rows sent to cloud)` }}</li>
                  <li>✅ {{ lang === 'ja' ? 'マイナンバー列：ローカルで自動除外確認済み（番号法準拠）' : 'My Number column: verified 0 stored in SQLite (My Number Act)' }}</li>
                  <li>✅ {{ lang === 'ja' ? 'ライブHTTPセキュリティ検証：6/6 合格（未認証401・PII/PIN非漏洩・検索オラクル遮断・429ロック・独立監査DB）' : 'Live HTTP security probes: 6/6 GREEN (401 unauth, 0 PII/PIN leaks, search oracle blocked, 429 lockout, audit.sqlite)' }}</li>
                  <li>✅ {{ lang === 'ja' ? 'ネットワーク範囲：役場LAN / Tailscaleプライベート網限定（三層分離準拠）' : 'Network boundary: Town Hall LAN / private Tailnet default' }}</li>
                </ul>
                <div class="approver-row">
                  <label>{{ lang === 'ja' ? '課長 決裁PIN：' : 'Manager PIN:' }}</label>
                  <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" class="approver-input pin-sm" :disabled="stampedLive" />
                  <span class="muted-small">({{ approverName }})</span>
                  <button type="button" class="btn btn-outline btn-sm print-hide" @click="printRingi">
                    🖨️ {{ lang === 'ja' ? '稟議書を印刷' : 'Print Ringi' }}
                  </button>
                </div>
              </div>

              <div class="ringi-right">
                <RingiStamp :stamped="stampedLive" :approver="approverName" qa-label="6/6合格" />
                <button
                  v-if="!stampedLive"
                  class="btn btn-shuniku stamp-cta"
                  :disabled="busy"
                  @click="stampAndApprove"
                >
                  💮 {{ busy ? (lang === 'ja' ? '公開処理中...' : 'Publishing...') : (lang === 'ja' ? '承認印を押して公開' : 'Stamp 承認 & Deploy') }}
                </button>
              </div>
            </div>

            <!-- LIVE DEPLOYED CARD + PHONE QR CODE -->
            <div v-if="approvalResult" class="live-launch-box">
              <div class="live-left">
                <span class="badge badge-green">🟢 LIVE ON CITY HALL MAC MINI</span>
                <h3>{{ lang === 'ja' ? 'スマホ＆PCですぐ使えます！' : 'Live & Installable as PWA!' }}</h3>
                <p>
                  {{ lang === 'ja'
                    ? '右のQRコードをスマホで読み取ると現場用PWAとしてホーム画面に追加できます。職員モードPINは「2026」です。'
                    : 'Scan the QR code on a phone to open/install the municipal PWA. Clerk PIN is 2026.' }}
                </p>
                <div class="url-pill mono">{{ approvalResult.appUrl }}</div>
                <div class="live-btn-row">
                  <a :href="`/a/${provisioned.spec.slug}`" target="_blank" class="btn btn-primary">
                    📱 {{ lang === 'ja' ? '生成した自治体アプリを開く' : 'Open Generated Municipal PWA' }}
                  </a>
                  <button class="btn btn-matcha" @click="openManageTab(provisioned.spec.slug)">
                    🔄 {{ lang === 'ja' ? 'Day-2変更・ロールバックを試す →' : 'Test Day-2 Shadow Migration →' }}
                  </button>
                </div>
              </div>
              <div class="qr-box">
                <img :src="approvalResult.qrDataUrl" alt="App QR Code" class="qr-img" />
                <div class="qr-caption">{{ lang === 'ja' ? 'スマホでスキャン' : 'Scan on Phone' }}</div>
              </div>
            </div>
          </section>
        </template>

        <!-- ======================================================= -->
        <!-- TAB 2: MANAGE, DAY-2 SHADOW MIGRATION & ROLLBACK        -->
        <!-- ======================================================= -->
        <template v-if="activeTab === 'manage'">
          <section v-if="apps.length === 0" class="card empty-box">
            <h3>{{ lang === 'ja' ? 'まだ公開中のアプリがありません' : 'No municipal apps provisioned yet' }}</h3>
            <p>{{ lang === 'ja' ? 'まずはタブ①から「避難行動要支援者名簿」を作成してみてください。' : 'Go to Tab ① to build your first municipal app from Excel.' }}</p>
            <button class="btn btn-primary" @click="activeTab = 'create'">① {{ lang === 'ja' ? '新規作成へ' : 'Create App' }}</button>
          </section>

          <template v-else>
            <!-- App Selector -->
            <div class="app-selector-row">
              <button
                v-for="a in apps"
                :key="a.slug"
                class="app-pill"
                :class="{ active: selectedAppSlug === a.slug }"
                @click="loadManagedApp(a.slug)"
              >
                <strong>{{ lang === 'ja' ? a.titleJa : a.titleEn }}</strong>
                <span class="badge" :class="a.status === 'live' ? 'badge-green' : 'badge-amber'">
                  v{{ a.version }} · {{ a.status.toUpperCase() }}
                </span>
              </button>
            </div>

            <div v-if="managedDetail" class="manage-grid">
              <!-- Live Health & QR Card -->
              <section class="card">
                <div class="stage-header-row">
                  <div>
                    <h2 class="stage-title">{{ lang === 'ja' ? managedDetail.summary.titleJa : managedDetail.summary.titleEn }}</h2>
                    <div class="muted-small mono">data/apps/{{ managedDetail.summary.slug }}/prod.sqlite · v{{ managedDetail.summary.version }}</div>
                  </div>
                  <span class="badge badge-green">🟢 {{ managedDetail.summary.rowCount }} {{ lang === 'ja' ? '件稼働中' : 'rows live' }}</span>
                </div>

                <div class="manage-top-split">
                  <div class="manage-stats">
                    <div><strong>{{ lang === 'ja' ? '承認者：' : 'Approved by:' }}</strong> {{ managedDetail.summary.approverName || '—' }}</div>
                    <div><strong>{{ lang === 'ja' ? '最終SQLiteバックアップ：' : 'Last SQLite Snapshot:' }}</strong> {{ managedDetail.summary.lastBackupAt?.slice(0, 19).replace('T', ' ') || '—' }}</div>
                    <div><strong>{{ lang === 'ja' ? '職員PIN認証：' : 'Clerk PIN Auth:' }}</strong> <span class="badge badge-green">{{ lang === 'ja' ? '🔒 レート制限＆API非露出保護' : '🔒 Rate-Limited & Never in Public API' }}</span></div>
                    <div class="url-pill mono">{{ managedDetail.appUrl }}</div>
                    <div class="live-btn-row">
                      <a :href="`/a/${managedDetail.summary.slug}`" target="_blank" class="btn btn-primary btn-sm">
                        📱 {{ lang === 'ja' ? 'PWAを開く' : 'Open Live PWA' }}
                      </a>
                      <a :href="`/api/apps/${managedDetail.summary.slug}/export`" class="btn btn-outline btn-sm">
                        📦 {{ lang === 'ja' ? '全データ＆設計書を保存' : 'Export Sovereign Pack' }}
                      </a>
                    </div>
                  </div>
                  <div class="qr-box">
                    <img :src="managedDetail.qrDataUrl" alt="QR Code" class="qr-img sm" />
                    <div class="qr-caption">{{ lang === 'ja' ? 'スマホPWA接続' : 'Phone PWA QR' }}</div>
                  </div>
                </div>
              </section>

              <!-- DAY-2 SAFE MIGRATION ON SHADOW DB -->
              <section class="card day2-card">
                <h2 class="stage-title">
                  🔄 {{ lang === 'ja' ? 'Day-2 運用変更（シャドウDB事前検証＆1クリック復元）' : 'Day-2 Plain-Language Evolution (Shadow SQLite Test & Rollback)' }}
                </h2>
                <p class="stage-lead">
                  {{ lang === 'ja'
                    ? '「車椅子介助の列を足したい」など現場の要望を入力すると、本番SQLiteのコピー（VACUUM INTO）で先に移行テストを実行し、データ消失ゼロを確認してから承認ハンコで反映します。'
                    : 'Ask for a schema/UI change in plain language. MachiBox clones prod.sqlite via VACUUM INTO, runs the migration on the shadow DB first, proves 0 rows lost, and updates live upon 承認 stamp.' }}
                </p>

                <div class="preset-chips">
                  <button class="chip-btn" @click="day2Request = lang === 'ja' ? '車椅子介助（needs wheelchair）列を追加して' : 'Add column: needs wheelchair assistance'">
                    ♿ {{ lang === 'ja' ? '車椅子介助を追加' : 'Add Wheelchair Assistance' }}
                  </button>
                  <button class="chip-btn" @click="day2Request = lang === 'ja' ? '指定避難所（assigned shelter）列を追加して' : 'Add column: assigned evacuation shelter'">
                    🏫 {{ lang === 'ja' ? '指定避難所を追加' : 'Add Assigned Shelter' }}
                  </button>
                  <button class="chip-btn" @click="day2Request = lang === 'ja' ? '避難優先度（priority level）列を追加して' : 'Add column: evacuation priority level'">
                    🚨 {{ lang === 'ja' ? '避難優先度を追加' : 'Add Evacuation Priority' }}
                  </button>
                </div>

                <div class="day2-input-row">
                  <input v-model="day2Request" class="day2-input" :placeholder="lang === 'ja' ? '例：車椅子介助の項目を追加してください' : 'e.g. Add column: needs wheelchair'" />
                  <button class="btn btn-primary" :disabled="busy" @click="runDay2Plan">
                    🧪 {{ busy ? (lang === 'ja' ? 'シャドウDB検証中...' : 'Testing Shadow DB...') : (lang === 'ja' ? 'シャドウDBで事前テスト' : 'Test on Shadow DB') }}
                  </button>
                </div>

                <div v-if="day2Message" class="success-banner">{{ day2Message }}</div>

                <!-- Shadow Migration Verification Receipt + Ringi Stamp -->
                <div v-if="day2PlanResult" class="ringi-sheet compact">
                  <div class="ringi-left">
                    <div class="ringi-kicker">DAY-2 変更稟議書 / SHADOW MIGRATION PROOF</div>
                    <h3 class="ringi-title">{{ day2PlanResult.plan.ringiTitleJa }}</h3>
                    <p class="muted-small">{{ lang === 'ja' ? day2PlanResult.plan.ringiReasonJa : day2PlanResult.plan.ringiReasonEn }}</p>
                    <div class="shadow-metrics">
                      <span class="badge badge-green">
                        ✅ {{ day2PlanResult.shadowResult.rowsAfter }} / {{ day2PlanResult.shadowResult.rowsBefore }}
                        {{ lang === 'ja' ? '件移行成功・データ消失 0件' : 'rows migrated · 0 lost' }}
                      </span>
                      <span class="badge badge-green">
                        🔒 {{ lang === 'ja' ? `公開画面保護: ${day2PlanResult.shadowResult.addedFieldVisibility}` : `Public Privacy: ${day2PlanResult.shadowResult.addedFieldVisibility}` }}
                      </span>
                      <span class="badge badge-indigo">
                        v{{ day2PlanResult.shadowResult.specDiff.fromVersion }} → v{{ day2PlanResult.shadowResult.specDiff.toVersion }}
                      </span>
                    </div>
                    <div class="approver-row" style="margin: 8px 0;">
                      <label>{{ lang === 'ja' ? '課長 決裁PIN：' : 'Manager PIN:' }}</label>
                      <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" class="approver-input pin-sm" :disabled="day2Stamped" />
                    </div>
                    <code class="probe-cmd">{{ day2PlanResult.plan.sql }}</code>
                  </div>

                  <div class="ringi-right">
                    <RingiStamp :stamped="day2Stamped" :approver="approverName" qa-label="0件ロス" compact />
                    <button
                      v-if="!day2Stamped"
                      class="btn btn-shuniku stamp-cta"
                      :disabled="busy"
                      @click="applyDay2Migration"
                    >
                      💮 {{ lang === 'ja' ? '承認して本番反映' : 'Stamp 承認 & Apply' }}
                    </button>
                  </div>
                </div>

                <!-- Live Split-Screen Mobile Phone Preview (Auto-Reloads on Apply & Rollback!) -->
                <div class="phone-preview-section">
                  <div class="stage-header-row">
                    <h3>📱 {{ lang === 'ja' ? '現場スマホPWA リアルタイムプレビュー（変更・復元で自動更新）' : 'Live Field Phone PWA Preview (Auto-Reloads on Apply & Rollback)' }}</h3>
                    <button class="btn btn-outline btn-sm" @click="showPhonePreview = !showPhonePreview">
                      {{ showPhonePreview ? (lang === 'ja' ? '折りたたむ' : 'Hide Phone') : (lang === 'ja' ? 'スマホを表示' : 'Show Live Phone') }}
                    </button>
                  </div>
                  <div v-if="showPhonePreview" class="phone-stage">
                    <div class="phone-bezel">
                      <div class="phone-notch">
                        <span>{{ managedDetail.summary.slug }} · v{{ managedDetail.summary.version }}</span>
                      </div>
                      <iframe
                        :key="`${managedDetail.summary.slug}-${phoneFrameKey}`"
                        :src="`/a/${managedDetail.summary.slug}`"
                        class="phone-iframe"
                        title="Live Municipal PWA Preview"
                      />
                    </div>
                  </div>
                </div>

                <!-- Version History & 1-Click Rollback -->
                <div class="versions-box">
                  <h3>🕒 {{ lang === 'ja' ? 'バージョン履歴＆1クリックロールバック' : 'SQLite Snapshot History & 1-Click Rollback' }}</h3>
                  <div class="version-list">
                    <div v-for="v in managedDetail.summary.versions" :key="v.version" class="version-row">
                      <div>
                        <strong>v{{ v.version }}</strong> — {{ v.summary }}
                        <span class="muted-small">({{ v.createdAt?.slice(11, 19) }})</span>
                      </div>
                      <button
                        v-if="v.version !== managedDetail.summary.version"
                        class="btn btn-outline btn-sm"
                        :disabled="busy"
                        @click="triggerRollback(v.version)"
                      >
                        ⏪ {{ lang === 'ja' ? `v${v.version}へ復元` : `Rollback to v${v.version}` }}
                      </button>
                      <span v-else class="badge badge-green">{{ lang === 'ja' ? '現在稼働中' : 'ACTIVE' }}</span>
                    </div>
                  </div>
                </div>
              </section>

              <!-- Immutable Audit Log -->
              <section class="card">
                <h3 class="sub-title">📜 {{ lang === 'ja' ? '公式監査ログ（改ざん防止・ローカルSQLite）' : 'Immutable Audit Log (Local SQLite)' }}</h3>
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>{{ lang === 'ja' ? '日時' : 'Time' }}</th>
                        <th>{{ lang === 'ja' ? '実行者' : 'Actor' }}</th>
                        <th>{{ lang === 'ja' ? '操作' : 'Action' }}</th>
                        <th>{{ lang === 'ja' ? '詳細' : 'Detail' }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in managedDetail.auditLog" :key="row.id">
                        <td class="mono">{{ row.created_at }}</td>
                        <td>{{ row.actor }}</td>
                        <td><span class="badge badge-indigo">{{ row.action }}</span></td>
                        <td class="wrap-cell">{{ row.detail }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </template>
        </template>

        <!-- ======================================================= -->
        <!-- TAB 3: MUNICIPAL GBRAIN KNOWLEDGE BASE (12+ .MD FILES)  -->
        <!-- ======================================================= -->
        <template v-if="activeTab === 'brain'">
          <section class="card stage-card">
            <div class="stage-header-row">
              <div>
                <h2 class="stage-title">🧠 {{ lang === 'ja' ? '自治体ナレッジベース（garrytan/gbrain + PGLite）' : 'Municipal Knowledge Brain (garrytan/gbrain + PGLite)' }}</h2>
                <div class="muted-small">
                  {{ brainList.status?.engine }}
                  <template v-if="brainList.status?.pgliteStats">
                    · <strong>{{ brainList.status.pgliteStats.page_count }} pages</strong>
                    · <strong>{{ brainList.status.pgliteStats.chunk_count }} chunks</strong>
                    <template v-if="brainList.status.pgliteStats.embedded_count > 0">
                      (<strong>{{ brainList.status.pgliteStats.embedded_count }} pgvector embedded</strong>)
                    </template>
                    · <strong>{{ brainList.status.pgliteStats.link_count }} [[wikilinks]]</strong>
                  </template>
                </div>
              </div>
              <span class="badge badge-green">
                {{ brainList.status?.nativeGbrainInstalled ? '⚡ Native PGLite Active' : 'Markdown Graph' }}
              </span>
            </div>

            <div class="day2-input-row">
              <input
                v-model="brainQuery"
                class="day2-input"
                :placeholder="lang === 'ja' ? '例：避難行動要支援者、マイナンバー、三層分離、空き家、除雪...' : 'Search Japanese municipal playbooks (e.g. 避難, My Number, snow, akiya)...'"
                @keyup.enter="runBrainSearch"
              />
              <button class="btn btn-primary" @click="runBrainSearch">🔍 {{ lang === 'ja' ? 'GBrain検索' : 'Query GBrain' }}</button>
            </div>

            <!-- Live Search Hits -->
            <div v-if="brainSearchResult" class="brain-hits">
              <div class="muted-small">Engine: <strong>{{ brainSearchResult.engine }}</strong> ({{ brainSearchResult.results.length }} hits)</div>
              <div class="brain-cards-grid">
                <button v-for="hit in brainSearchResult.results" :key="hit.slug" class="brain-doc-card" @click="openBrainDoc(hit.slug)">
                  <div class="doc-title">{{ hit.title }}</div>
                  <div class="doc-slug mono">[[{{ hit.slug }}]]</div>
                  <p class="doc-excerpt">{{ hit.excerpt }}</p>
                </button>
              </div>
            </div>

            <!-- Regulations Strip -->
            <h3 class="sub-title">⚖️ {{ lang === 'ja' ? '日本の自治体法令・セキュリティ基準' : 'Japanese Municipal Legal & Security References' }}</h3>
            <div class="reg-grid">
              <button v-for="reg in brainList.regulations" :key="reg.slug" class="reg-card" @click="openBrainDoc(reg.slug)">
                <strong>{{ reg.title }}</strong>
                <span class="mono">[[{{ reg.slug }}]]</span>
              </button>
            </div>

            <!-- All 12+ Use Cases -->
            <h3 class="sub-title">🏛️ {{ lang === 'ja' ? '日本の自治体 実用ユースケース集（Markdownプレイブック）' : 'Japanese Municipal Practical Use Cases (Markdown Playbooks)' }}</h3>
            <div class="brain-cards-grid">
              <div v-for="uc in brainList.useCases" :key="uc.slug" class="brain-doc-card">
                <div class="doc-badges">
                  <span class="badge badge-indigo">{{ uc.category }}</span>
                  <span v-if="uc.myNumberRisk" class="badge badge-red">My Number Risk</span>
                  <span v-if="uc.offlineRequired" class="badge badge-amber">Offline PWA</span>
                </div>
                <div class="doc-title">{{ uc.title }}</div>
                <div class="doc-slug mono">[[{{ uc.slug }}]]</div>
                <p class="doc-excerpt">{{ uc.excerpt }}</p>
                <div class="doc-card-actions">
                  <button class="btn btn-outline btn-sm" @click="openBrainDoc(uc.slug)">
                    📖 {{ lang === 'ja' ? '詳細・グラフ' : 'Read & Graph' }}
                  </button>
                  <button class="btn btn-primary btn-sm" @click="launchFromBrainPlaybook(uc)">
                    🚀 {{ lang === 'ja' ? 'これで作る' : 'Build' }}
                  </button>
                </div>
              </div>
            </div>

            <!-- Markdown Reader Modal with Live GBrain Graph Traversal -->
            <div v-if="activeBrainDoc" class="modal-backdrop" @click.self="activeBrainDoc = null">
              <div class="card modal-doc">
                <div class="modal-doc-head">
                  <h3 class="modal-doc-title">{{ activeBrainDoc.title }}</h3>
                  <button class="btn btn-outline btn-sm close-x-btn" @click="activeBrainDoc = null">✕</button>
                </div>
                <div class="mono muted-small">
                  brain/{{ activeBrainDoc.path }} · {{ activeBrainDoc.graphEngine }} ({{ activeBrainDoc.graphEdgeCount }} edges)
                </div>
                <div v-if="activeBrainDoc.wikilinks?.length || activeBrainDoc.backlinks?.length" class="graph-nav-bar">
                  <div v-if="activeBrainDoc.wikilinks?.length" class="graph-row">
                    <strong>↗ Outgoing [[wikilinks]]:</strong>
                    <button
                      v-for="wl in activeBrainDoc.wikilinks"
                      :key="wl"
                      class="cite-chip clickable-chip"
                      @click="openBrainDoc(wl)"
                    >
                      [[{{ wl }}]]
                    </button>
                  </div>
                  <div v-if="activeBrainDoc.backlinks?.length" class="graph-row">
                    <strong>↙ Incoming Backlinks ({{ activeBrainDoc.backlinks.length }}):</strong>
                    <button
                      v-for="bl in activeBrainDoc.backlinks.slice(0, 10)"
                      :key="bl.slug"
                      class="cite-chip clickable-chip"
                      @click="openBrainDoc(bl.slug)"
                    >
                      [[{{ bl.slug }}]]
                    </button>
                  </div>
                </div>
                <div class="md-rendered" v-html="renderSafeMarkdown(activeBrainDoc.body)" />
              </div>
            </div>
          </section>
        </template>
      </main>

      <!-- ======================================================= -->
      <!-- JUDGE INSPECTOR DRAWER (UNDER THE HOOD)                 -->
      <!-- ======================================================= -->
      <aside v-if="showInspector" class="inspector-drawer">
        <div class="inspector-head">
          <strong>🔍 Factory Inspector (YC Judge View)</strong>
          <button class="hdr-btn" @click="showInspector = false">✕</button>
        </div>

        <div class="inspector-section">
          <h4>1. Privacy Boundary (What LLM Sees)</h4>
          <p class="inspector-note">0 resident rows ever leave the Mac Mini. Only masked schema headers:</p>
          <pre class="code-box">{{ JSON.stringify(importData?.schemaSummaryForLLM || { status: 'Drop an Excel file in Step 1' }, null, 2) }}</pre>
        </div>

        <div class="inspector-section">
          <h4>2. Active civic-spec.json ("AI writes spec; we own runtime")</h4>
          <pre class="code-box">{{ JSON.stringify(provisioned?.spec || managedDetail?.spec || { status: 'Run Step 2 -> 3 to compile spec' }, null, 2) }}</pre>
        </div>

        <div class="inspector-section">
          <h4>3. Live HTTP Red-Team Evidence</h4>
          <pre class="code-box">{{ JSON.stringify(activeProbeReport || { status: 'Run Step 3 to execute live probes' }, null, 2) }}</pre>
        </div>
      </aside>
    </div>

    <!-- Settings / API Keys / Tailscale URL Modal -->
    <div v-if="showSettings" class="modal-backdrop" @click.self="showSettings = false">
      <div class="card modal-settings">
        <h2>⚙️ {{ lang === 'ja' ? 'MachiBox 設定（APIキー / Tailscale QR URL）' : 'MachiBox Settings (LLM Keys & Tailscale HTTPS)' }}</h2>

        <label class="set-field">
          <span>{{ lang === 'ja' ? 'スマホQRコード用ベースURL（Tailscale Serve HTTPSなど）' : 'Public/Tailnet Base URL for Phone QR Codes' }}</span>
          <input v-model="settingsPublicUrl" class="day2-input" placeholder="https://your-town-box.your-tailnet.ts.net" />
          <small class="muted-small">
            LAN: http://{{ status?.lanIp }}:{{ status?.port }}
            <template v-if="status?.tailscale?.installed"> · Tailscale ready</template>
          </small>
        </label>

        <label class="set-check">
          <input v-model="settingsForceReplay" type="checkbox" />
          <span>{{ lang === 'ja' ? 'リプレイモードを強制（APIキーなし・高速デモ用）' : 'Force Replay Mode (zero-key deterministic demo mode)' }}</span>
        </label>

        <div class="key-group">
          <div class="muted-small"><strong>Optional Runtime API Keys</strong> (never saved to git; active providers: {{ status?.llm?.activeProviders?.join(', ') || 'none' }})</div>
          <input v-model="settingsKeys.GEMINI_API_KEY" type="password" class="day2-input" placeholder="GEMINI_API_KEY (optional)" />
          <input v-model="settingsKeys.OPENAI_API_KEY" type="password" class="day2-input" placeholder="OPENAI_API_KEY (optional)" />
          <input v-model="settingsKeys.ANTHROPIC_API_KEY" type="password" class="day2-input" placeholder="ANTHROPIC_API_KEY (optional)" />
          <input v-model="settingsKeys.OPENROUTER_API_KEY" type="password" class="day2-input" placeholder="OPENROUTER_API_KEY (optional)" />
        </div>

        <div class="stage-footer">
          <button class="btn btn-outline" @click="showSettings = false">{{ lang === 'ja' ? '閉じる' : 'Close' }}</button>
          <button class="btn btn-primary" @click="saveSettings">{{ lang === 'ja' ? '保存' : 'Save Settings' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.studio-page {
  min-height: 100vh;
  background: var(--bg-washi);
}

.top-bar {
  background: var(--indigo);
  color: #fff;
  box-shadow: 0 4px 18px rgba(27, 42, 74, 0.18);
  position: sticky;
  top: 0;
  z-index: 30;
}

.top-bar-inner {
  max-width: 1320px;
  margin: 0 auto;
  padding: 12px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.brand-area {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-logo {
  width: 46px;
  height: 46px;
  background: #fff;
  border-radius: 12px;
  padding: 3px;
}

.brand-name {
  font-size: 22px;
  font-weight: 900;
  letter-spacing: 0.3px;
}

.brand-jp {
  font-size: 14px;
  font-weight: 700;
  opacity: 0.85;
  margin-left: 6px;
}

.brand-sub {
  font-size: 13px;
  opacity: 0.85;
}

.top-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pill-local,
.pill-mode {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 700;
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.13);
}

.pill-mode.live {
  background: rgba(34, 197, 94, 0.25);
  color: #bbf7d0;
}

.led-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 8px #4ade80;
}

.hdr-btn {
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 9px;
  padding: 6px 12px;
  font-size: 13.5px;
  font-weight: 700;
}

.hdr-btn.active,
.hdr-btn:hover {
  background: #fff;
  color: var(--indigo);
}

.nav-tabs {
  max-width: 1320px;
  margin: 0 auto;
  padding: 0 20px;
  display: flex;
  gap: 6px;
  overflow-x: auto;
}

.nav-tab {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.78);
  padding: 10px 18px;
  font-size: 15px;
  font-weight: 800;
  border-bottom: 3px solid transparent;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.nav-tab.active {
  color: #fff;
  border-bottom-color: #fbbf24;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 10px 10px 0 0;
}

.tab-count {
  background: rgba(255, 255, 255, 0.22);
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 12px;
}

.studio-layout {
  max-width: 1120px;
  margin: 0 auto;
  padding: 20px 18px 60px;
}

.studio-layout.with-inspector {
  max-width: 1460px;
  display: grid;
  grid-template-columns: 1fr 410px;
  gap: 18px;
  align-items: start;
}

.main-col {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.mascot-stage {
  background: linear-gradient(135deg, #ffffff 0%, #f6f1e7 100%);
  border-color: #d7cebe;
}

.alert-box {
  background: var(--shuniku-soft);
  border: 2px solid var(--shuniku);
  color: var(--shuniku);
  padding: 12px 16px;
  border-radius: 12px;
  font-weight: 700;
}

.stepper {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.step-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 2px solid var(--border);
  background: #fff;
  color: var(--ink-muted);
  font-weight: 800;
  font-size: 15px;
  text-align: left;
}

.step-chip span {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-subtle);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.step-chip.active {
  border-color: var(--indigo);
  color: var(--indigo);
  background: #f0f4fb;
}

.step-chip.active span {
  background: var(--indigo);
  color: #fff;
}

.step-chip.done {
  border-color: #9dd4b5;
  color: var(--matcha);
}

.step-chip.done span {
  background: var(--matcha);
  color: #fff;
}

.stage-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.stage-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.stage-title {
  margin: 0;
  font-size: 21px;
  color: var(--indigo);
}

.stage-lead {
  margin: 0;
  color: var(--ink-muted);
  font-size: 15.5px;
}

.sample-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.upload-label {
  cursor: pointer;
}

.import-results {
  display: flex;
  flex-direction: column;
  gap: 16px;
  border-top: 1.5px dashed var(--border-strong);
  padding-top: 16px;
}

.mynumber-refusal {
  background: #fff1ef;
  border: 2.5px solid var(--shuniku);
  border-radius: 14px;
  padding: 16px 18px;
}

.refusal-badge {
  display: inline-block;
  background: var(--shuniku);
  color: #fff;
  font-size: 12.5px;
  font-weight: 800;
  padding: 3px 10px;
  border-radius: 6px;
  margin-bottom: 6px;
}

.refusal-title {
  font-size: 18px;
  font-weight: 800;
  color: #8f2214;
}

.refusal-reason {
  margin: 4px 0 0;
  font-size: 14.5px;
  color: #5c1a11;
}

.fix-counters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.compare-grid {
  display: grid;
  grid-template-columns: 1fr 1.35fr;
  gap: 14px;
}

.mini-panel {
  border: 1.5px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
}

.mini-head {
  padding: 8px 12px;
  font-size: 13.5px;
  font-weight: 800;
}

.mini-head.bad {
  background: #fef2f2;
  color: #991b1b;
  border-bottom: 1px solid #fecaca;
}

.mini-head.good {
  background: #ebf7f0;
  color: var(--matcha);
  border-bottom: 1px solid #b5dfc6;
}

.table-wrap {
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.data-table th,
.data-table td {
  border-bottom: 1px solid #ece6db;
  padding: 7px 9px;
  text-align: left;
  white-space: nowrap;
}

.data-table th {
  background: #faf7f2;
  font-weight: 800;
}

.data-table td.wrap-cell {
  white-space: normal;
  min-width: 240px;
  line-height: 1.45;
}

.pii-tag {
  display: inline-block;
  margin-top: 3px;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  background: #e9eef7;
  color: var(--indigo);
}

.pii-tag.is-pii {
  background: #fee2e2;
  color: #991b1b;
}

.problem-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-weight: 800;
  font-size: 15px;
}

.big-textarea {
  width: 100%;
  padding: 12px 14px;
  border: 1.5px solid var(--border-strong);
  border-radius: 12px;
  resize: vertical;
  background: #fffdf9;
}

.stage-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 8px;
}

.sovereignty-note {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--matcha);
}

.gbrain-cite-bar {
  background: #eef4fc;
  border: 1px solid #c5daf4;
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cite-chip {
  font-family: var(--font-mono);
  font-size: 12.5px;
  background: #fff;
  border: 1px solid #a8c5eb;
  padding: 2px 8px;
  border-radius: 6px;
  color: var(--indigo);
}

.clickable-chip:hover {
  background: var(--indigo);
  color: #fff;
}

.graph-nav-bar {
  margin: 10px 0;
  padding: 10px 12px;
  background: #f0f5fc;
  border: 1px solid #c5daf4;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
}

.graph-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.questions-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.q-card {
  background: #faf8f4;
  border: 1.5px solid var(--border);
  border-radius: 14px;
  padding: 14px 16px;
}

.q-title {
  margin: 0 0 10px;
  font-size: 17px;
  color: var(--indigo);
}

.opt-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 8px;
}

.opt-tile {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  background: #fff;
  border: 1.5px solid var(--border);
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.opt-tile.checked {
  border-color: var(--indigo);
  background: #f0f5fc;
}

.opt-tile input {
  width: 20px;
  height: 20px;
  margin-top: 2px;
  accent-color: var(--indigo);
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.theme-card {
  text-align: left;
  padding: 14px;
  border-radius: 14px;
  border: 2px solid var(--border);
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.theme-card.selected {
  border-color: var(--indigo);
  background: #f0f5fc;
  box-shadow: var(--shadow-sm);
}

.swatch-row {
  display: flex;
  gap: 6px;
}

.swatch-dot {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.18);
}

.theme-name {
  font-weight: 800;
  font-size: 15.5px;
  color: var(--indigo);
}

.theme-desc {
  font-size: 13px;
  color: var(--ink-muted);
}

.probes-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.probe-card {
  border-radius: 12px;
  padding: 14px;
  border: 2px solid;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.probe-card.fail {
  background: #fff5f4;
  border-color: #e48f84;
}

.probe-card.pass {
  background: #f2fbf6;
  border-color: #8ccca8;
}

.probe-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 14.5px;
}

.probe-top .badge {
  white-space: nowrap;
  flex-shrink: 0;
}

.probe-detail {
  margin: 0;
  font-size: 13.5px;
  color: var(--ink);
}

.probe-cmd {
  display: block;
  background: #1b2434;
  color: #e2e8f0;
  padding: 6px 10px;
  border-radius: 8px;
  font-family: var(--font-mono);
  font-size: 12px;
  overflow-x: auto;
}

.harden-cta {
  background: #fff3f1;
  border: 2px solid var(--shuniku);
  border-radius: 14px;
  padding: 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.diff-card {
  background: #f6faf7;
  border: 1.5px solid #a7d7bc;
  border-radius: 12px;
  padding: 14px 16px;
  font-size: 14px;
}

.diff-head {
  font-weight: 800;
  color: var(--matcha);
  margin-bottom: 6px;
}

.diff-old {
  color: var(--shuniku);
  text-decoration: line-through;
}

.diff-new {
  color: var(--matcha);
  font-weight: 800;
}

/* Official Japanese Ringi Sheet */
.ringi-sheet {
  background: #fffdf8;
  border: 2.5px solid #8a7f70;
  border-radius: 14px;
  padding: 20px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 18px;
  box-shadow: var(--shadow-md);
}

.ringi-left {
  flex: 1;
  min-width: 280px;
}

.ringi-kicker-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1.5px solid #d5cab9;
  padding-bottom: 5px;
  margin-bottom: 8px;
}

.ringi-kicker {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1px;
  color: #7c6f5d;
}

.ringi-docno {
  font-size: 11.5px;
  color: #6b5e4e;
}

.phone-preview-section {
  margin-top: 16px;
  border-top: 1.5px solid var(--border);
  padding-top: 14px;
}

.phone-stage {
  display: flex;
  justify-content: center;
  padding: 12px 0 4px;
}

.phone-bezel {
  width: 390px;
  max-width: 100%;
  border-radius: 32px;
  border: 8px solid #1b2434;
  background: #1b2434;
  overflow: hidden;
  box-shadow: 0 18px 40px -16px rgba(27, 42, 74, 0.4);
}

.phone-notch {
  text-align: center;
  padding: 6px 10px;
  font-size: 11.5px;
  font-weight: 700;
  color: #cbd5e1;
  font-family: var(--font-mono);
  background: #1b2434;
}

.phone-iframe {
  width: 100%;
  height: 540px;
  border: none;
  background: #faf7f2;
  display: block;
}

.doc-card-actions {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  gap: 8px;
}

@media print {
  .top-bar,
  .mascot-stage,
  .stepper,
  .probes-grid,
  .diff-card,
  .live-launch-box,
  .inspector-drawer,
  .print-hide {
    display: none !important;
  }
  .ringi-sheet {
    border: 2px solid #000 !important;
    box-shadow: none !important;
  }
}

.ringi-title {
  margin: 0 0 10px;
  font-size: 19px;
  color: var(--indigo);
}

.ringi-checklist {
  margin: 0 0 12px;
  padding-left: 18px;
  font-size: 14.5px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.approver-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14.5px;
  font-weight: 700;
}

.approver-input {
  padding: 6px 10px;
  border: 1.5px solid var(--border-strong);
  border-radius: 8px;
  background: #fff;
}

.approver-input.pin-sm {
  width: 96px;
  text-align: center;
  letter-spacing: 3px;
  font-weight: 800;
}

.ringi-right {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.stamp-cta {
  width: 100%;
  min-width: 170px;
}

.live-launch-box {
  background: #ebf7f0;
  border: 2px solid var(--matcha);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.live-left {
  flex: 1;
  min-width: 260px;
}

.live-left h3 {
  margin: 8px 0 6px;
  font-size: 20px;
  color: var(--matcha);
}

.url-pill {
  background: #fff;
  border: 1.5px solid #b5dfc6;
  padding: 6px 12px;
  border-radius: 8px;
  margin: 8px 0 12px;
  word-break: break-all;
}

.live-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.qr-box {
  background: #fff;
  border: 1.5px solid var(--border);
  border-radius: 14px;
  padding: 10px;
  text-align: center;
}

.qr-img {
  width: 164px;
  height: 164px;
  display: block;
}

.qr-img.sm {
  width: 132px;
  height: 132px;
}

.qr-caption {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--indigo);
  margin-top: 4px;
}

/* Manage & Day-2 */
.app-selector-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.app-pill {
  background: #fff;
  border: 2px solid var(--border);
  border-radius: 12px;
  padding: 10px 16px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.app-pill.active {
  border-color: var(--indigo);
  background: #f0f5fc;
}

.manage-grid {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.manage-top-split {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-top: 12px;
}

.manage-stats {
  flex: 1;
  min-width: 260px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 15px;
}

.preset-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip-btn {
  background: #f1ece2;
  border: 1px solid #d5cab9;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 14px;
  font-weight: 700;
  color: var(--indigo);
}

.chip-btn:hover {
  background: #e5dccb;
}

.day2-input-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 8px;
}

.day2-input {
  flex: 1;
  min-width: 220px;
  min-height: 48px;
  padding: 10px 14px;
  border: 1.5px solid var(--border-strong);
  border-radius: 12px;
  background: #fff;
}

.shadow-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 8px 0;
}

.success-banner {
  background: var(--matcha-soft);
  border: 1.5px solid var(--matcha);
  color: var(--matcha);
  padding: 10px 14px;
  border-radius: 10px;
  font-weight: 700;
  margin-top: 10px;
}

.versions-box {
  margin-top: 16px;
  border-top: 1.5px solid var(--border);
  padding-top: 14px;
}

.versions-box h3,
.sub-title {
  margin: 0 0 10px;
  font-size: 17px;
  color: var(--indigo);
}

.version-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.version-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: #faf8f4;
  border: 1px solid var(--border);
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 14.5px;
}

/* GBrain Browser */
.reg-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
}

.reg-card {
  text-align: left;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1.5px solid #c6d4ea;
  background: #f4f8ff;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 14px;
}

.brain-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}

.brain-doc-card {
  text-align: left;
  padding: 14px;
  border-radius: 12px;
  border: 1.5px solid var(--border);
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.brain-doc-card:hover,
.reg-card:hover {
  border-color: var(--indigo);
  background: #f8fbff;
}

.doc-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.doc-title {
  font-weight: 800;
  font-size: 15.5px;
  color: var(--indigo);
}

.doc-slug {
  font-size: 12px;
  color: #5b6d85;
}

.doc-excerpt {
  margin: 0;
  font-size: 13px;
  color: var(--ink-muted);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* Inspector Drawer */
.inspector-drawer {
  background: #131c2e;
  color: #e2e8f0;
  border-radius: 16px;
  padding: 16px;
  position: sticky;
  top: 112px;
  max-height: calc(100vh - 130px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.inspector-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.inspector-section h4 {
  margin: 0 0 4px;
  font-size: 13.5px;
  color: #93c5fd;
}

.inspector-note {
  margin: 0 0 6px;
  font-size: 12px;
  color: #94a3b8;
}

.code-box {
  margin: 0;
  background: #0b1120;
  border: 1px solid #26344f;
  padding: 10px;
  border-radius: 10px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  max-height: 220px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

/* Modals */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 60;
}

.modal-doc {
  width: 100%;
  max-width: 780px;
  max-height: 86vh;
  overflow-y: auto;
}

.modal-doc-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.modal-doc-title {
  margin: 0;
  font-size: 20px;
  line-height: 1.35;
  color: var(--indigo);
}

.close-x-btn {
  flex-shrink: 0;
}

.md-rendered {
  font-size: 15px;
  line-height: 1.7;
  background: #faf8f4;
  padding: 16px 20px;
  border-radius: 12px;
  border: 1px solid var(--border);
  margin-top: 10px;
}

.md-rendered :deep(h2),
.md-rendered :deep(h3),
.md-rendered :deep(h4) {
  color: var(--indigo);
  margin: 14px 0 6px;
}

.md-rendered :deep(p) {
  margin: 6px 0;
}

.md-rendered :deep(blockquote) {
  margin: 8px 0;
  padding: 8px 12px;
  border-left: 3.5px solid var(--indigo);
  background: #f0f4fa;
  border-radius: 0 8px 8px 0;
}

.md-rendered :deep(ul) {
  margin: 6px 0 10px;
  padding-left: 20px;
}

.md-rendered :deep(.md-code) {
  font-family: var(--font-mono);
  font-size: 13px;
  background: #e9eef7;
  padding: 1px 5px;
  border-radius: 4px;
}

.modal-settings {
  width: 100%;
  max-width: 520px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.md-pre {
  white-space: pre-wrap;
  font-family: var(--font-sans);
  font-size: 14.5px;
  line-height: 1.65;
  background: #faf8f4;
  padding: 14px;
  border-radius: 10px;
  border: 1px solid var(--border);
}

.set-field,
.key-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
}

.set-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14.5px;
  font-weight: 700;
}

.muted-small {
  font-size: 13px;
  color: var(--ink-muted);
}

@media (max-width: 960px) {
  .studio-layout.with-inspector {
    grid-template-columns: 1fr;
  }
  .compare-grid,
  .probes-grid,
  .theme-grid,
  .stepper {
    grid-template-columns: 1fr;
  }
}
</style>
