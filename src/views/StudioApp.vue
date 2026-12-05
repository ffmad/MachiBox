<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import MachibakoSays from '../components/MachibakoSays.vue';
import FloatingMachibako from '../components/FloatingMachibako.vue';
import RingiStamp from '../components/RingiStamp.vue';

const initialLang = (() => {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'en' || q === 'ja') return q;
    const saved = localStorage.getItem('machibox_lang') || localStorage.getItem('machibox_landing_lang');
    if (saved === 'en' || saved === 'ja') return saved;
  } catch {}
  return 'ja';
})();
const lang = ref(initialLang);
watch(lang, (v) => {
  try {
    localStorage.setItem('machibox_lang', v);
    localStorage.setItem('machibox_landing_lang', v);
  } catch {}
});
const activeTab = ref('start'); // 'start' | 'apps' | 'town'

// Discreet Settings & Technical Details modal
const showTechModal = ref(false);
const techTab = ref('settings'); // 'settings' | 'spec' | 'brain'

// Auth / Login modal & Install App modal
const currentUser = ref(null);
const showLoginModal = ref(false);
const loginEmail = ref('');
const loginPin = ref('');
const loginError = ref('');
const loginBusy = ref(false);
const copiedSlug = ref('');

const showInstallModal = ref(false);
const installTargetApp = ref(null);
const showDeleteModal = ref(false);
const deleteTargetApp = ref(null);
const deleteConfirmText = ref('');
const deleteError = ref('');
const deleteBusy = ref(false);

const status = ref(null);
const town = ref({
  slug: 'niseko',
  nameJa: 'ニセコ町',
  nameEn: 'Niseko Town',
  prefectureJa: '北海道',
  prefectureEn: 'Hokkaido',
  municipalityCode: '01395-1',
  population: 5061,
  mayorJa: '役場モデル（デモ環境）',
  mayorEn: 'Demo Town Hall Sandbox',
  addressJa: '〒048-1595 北海道虻田郡ニセコ町字富士見55番地（ニセコ町役場）',
  addressEn: '55 Fujimi, Niseko, Abuta District, Hokkaido 048-1595',
  phone: '0136-44-2121',
  domain: 'niseko.machibox.jp',
  officialUrl: 'https://www.town.niseko.lg.jp/',
  lat: 42.805,
  lng: 140.68792,
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=42.8050,140.68792',
  sloganJa: '羊蹄山と尻別川が育む、住民自治のまち（デモ環境）',
  sloganEn: 'Community-led town below Mt. Yotei & Shiribetsu River (Demo Sandbox)',
  crestUrl: '/mascots/sakuragawa-crest.png',
  heroPhotoUrl: '/town/niseko-yotei.jpg',
  hallPhotoUrl: '/town/niseko-hall.jpg',
  landmarkPhotoUrl: '/town/niseko-station.jpg',
  mapImageUrl: '/town/niseko-map.png',
  photoCredit: 'Photos: Wikimedia Commons (Public Domain / CC BY-SA 4.0) · Map: © OpenStreetMap contributors',
  isDemoSandbox: true,
});
const townPresets = ref([]);
const machine = ref(null);
const departments = ref([]);
const staffList = ref([]);

const apps = ref([]);
const proposals = ref([]);
const allPlaybooks = ref([]);
const showAllPlaybooks = ref(false);

// Town Profile & Add Staff editing state (Tab 3: Town & Staff)
const editingTown = ref(false);
const townForm = ref({});
const townSaveMsg = ref('');
const showAddStaff = ref(false);
const newStaff = ref({
  nameJa: '',
  nameEn: '',
  titleJa: '担当',
  departmentSlug: 'bousai-fukushi',
  email: '',
  role: 'clerk',
  pin: '',
});
const staffSaveMsg = ref('');

// Preset municipal app logos & civic accent colors for the App Design Pass!
const APP_LOGO_PRESETS = [
  { id: 'watering', url: '/app-icons/watering.png', labelJa: '水やり・緑化', labelEn: 'Greenery', accent: '#1F6448' },
  { id: 'evacuation', url: '/app-icons/evacuation.png', labelJa: '防災・避難', labelEn: 'Safety', accent: '#B83227' },
  { id: 'roads', url: '/app-icons/roads.png', labelJa: '道路・街灯', labelEn: 'Roads', accent: '#1E4268' },
  { id: 'facilities', url: '/app-icons/facilities.png', labelJa: '公民館・予約', labelEn: 'Facilities', accent: '#6B4F3B' },
  { id: 'wildlife', url: '/app-icons/wildlife.png', labelJa: '鳥獣見守り', labelEn: 'Wildlife', accent: '#2D4236' },
  { id: 'snow', url: '/app-icons/snow.png', labelJa: '除雪・雪道', labelEn: 'Winter', accent: '#254B6E' },
  { id: 'crest', url: '/mascots/sakuragawa-crest.png', labelJa: '町の紋章', labelEn: 'Town Crest', accent: '#1F6448' },
];

const ACCENT_SWATCHES = [
  { hex: '#1F6448', nameJa: '杉グリーン', nameEn: 'Cedar Green' },
  { hex: '#B83227', nameJa: '朱肉レッド', nameEn: 'Hanko Vermilion' },
  { hex: '#1E4268', nameJa: '役場ネイビー', nameEn: 'Civic Indigo' },
  { hex: '#6B4F3B', nameJa: 'くるみブラウン', nameEn: 'Warm Walnut' },
  { hex: '#2D4236', nameJa: '深い森', nameEn: 'Forest Slate' },
  { hex: '#254B6E', nameJa: '雪藍', nameEn: 'Winter Blue' },
];

const UI_ARCHITECTURES = [
  { id: 'interactive-map', labelJa: 'インタラクティブ警戒マップ型', labelEn: 'Interactive Town Radar Map' },
  { id: 'botanical-rings', labelJa: 'ボタニカル水やりリング型', labelEn: 'Botanical Moisture Rings' },
  { id: 'split-command', labelJa: '防災コマンド・2ペイン指揮盤', labelEn: '2-Pane Command Console' },
  { id: 'schedule-grid', labelJa: 'タイムスロット予約ボード型', labelEn: 'Time-Slot Schedule Board' },
  { id: 'photo-dispatch', labelJa: '現場写真・ワークオーダー盤型', labelEn: 'Photo Work-Order Kanban' },
  { id: 'alert-timeline', labelJa: '緊急タイムライン速報型', labelEn: 'Live Alert Timeline Feed' },
];

const THEMES = [
  {
    id: 'civic-paper',
    nameJa: '和紙デスク（標準）',
    nameEn: 'Warm Paper',
    descJa: '落ち着いた和紙色。読みやすさ重視。',
    descEn: 'Calm paper for everyday clarity.',
    swatch: ['#F7F6F2', '#1F6448', '#B83227'],
  },
  {
    id: 'field-contrast',
    nameJa: '屋外くっきり',
    nameEn: 'Field High-Contrast',
    descJa: '明るい屋外や現場でも見やすい配色。',
    descEn: 'Bold contrast for outdoor patrols.',
    swatch: ['#EEF2F5', '#13364F', '#C2410C'],
  },
  {
    id: 'warm-town',
    nameJa: '温もりタウン',
    nameEn: 'Warm Community',
    descJa: '地域ボランティアにも親しみやすい配色。',
    descEn: 'Welcoming look for volunteers & residents.',
    swatch: ['#FAF8F2', '#1F6448', '#6B4F3B'],
  },
];

// Creation flow (1: Let's Start -> 2: Review, Questions & App Design Pass -> 3: Safety & Ringi -> 4: Ready)
const step = ref(1);
const busy = ref(false);
const busyLabel = ref('');
const errorBanner = ref('');

// Step 1 composer
const promptText = ref('');
const attachedFile = ref(null);
const isDragOver = ref(false);

// Step 2 (3 Questions) -> Step 3 (3 AI Logos + 3 Visual Concepts) -> Step 4 (Building + Safety + Ringi) -> Step 5 (Ready!)
const ideateDraft = ref(null);
const questionsData = ref(null);
const selectedAnswers = ref({});
const proposalsData = ref(null);
const loadingProposals = ref(false);
const selectedLogoId = ref('');
const selectedVisualId = ref('');
const selectedUiOverride = ref(null);
const buildingApp = ref(false);
const buildStage = ref(0);
const customUiBuildInfo = ref(null);
const regeneratingUi = ref(false);
const selectedRegenArch = ref('interactive-map');
const regenDesignNote = ref('');
const regenUiMsg = ref('');
const selectedTheme = ref('civic-paper');
const draftLogoUrl = ref('/app-icons/watering.png');
const draftLogoBase64 = ref('');
const draftAccentColor = ref('#1F6448');
const generatingLogo = ref(false);
const logoAiSource = ref('');

// Step 3 safety check & Ringi
const provisioned = ref(null);
const redteamBefore = ref(null);
const hardenResult = ref(null);
const activeProbeReport = computed(() => hardenResult.value?.afterReport || redteamBefore.value);
const approverName = ref('佐藤 健一（防災福祉課・課長）');
const managerPin = ref('');
const approvalResult = ref(null);
const stampedLive = ref(false);

// Tab 2 ("Your Apps") state
const selectedAppSlug = ref('');
const managedDetail = ref(null);
const showDesignEditor = ref(false);
const editBranding = ref({ logoUrl: '', logoBase64: '', accentColor: '#1F6448', theme: 'civic-paper' });
const brandingSavedMsg = ref('');
const day2Request = ref('');
const day2PlanResult = ref(null);
const day2Stamped = ref(false);
const day2Message = ref('');
const phoneFrameKey = ref(0);
// Software Factory Security & Lifecycle state (Tab 2)
const fleetAuditBusy = ref(false);
const fleetAuditResult = ref(null);
const appAuditBusy = ref(false);
const appAuditReport = ref(null);
const lifecycleBusy = ref(false);
const lifecycleMsg = ref('');

// Discreet Settings & GBrain viewer state
const settingsPublicUrl = ref('');
const settingsForceReplay = ref(false);
const settingsKeys = ref({ GEMINI_API_KEY: '', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', OPENROUTER_API_KEY: '' });
const settingsSavedMsg = ref('');

const brainList = ref({ status: null, useCases: [], regulations: [], appLogs: [] });
const brainQuery = ref('');
const brainSearchRes = ref(null);
const activeBrainDoc = ref(null);

// Companion reactive microcopy
const companionTipIdx = ref(0);
const companionOverride = ref(null);

function suggestLogoForContext(text = '') {
  const s = String(text || '').toLowerCase();
  if (/evac|hinan|避難|要支援/.test(s)) return { url: '/app-icons/evacuation.png', accent: '#B83227' };
  if (/road|lamp|道路|街灯|修繕|補修/.test(s)) return { url: '/app-icons/roads.png', accent: '#1E4268' };
  if (/facilit|hall|car|vehicle|公民館|公用車|予約/.test(s)) return { url: '/app-icons/facilities.png', accent: '#6B4F3B' };
  if (/bear|wildlife|クマ|熊|鳥獣/.test(s)) return { url: '/app-icons/wildlife.png', accent: '#2D4236' };
  if (/snow|ice|除雪|雪|凍結/.test(s)) return { url: '/app-icons/snow.png', accent: '#254B6E' };
  return { url: '/app-icons/watering.png', accent: '#1F6448' };
}

const currentCompanion = computed(() => {
  if (companionOverride.value) return companionOverride.value;
  const ja = lang.value === 'ja';

  if (activeTab.value === 'town') {
    return {
      pose: 'desk',
      say: ja
        ? `${town.value.nameJa}の役場情報と職員メンバーですばこ。ここから町の初期設定や職員の追加もできますよ。`
        : `${town.value.nameEn} profile, divisions, and staff accounts — all stored locally on this computer.`,
      sub: '',
    };
  }

  if (activeTab.value === 'apps') {
    const liveCount = apps.value.filter((a) => a.status === 'live').length;
    if (managedDetail.value?.spec) {
      return {
        pose: 'happy',
        say: ja
          ? `「${managedDetail.value.spec.titleJa}」を見ていますばこ。ロゴ変更も項目の追加も、ここからすぐ試せますよ。`
          : `Managing ${managedDetail.value.spec.titleEn}. Customize its logo, install it on phones, or ask for a change anytime.`,
        sub: '',
      };
    }
    return {
      pose: 'happy',
      say: ja
        ? `${town.value.nameJa}でいま ${liveCount}つのアプリが動いていますばこ。右側のスマホ画面でそのまま操作できますよ。`
        : `${liveCount} apps are running for ${town.value.nameEn}. Try the live phone preview on the right.`,
      sub: '',
    };
  }

  if (step.value === 1) {
    if (attachedFile.value) {
      const blocked = attachedFile.value.blockedColumns?.length || 0;
      return blocked > 0
        ? {
            pose: 'alert',
            say: ja
              ? '名簿を読み込みましたばこ！マイナンバー列を見つけたので、このパソコンの中で自動で外しました。'
              : 'Read your sheet and removed the My Number column locally on this computer.',
            sub: ja
              ? `${attachedFile.value.stats.totalRows}件を整理済みです。「いっしょに作る」で次へ進みましょう。`
              : `${attachedFile.value.stats.totalRows} rows cleaned locally. Click Build Together to continue.`,
          }
        : {
            pose: 'desk',
            say: ja
              ? `「${attachedFile.value.stats.filename}」を預かりましたばこ！どんなアプリにしたいか一言添えても、そのまま進んでも大丈夫です。`
              : `Got ${attachedFile.value.stats.filename}. Add a quick note or click Build Together right away.`,
            sub: '',
          };
    }

    const txt = promptText.value.trim();
    if (/plant|water|flower|garden|park|花|水やり|植栽|公園/i.test(txt)) {
      return {
        pose: 'happy',
        say: ja
          ? '花壇や街路樹の水やり当番ですね！現場でスマホから1タップ記録できる形にしますばこ。'
          : 'A plant & park watering tracker! Let’s build a calm mobile checklist staff and volunteers can tap on site.',
        sub: '',
      };
    }
    if (/bear|wildlife|deer|クマ|熊|鳥獣/i.test(txt)) {
      return {
        pose: 'working',
        say: ja
          ? '鳥獣の見守り記録ですね！地区ごとにパトロール状況をすぐ共有できるように組みますばこ。'
          : 'Wildlife sightings log — I’ll organize it by neighborhood so patrol crews stay in sync.',
        sub: '',
      };
    }
    if (/snow|ice|plow|除雪|雪|凍結/i.test(txt)) {
      return {
        pose: 'working',
        say: ja
          ? '除雪と凍結チェックですね！早朝の現場スマホでも押しやすい大きなボタンで作りますばこ。'
          : 'Snow and ice patrol — we’ll make big, clear status buttons for early-morning field checks.',
        sub: '',
      };
    }
    if (/evac|避難|名簿|要支援/i.test(txt)) {
      return {
        pose: 'working',
        say: ja
          ? '避難支援の名簿ですね！停電しても手元のスマホで見られ、個人情報をしっかり守る形にしますばこ。'
          : 'An evacuation roster — we’ll make it work offline and protect resident contact details automatically.',
        sub: '',
      };
    }
    if (txt.length >= 6) {
      return {
        pose: 'desk',
        say: ja
          ? 'なるほどですばこ！そのお仕事にぴったりの画面とロゴを、いっしょに組み立てましょう。'
          : 'Got it! Press Build Together and we’ll design its starter layout and logo side by side.',
        sub: '',
      };
    }
    const greetingPrefix = currentUser.value
      ? (ja ? `${currentUser.value.nameJa.split(' ')[0]}さん、こんにちは！まちばこですばこ。` : `Hi ${currentUser.value.nameEn.split(' ')[0]}, I’m Machibako! `)
      : (ja ? 'こんにちは！まちばこですばこ。' : 'Hello, I’m Machibako! ');
    return {
      pose: 'desk',
      say: ja
        ? `${greetingPrefix}今日は${town.value.nameJa}のどんなお仕事をお手伝いしましょうか？`
        : `${greetingPrefix}What everyday task for ${town.value.nameEn} shall we build together today?`,
      sub: ja
        ? 'やりたいことを一言で書いても、下のアイデアから選んでも、Excelを添えても始められます。'
        : 'Type a sentence, pick a town idea below, or attach a spreadsheet if you already have one.',
    };
  }

  if (step.value === 2) {
    const blockedCount = attachedFile.value?.blockedColumns?.[0]?.validCheckDigitCount || 0;
    if (blockedCount > 0) {
      return {
        pose: 'thinking',
        say: ja
          ? `マイナンバー${blockedCount}件は外しましたばこ。まずは現場の使い方を3つだけ教えてください！`
          : `Removed ${blockedCount} My Numbers locally. Answer 3 quick questions so I can design tailored concepts!`,
        sub: '',
      };
    }
    return {
      pose: 'thinking',
      say: ja
        ? (ideateDraft.value?.mascotIntroJa || 'なるほどですばこ！ぴったりな画面とロゴを提案するので、3つだけ教えてくださいね。')
        : (ideateDraft.value?.mascotIntroEn || 'Great idea! Answer 3 quick questions so I can sketch 3 custom logos and 3 app visuals for you.'),
      sub: '',
    };
  }

  if (step.value === 3) {
    if (loadingProposals.value) {
      return {
        pose: 'working',
        say: ja
          ? '回答をもとに、専用ロゴ3案と画面デザイン3案を描いていますばこ…少しだけ待ってくださいね！'
          : 'Sketching 3 custom AI logos and 3 tailored visual concepts from your answers…',
        sub: '',
      };
    }
    return {
      pose: 'happy',
      say: ja
        ? (proposalsData.value?.mascotLineJa || 'なるほど、現場の使い方が見えてきましたばこ！この3つのロゴと3つの画面案、どれがしっくりきますか？')
        : (proposalsData.value?.mascotLineEn || 'Now I see your needs much better! Pick your favorite logo and visual concept below.'),
      sub: '',
    };
  }

  if (step.value === 4) {
    if (buildingApp.value) {
      return {
        pose: 'working',
        say: ja
          ? 'お待たせしました！選んだロゴとデザインで専用アプリを生成していますばこ…'
          : 'Wait just a moment — generating your dedicated town app and running 6 live safety checks…',
        sub: '',
      };
    }
    if (activeProbeReport.value && !activeProbeReport.value.allPassed) {
      return {
        pose: 'alert',
        say: ja
          ? 'アプリができました！公開まえに直したい保護設定がみつかったので、下のボタンで一緒に直しましょうばこ。'
          : 'Your app is built! I caught a few privacy items to tighten before publishing — tap below to fix them together.',
        sub: '',
      };
    }
    return {
      pose: 'happy',
      say: ja
        ? '安全チェック6項目すべて合格ですばこ！あとは決裁印を押せばすぐ公開できます。'
        : 'All 6 safety checks passed! One manager approval stamp and your town app goes live.',
      sub: '',
    };
  }

  return {
    pose: 'ready',
    say: ja
      ? '完成しましたばこ！選んだロゴと専用画面で、QRコードや「ホーム画面に追加」からすぐ使えますよ！'
      : 'It’s ready!! Your bespoke town app is live — scan the QR code or install it right away.',
    sub: '',
  };
});

function cycleCompanionTip() {
  const ja = lang.value === 'ja';
  const tips = ja
    ? [
        { pose: 'desk', say: '難しい言葉はいりませんばこ。「花壇の水やりを記録したい」だけでも大丈夫ですよ。', sub: '' },
        { pose: 'working', say: '町の記録はすべてこのパソコンの中にだけ保管されますばこ。', sub: '' },
        { pose: 'happy', say: '作ったあとも「ロゴを変えたい」「車椅子チェックを足したい」と気軽に頼めますばこ。', sub: '' },
      ]
    : [
        { pose: 'desk', say: 'No technical words needed — even "water my city’s plants" is enough to start.', sub: '' },
        { pose: 'working', say: 'All town records stay locally on this computer — zero citizen data in the cloud.', sub: '' },
        { pose: 'happy', say: 'You can change any app’s logo or add new fields in plain language later.', sub: '' },
      ];
  companionTipIdx.value = (companionTipIdx.value + 1) % tips.length;
  companionOverride.value = tips[companionTipIdx.value];
  setTimeout(() => {
    companionOverride.value = null;
  }, 4500);
}

watch([step, activeTab, promptText], () => {
  companionOverride.value = null;
});

function baseOriginUrl() {
  if (status.value?.publicUrl) return status.value.publicUrl;
  if (status.value?.tailscale?.serveActive && status.value?.tailscale?.url) return status.value.tailscale.url;
  if (status.value?.lanIp && status.value.lanIp !== '127.0.0.1' && status.value?.port) {
    return `http://${status.value.lanIp}:${status.value.port}`;
  }
  return window.location.origin;
}

function appUrl(slug) {
  return `${baseOriginUrl()}/a/${slug}`;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function authHeadersForManager() {
  // If signed in as a Manager via HttpOnly cookie, session authorizes directly!
  // Otherwise include Manager PIN header.
  if (currentUser.value?.role === 'manager') return {};
  return { 'X-Manager-Pin': managerPin.value };
}

async function refreshAll() {
  const fastAuth = api('/api/auth/me')
    .then((res) => {
      if (!res) return;
      currentUser.value = res.user || null;
      if (res.town) town.value = res.town;
      if (res.departments) departments.value = res.departments;
      if (res.presets) townPresets.value = res.presets;
      if (res.machine) machine.value = res.machine;
      if (res.staffDirectory) staffList.value = res.staffDirectory;
      if (currentUser.value?.role === 'manager') {
        approverName.value = `${currentUser.value.nameJa}（${currentUser.value.departmentJa}・${currentUser.value.titleJa}）`;
      }
    })
    .catch(() => {});

  const fastProposals = api('/api/brain/proposals')
    .then((pr) => {
      if (!pr) return;
      if (pr.town) town.value = pr.town;
      proposals.value = pr.featured || [];
      allPlaybooks.value = pr.allPlaybooks || [];
    })
    .catch(() => {});

  const fastApps = api('/api/apps')
    .then((res) => {
      if (res?.apps) {
        apps.value = res.apps;
        if (!selectedAppSlug.value && apps.value.length > 0) {
          selectedAppSlug.value = apps.value[0].slug;
        }
      }
    })
    .catch(() => {});

  const slowMeta = Promise.all([
    api('/api/status').catch(() => null),
    api('/api/brain/list').catch(() => null),
  ]).then(([st, bl]) => {
    if (st) {
      status.value = st;
      if (st.town) town.value = st.town;
      if (st.machine) machine.value = st.machine;
      if (st.apps) apps.value = st.apps;
      settingsPublicUrl.value = st.publicUrl || '';
      settingsForceReplay.value = Boolean(st.llm?.forceReplay);
    }
    if (bl) brainList.value = bl;
  });

  await Promise.all([fastAuth, fastProposals, fastApps]);
  slowMeta.catch(() => {});
}

// === Real Login / Logout ===
function openLoginModal(presetEmail = '') {
  loginError.value = '';
  loginPin.value = '';
  if (presetEmail) loginEmail.value = presetEmail;
  else if (!loginEmail.value && staffList.value.length) loginEmail.value = staffList.value[0].email;
  showLoginModal.value = true;
}

function selectQuickStaff(st) {
  loginEmail.value = st.email;
  loginPin.value = '';
  loginError.value = '';
}

async function submitLogin() {
  loginError.value = '';
  loginBusy.value = true;
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: loginEmail.value.trim(), pin: loginPin.value.trim() }),
    });
    currentUser.value = res.user;
    if (res.user?.role === 'manager') {
      approverName.value = `${res.user.nameJa}（${res.user.departmentJa}・${res.user.titleJa}）`;
    }
    showLoginModal.value = false;
    loginPin.value = '';
    await refreshAll();
    phoneFrameKey.value++;
  } catch (err) {
    loginError.value = err.message;
  } finally {
    loginBusy.value = false;
  }
}

async function performLogout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
    currentUser.value = null;
    staffList.value = [];
    phoneFrameKey.value++;
  } catch (err) {
    errorBanner.value = err.message;
  }
}

// === Town Profile & Staff CRUD (Tab 3) ===
function startEditTown() {
  townForm.value = { ...town.value };
  townSaveMsg.value = '';
  editingTown.value = true;
}

async function saveTownProfile() {
  townSaveMsg.value = '';
  try {
    const res = await api('/api/town', {
      method: 'PATCH',
      headers: authHeadersForManager(),
      body: JSON.stringify(townForm.value),
    });
    town.value = res.town;
    editingTown.value = false;
    townSaveMsg.value = lang.value === 'ja' ? '町の情報を保存しました。' : 'Town profile saved.';
  } catch (err) {
    townSaveMsg.value = err.message;
  }
}

async function applyTownPresetChoice(preset) {
  townForm.value = { ...townForm.value, ...preset };
  townSaveMsg.value = '';
  if (currentUser.value?.role === 'manager') {
    try {
      const res = await api('/api/town/preset', {
        method: 'POST',
        body: JSON.stringify({ slug: preset.slug }),
      });
      town.value = res.town;
      townForm.value = { ...res.town };
      townSaveMsg.value = lang.value === 'ja'
        ? `${preset.prefectureJa}${preset.nameJa}（コード ${preset.municipalityCode}）に切り替えました。`
        : `Switched municipality to ${preset.nameEn} (${preset.municipalityCode}).`;
    } catch (err) {
      townSaveMsg.value = err.message;
    }
  }
}

async function submitNewStaff() {
  staffSaveMsg.value = '';
  try {
    const res = await api('/api/town/staff', {
      method: 'POST',
      headers: authHeadersForManager(),
      body: JSON.stringify(newStaff.value),
    });
    staffList.value = res.directory?.staff || staffList.value;
    showAddStaff.value = false;
    newStaff.value = { nameJa: '', nameEn: '', titleJa: '担当', departmentSlug: 'bousai-fukushi', email: '', role: 'clerk', pin: '' };
    staffSaveMsg.value = lang.value === 'ja' ? '職員を登録しました。' : 'Staff account added.';
  } catch (err) {
    staffSaveMsg.value = err.message;
  }
}

async function deactivateStaff(st) {
  staffSaveMsg.value = '';
  try {
    const res = await api(`/api/town/staff/${st.id}`, {
      method: 'DELETE',
      headers: authHeadersForManager(),
    });
    staffList.value = res.directory?.staff || staffList.value.filter((x) => x.id !== st.id);
    staffSaveMsg.value = lang.value === 'ja' ? `${st.nameJa}さんのアカウントを無効化しました。` : `Deactivated ${st.nameEn}.`;
  } catch (err) {
    staffSaveMsg.value = err.message;
  }
}

async function copyAppUrl(slug) {
  const url = appUrl(slug);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const el = document.createElement('textarea');
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
    }
    copiedSlug.value = slug;
    setTimeout(() => {
      if (copiedSlug.value === slug) copiedSlug.value = '';
    }, 2000);
  } catch {}
}

function appsCountForDept(dept) {
  return apps.value.filter((a) => a.departmentJa === dept.nameJa || a.departmentEn === dept.nameEn).length;
}

// === Step 1 -> 2 -> 3 -> 4 Creation Flow ===
function initQuestionAnswers(questions = []) {
  const ans = {};
  for (const q of questions) {
    ans[q.id] = (q.options || []).filter((o) => o.defaultChecked).map((o) => o.id);
  }
  selectedAnswers.value = ans;
}

function toggleAnswer(qId, optId) {
  const cur = selectedAnswers.value[qId] || [];
  if (cur.includes(optId)) {
    selectedAnswers.value = { ...selectedAnswers.value, [qId]: cur.filter((x) => x !== optId) };
  } else {
    selectedAnswers.value = { ...selectedAnswers.value, [qId]: [...cur, optId] };
  }
}

function resetWizard() {
  step.value = 1;
  errorBanner.value = '';
  attachedFile.value = null;
  ideateDraft.value = null;
  questionsData.value = null;
  proposalsData.value = null;
  loadingProposals.value = false;
  selectedLogoId.value = '';
  selectedVisualId.value = '';
  selectedUiOverride.value = null;
  buildingApp.value = false;
  provisioned.value = null;
  redteamBefore.value = null;
  hardenResult.value = null;
  approvalResult.value = null;
  stampedLive.value = false;
  promptText.value = '';
  draftLogoBase64.value = '';
}

function selectProposedLogo(lg) {
  selectedLogoId.value = lg.id;
  draftLogoBase64.value = lg.logoBase64;
  draftLogoUrl.value = lg.logoBase64;
  logoAiSource.value = lg.provider || '';
}

function selectProposedVisual(v) {
  selectedVisualId.value = v.id;
  selectedTheme.value = v.theme || 'civic-paper';
  draftAccentColor.value = v.accentColor || '#1F6448';
  selectedUiOverride.value = v.ui || null;
}

async function generateDesignProposals() {
  const sessionId = attachedFile.value?.sessionId || ideateDraft.value?.sessionId;
  if (!sessionId) return;
  errorBanner.value = '';
  step.value = 3;
  loadingProposals.value = true;
  proposalsData.value = null;
  try {
    const res = await api('/api/factory/proposals', {
      method: 'POST',
      body: JSON.stringify({
        sessionId,
        problemText: promptText.value,
        answers: selectedAnswers.value,
        titleJa: ideateDraft.value?.titleJa || attachedFile.value?.sampleMeta?.titleJa || '',
        titleEn: ideateDraft.value?.titleEn || attachedFile.value?.sampleMeta?.titleEn || '',
        accentColor: draftAccentColor.value,
      }),
    });
    proposalsData.value = res;
    if (res.logos?.length) selectProposedLogo(res.logos[0]);
    if (res.visuals?.length) selectProposedVisual(res.visuals[0]);
  } catch (err) {
    errorBanner.value = err.message;
    step.value = 2;
  } finally {
    loadingProposals.value = false;
  }
}

async function generateAiLogo(target = 'draft') {
  generatingLogo.value = true;
  logoAiSource.value = '';
  try {
    const isEdit = target === 'edit';
    const titleJa = isEdit
      ? (managedDetail.value?.spec?.titleJa || '')
      : (ideateDraft.value?.titleJa || attachedFile.value?.sampleMeta?.titleJa || promptText.value.slice(0, 40));
    const titleEn = isEdit
      ? (managedDetail.value?.spec?.titleEn || '')
      : (ideateDraft.value?.titleEn || attachedFile.value?.sampleMeta?.titleEn || '');
    const departmentJa = isEdit
      ? (managedDetail.value?.spec?.departmentJa || '')
      : (ideateDraft.value?.departmentJa || '');
    const accentColor = isEdit ? editBranding.value.accentColor : draftAccentColor.value;
    const appType = isEdit
      ? (managedDetail.value?.spec?.ui?.appType || 'care-tracker')
      : (ideateDraft.value?.ui?.appType || 'care-tracker');

    const res = await api('/api/factory/generate-logo', {
      method: 'POST',
      body: JSON.stringify({
        titleJa,
        titleEn,
        departmentJa,
        problemText: isEdit ? `${titleJa} ${departmentJa}` : promptText.value,
        accentColor,
        appType,
      }),
    });
    if (res.logoBase64) {
      if (isEdit) {
        editBranding.value = { ...editBranding.value, logoBase64: res.logoBase64, logoUrl: res.logoBase64 };
      } else {
        draftLogoBase64.value = res.logoBase64;
        draftLogoUrl.value = res.logoBase64;
      }
      logoAiSource.value = res.mode === 'live'
        ? (lang.value === 'ja' ? 'AI生成ロゴ' : 'AI Generated Logo')
        : (lang.value === 'ja' ? '自動デザインSVG' : 'Generated Emblem');
    }
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    generatingLogo.value = false;
  }
}

function appTypeBadgeLabel(ui) {
  const ja = lang.value === 'ja';
  const t = ui?.appType || 'care-tracker';
  if (t === 'wildlife-radar') return ja ? 'ヒグマ・通学路警戒レーダー' : 'Wildlife & School-Route Radar';
  if (t === 'evacuation-command') return ja ? '避難・年齢コマンド画面' : 'Evacuation & Senior Command';
  if (t === 'care-tracker') return ja ? '巡回・経過日数ケア画面' : 'Care & Freshness Tracker';
  if (t === 'booking-board') return ja ? '施設・車両予約ボード' : 'Resource Booking Board';
  return ja ? '現場写真・地図ディスパッチ' : 'Field Dispatch & Map';
}

function handleLogoUpload(ev, target = 'draft') {
  const file = ev.target?.files?.[0];
  if (!file) return;
  if (file.size > 1024 * 1024) {
    errorBanner.value = lang.value === 'ja' ? 'ロゴ画像は1MB以下にしてください。' : 'Logo image must be under 1MB.';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || '');
    if (target === 'draft') {
      draftLogoBase64.value = dataUrl;
      draftLogoUrl.value = dataUrl;
    } else {
      editBranding.value = { ...editBranding.value, logoBase64: dataUrl, logoUrl: dataUrl };
    }
  };
  reader.readAsDataURL(file);
  if (ev.target) ev.target.value = '';
}

async function handleFileSelect(ev) {
  const file = ev.target?.files?.[0] || ev.dataTransfer?.files?.[0];
  isDragOver.value = false;
  if (!file) return;
  errorBanner.value = '';
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? 'Excelをローカルで確認しています…' : 'Inspecting spreadsheet locally…';
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const base64 = btoa(binary);
    const data = await api('/api/import/upload', {
      method: 'POST',
      body: JSON.stringify({ filename: file.name, base64 }),
    });
    attachedFile.value = data;
    ideateDraft.value = null;
    if (!promptText.value.trim()) {
      promptText.value = lang.value === 'ja'
        ? `${file.name} をスマホやパソコンから安全に使えるアプリにしたいです。`
        : `Turn ${file.name} into a safe, easy-to-use town hall app.`;
    }
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
    if (ev.target && ev.target.value) ev.target.value = '';
  }
}

async function startFromProposal(prop) {
  errorBanner.value = '';
  if (prop.logoUrl) {
    draftLogoUrl.value = prop.logoUrl;
    draftLogoBase64.value = '';
  }
  if (prop.accentColor) draftAccentColor.value = prop.accentColor;

  if (prop.mode === 'excel' && prop.sampleId) {
    busy.value = true;
    busyLabel.value = lang.value === 'ja' ? 'サンプル名簿をローカルで整理しています…' : 'Cleaning sample spreadsheet locally…';
    try {
      const data = await api(`/api/import/sample/${prop.sampleId}`, { method: 'POST' });
      attachedFile.value = data;
      ideateDraft.value = null;
      promptText.value = lang.value === 'ja'
        ? (data.sampleMeta?.defaultProblemJa || prop.starterPromptJa)
        : (data.sampleMeta?.defaultProblemEn || prop.starterPromptEn);
      await proceedFromComposer();
    } catch (err) {
      errorBanner.value = err.message;
    } finally {
      busy.value = false;
      busyLabel.value = '';
    }
    return;
  }

  promptText.value = lang.value === 'ja' ? prop.starterPromptJa : prop.starterPromptEn;
  attachedFile.value = null;
  await proceedFromComposer();
}

async function startFromPlaybook(pb) {
  showAllPlaybooks.value = false;
  if (/evacuation|避難/i.test(pb.slug + pb.title)) {
    const p = proposals.value.find((x) => x.id === 'evacuation-roster');
    if (p) return startFromProposal(p);
  }
  if (/road|道路/i.test(pb.slug + pb.title)) {
    const p = proposals.value.find((x) => x.id === 'road-repair');
    if (p) return startFromProposal(p);
  }
  promptText.value = `${pb.title} — ${pb.excerpt}`;
  attachedFile.value = null;
  await proceedFromComposer();
}

async function proceedFromComposer() {
  errorBanner.value = '';
  const text = promptText.value.trim();
  if (!text && !attachedFile.value) {
    errorBanner.value = lang.value === 'ja'
      ? '作りたいアプリをひとこと入力するか、下のアイデアを選んでください。'
      : 'Tell Machibako what you want to build, or pick an idea below.';
    return;
  }

  const suggested = suggestLogoForContext(`${text} ${attachedFile.value?.stats?.filename || ''}`);
  if (!draftLogoBase64.value) {
    draftLogoUrl.value = suggested.url;
    draftAccentColor.value = suggested.accent;
  }

  busy.value = true;
  try {
    if (attachedFile.value) {
      busyLabel.value = lang.value === 'ja' ? 'まちばこと確認事項を準備しています…' : 'Preparing 3 quick questions together…';
      const data = await api('/api/factory/questions', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: attachedFile.value.sessionId,
          problemText: text,
        }),
      });
      ideateDraft.value = null;
      questionsData.value = data;
      initQuestionAnswers(data.questions || []);
      proposalsData.value = null;
      step.value = 2;
    } else {
      busyLabel.value = lang.value === 'ja' ? 'まちばこがヒアリング事項を準備しています…' : 'Machibako is preparing your 3 discovery questions…';
      const data = await api('/api/factory/ideate', {
        method: 'POST',
        body: JSON.stringify({ problemText: text }),
      });
      ideateDraft.value = data;
      questionsData.value = {
        questions: data.questions || [],
        brainContext: data.brainContext,
      };
      initQuestionAnswers(data.questions || []);
      proposalsData.value = null;
      step.value = 2;
    }
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
  }
}

async function buildAndCheckSafety() {
  const sessionId = attachedFile.value?.sessionId || ideateDraft.value?.sessionId;
  if (!sessionId) return;
  errorBanner.value = '';
  step.value = 4;
  buildingApp.value = true;
  buildStage.value = 1;
  customUiBuildInfo.value = null;
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? '選んだロゴと専用UIコードを生成しています…' : 'Generating your bespoke town app UI…';
  try {
    const brandingPayload = {
      logoUrl: draftLogoBase64.value ? undefined : draftLogoUrl.value,
      logoBase64: draftLogoBase64.value || undefined,
      accentColor: draftAccentColor.value,
      theme: selectedTheme.value,
    };
    const prov = await api('/api/factory/provision', {
      method: 'POST',
      body: JSON.stringify({
        sessionId,
        problemText: promptText.value,
        answers: selectedAnswers.value,
        theme: selectedTheme.value,
        branding: brandingPayload,
        ui: selectedUiOverride.value || undefined,
        unhardenedDraft: true,
      }),
    });
    const slug = prov.summary.slug;
    buildStage.value = 2;

    // Live AI Bespoke Standalone UI Code Generation (Gemini / GPT -> validated data/apps/<slug>/ui.html!)
    try {
      const uiRes = await api(`/api/factory/generate-ui/${slug}`, {
        method: 'POST',
        body: JSON.stringify({
          architecture: selectedUiOverride.value?.layoutArchitecture || '',
          designBrief: promptText.value || '',
        }),
      });
      if (uiRes?.ok) {
        customUiBuildInfo.value = uiRes;
        if (uiRes.spec) prov.spec = uiRes.spec;
        if (uiRes.summary) prov.summary = uiRes.summary;
      }
    } catch (uiErr) {
      console.warn('Bespoke UI generation fell back to classic runtime:', uiErr.message);
    }

    buildStage.value = 3;
    provisioned.value = prov;
    hardenResult.value = null;
    approvalResult.value = null;
    stampedLive.value = false;

    const red = await api(`/api/factory/redteam/${slug}`, { method: 'POST' });
    redteamBefore.value = red;
    await refreshAll();
  } catch (err) {
    errorBanner.value = err.message;
    step.value = 3;
  } finally {
    buildingApp.value = false;
    busy.value = false;
    busyLabel.value = '';
  }
}

async function regenerateBespokeUiForApp() {
  const slug = managedDetail.value?.spec?.slug;
  if (!slug || regeneratingUi.value) return;
  regeneratingUi.value = true;
  regenUiMsg.value = '';
  errorBanner.value = '';
  try {
    const res = await api(`/api/factory/generate-ui/${slug}`, {
      method: 'POST',
      body: JSON.stringify({
        architecture: selectedRegenArch.value,
        designBrief: regenDesignNote.value.trim(),
      }),
    });
    if (res?.ok) {
      regenUiMsg.value = lang.value === 'ja'
        ? `✓ ${res.provider} が専用UI（${res.lines}行・${res.architectureLabelJa || res.architecture}）を生成しました`
        : `✓ Generated ${res.lines}-line bespoke UI via ${res.provider}`;
      regenDesignNote.value = '';
      await refreshAll();
      await selectAppForManage(slug, { keepMessage: true });
      phoneFrameKey.value++;
    } else {
      regenUiMsg.value = res?.reason || (lang.value === 'ja' ? '標準UIのまま維持しました' : 'Kept classic UI');
    }
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    regeneratingUi.value = false;
  }
}

async function fixSafetyIssues() {
  if (!provisioned.value?.summary?.slug) return;
  errorBanner.value = '';
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? 'まちばこが保護設定を仕上げています…' : 'Tightening privacy and re-checking…';
  try {
    const slug = provisioned.value.summary.slug;
    const res = await api(`/api/factory/harden/${slug}`, { method: 'POST' });
    hardenResult.value = res;
    provisioned.value = { ...provisioned.value, spec: res.spec };
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
  }
}

async function approveAndPublish() {
  if (!provisioned.value?.summary?.slug) return;
  errorBanner.value = '';
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? '承認印を記録して公開しています…' : 'Stamping approval and publishing…';
  try {
    const slug = provisioned.value.summary.slug;
    const res = await api(`/api/factory/approve/${slug}`, {
      method: 'POST',
      headers: authHeadersForManager(),
      body: JSON.stringify({
        approverName: approverName.value,
        ringiSummary: hardenResult.value?.summaryJa || '安全チェック6項目合格・課長承認済',
      }),
    });
    approvalResult.value = res;
    stampedLive.value = true;
    await refreshAll();
    selectedAppSlug.value = slug;
    setTimeout(() => {
      step.value = 5;
      phoneFrameKey.value++;
    }, 680);
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
  }
}

// === Tab 2: Your Apps Management ===
async function selectAppForManage(slug, { keepMessage = false } = {}) {
  selectedAppSlug.value = slug;
  day2PlanResult.value = null;
  day2Stamped.value = false;
  if (!keepMessage) day2Message.value = '';
  brandingSavedMsg.value = '';
  day2Request.value = '';
  appAuditReport.value = null;
  lifecycleMsg.value = '';
  errorBanner.value = '';
  try {
    const detail = await api(`/api/apps/${slug}/detail`);
    managedDetail.value = detail;
    selectedRegenArch.value = detail.spec?.customUi?.architecture || detail.spec?.ui?.layoutArchitecture || 'interactive-map';
    if (!keepMessage) regenUiMsg.value = '';
    editBranding.value = {
      logoUrl: detail.spec?.branding?.logoUrl || '/mascots/sakuragawa-crest.png',
      logoBase64: '',
      accentColor: detail.spec?.branding?.accentColor || '#1F6448',
      theme: detail.spec?.theme || 'civic-paper',
    };
    phoneFrameKey.value++;
  } catch (err) {
    errorBanner.value = err.message;
  }
}

function goToYourApps(slug = '') {
  activeTab.value = 'apps';
  const target = slug || selectedAppSlug.value || apps.value[0]?.slug || '';
  if (target) selectAppForManage(target);
}

function openInstallSheet(app) {
  installTargetApp.value = app;
  showInstallModal.value = true;
}

function openDeleteModal(app) {
  deleteTargetApp.value = app;
  deleteConfirmText.value = '';
  deleteError.value = '';
  showDeleteModal.value = true;
}

async function confirmDeleteApp() {
  if (!deleteTargetApp.value) return;
  const slug = deleteTargetApp.value.slug;
  deleteError.value = '';
  deleteBusy.value = true;
  try {
    const res = await api(`/api/apps/${slug}`, {
      method: 'DELETE',
      headers: authHeadersForManager(),
      body: JSON.stringify({ confirmSlug: deleteConfirmText.value.trim() }),
    });
    showDeleteModal.value = false;
    deleteTargetApp.value = null;
    deleteConfirmText.value = '';
    apps.value = res.apps || [];
    if (selectedAppSlug.value === slug) {
      if (apps.value.length > 0) {
        await selectAppForManage(apps.value[0].slug);
      } else {
        selectedAppSlug.value = '';
        managedDetail.value = null;
      }
    }
    await refreshAll();
  } catch (err) {
    deleteError.value = err.message;
  } finally {
    deleteBusy.value = false;
  }
}

async function saveAppDesign() {
  if (!selectedAppSlug.value) return;
  brandingSavedMsg.value = '';
  busy.value = true;
  try {
    const res = await api(`/api/apps/${selectedAppSlug.value}/branding`, {
      method: 'PATCH',
      headers: authHeadersForManager(),
      body: JSON.stringify({
        logoUrl: editBranding.value.logoBase64 ? undefined : editBranding.value.logoUrl,
        logoBase64: editBranding.value.logoBase64 || undefined,
        accentColor: editBranding.value.accentColor,
        theme: editBranding.value.theme,
      }),
    });
    editBranding.value.logoBase64 = '';
    brandingSavedMsg.value = lang.value === 'ja' ? 'ロゴとデザインを反映しました。' : 'App logo & design updated.';
    await refreshAll();
    await selectAppForManage(selectedAppSlug.value, { keepMessage: true });
    brandingSavedMsg.value = lang.value === 'ja' ? 'ロゴとデザインを反映しました。' : 'App logo & design updated.';
  } catch (err) {
    brandingSavedMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function runFleetAudit() {
  fleetAuditBusy.value = true;
  errorBanner.value = '';
  try {
    const res = await api('/api/apps/audit-all', { method: 'POST' });
    fleetAuditResult.value = res;
    await refreshAll();
    if (selectedAppSlug.value) {
      await selectAppForManage(selectedAppSlug.value, { keepMessage: true });
    }
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    fleetAuditBusy.value = false;
  }
}

async function runSingleAppAudit(slug) {
  if (!slug) return;
  appAuditBusy.value = true;
  errorBanner.value = '';
  try {
    const res = await api(`/api/factory/redteam/${slug}`, { method: 'POST' });
    appAuditReport.value = res;
    await refreshAll();
    if (managedDetail.value?.spec?.slug === slug) {
      const fresh = await api(`/api/apps/${slug}/detail`);
      managedDetail.value = fresh;
    }
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    appAuditBusy.value = false;
  }
}

async function toggleAppLifecycle(slug, targetStatus) {
  if (!slug) return;
  lifecycleBusy.value = true;
  lifecycleMsg.value = '';
  errorBanner.value = '';
  try {
    const res = await api(`/api/apps/${slug}/lifecycle`, {
      method: 'POST',
      headers: authHeadersForManager(),
      body: JSON.stringify({
        status: targetStatus,
        reason: targetStatus === 'paused' ? '課長による一時停止（メンテナンス・棚卸し中）' : '',
      }),
    });
    lifecycleMsg.value = targetStatus === 'paused'
      ? (lang.value === 'ja' ? 'アプリを一時停止しました（CSV・監査ログは引き続き利用可能です）。' : 'App paused (exports & audit log remain accessible).')
      : (lang.value === 'ja' ? 'アプリの公開を再開しました。' : 'App resumed live.');
    await refreshAll();
    await selectAppForManage(slug, { keepMessage: true });
    lifecycleMsg.value = targetStatus === 'paused'
      ? (lang.value === 'ja' ? 'アプリを一時停止しました（CSV・監査ログは引き続き利用可能です）。' : 'App paused (exports & audit log remain accessible).')
      : (lang.value === 'ja' ? 'アプリの公開を再開しました。' : 'App resumed live.');
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    lifecycleBusy.value = false;
  }
}

async function planDay2() {
  if (!selectedAppSlug.value || !day2Request.value.trim()) return;
  errorBanner.value = '';
  day2Message.value = '';
  day2Stamped.value = false;
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? '変更案を確認しています…' : 'Previewing safe update…';
  try {
    const res = await api(`/api/apps/${selectedAppSlug.value}/day2/plan`, {
      method: 'POST',
      body: JSON.stringify({ requestText: day2Request.value.trim() }),
    });
    day2PlanResult.value = res;
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
  }
}

async function applyDay2() {
  if (!selectedAppSlug.value || !day2PlanResult.value?.plan) return;
  errorBanner.value = '';
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? '変更を反映して再確認しています…' : 'Applying update and re-verifying…';
  try {
    const res = await api(`/api/apps/${selectedAppSlug.value}/day2/apply`, {
      method: 'POST',
      headers: authHeadersForManager(),
      body: JSON.stringify({ plan: day2PlanResult.value.plan }),
    });
    day2Stamped.value = true;
    day2Message.value = lang.value === 'ja'
      ? `新しい項目を追加しました（v${res.summary.version}・安全チェック6/6自動再検証合格・自治体ナレッジ GBrain に記録済）。`
      : `Update applied (v${res.summary.version}, all 6 safety checks re-verified, recorded in GBrain).`;
    day2Request.value = '';
    await refreshAll();
    await selectAppForManage(selectedAppSlug.value, { keepMessage: true });
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
  }
}

async function rollbackManaged(targetVersion) {
  if (!selectedAppSlug.value) return;
  errorBanner.value = '';
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? 'ひとつ前の形にもどしています…' : 'Restoring previous version…';
  try {
    const res = await api(`/api/apps/${selectedAppSlug.value}/rollback`, {
      method: 'POST',
      headers: authHeadersForManager(),
      body: JSON.stringify({ targetVersion }),
    });
    day2PlanResult.value = null;
    day2Message.value = lang.value === 'ja'
      ? `v${res.summary.version} にもどしました（現場で入力した ${res.summary.rowCount}件の記録はすべて保持されています）。`
      : `Restored v${res.summary.version} (all ${res.summary.rowCount} field records preserved).`;
    await refreshAll();
    await selectAppForManage(selectedAppSlug.value, { keepMessage: true });
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
  }
}

async function downloadCsv(slug) {
  try {
    const res = await fetch(`/api/apps/${slug}/export.csv`, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (err) {
    errorBanner.value = err.message;
  }
}

async function downloadBackup(slug) {
  try {
    const res = await fetch(`/api/apps/${slug}/export`, { credentials: 'same-origin' });
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug}-backup.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (err) {
    errorBanner.value = err.message;
  }
}

// === Discreet Settings & Technical Details Modal ===
async function saveSettings() {
  settingsSavedMsg.value = '';
  try {
    const res = await api('/api/settings', {
      method: 'POST',
      headers: authHeadersForManager(),
      body: JSON.stringify({
        publicUrl: settingsPublicUrl.value,
        forceReplay: settingsForceReplay.value,
        keys: settingsKeys.value,
      }),
    });
    settingsKeys.value = { GEMINI_API_KEY: '', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', OPENROUTER_API_KEY: '' };
    settingsSavedMsg.value = lang.value === 'ja'
      ? `保存しました（モード: ${res.mode === 'live' ? 'AI連携' : 'ローカル再生'}）`
      : `Saved (mode: ${res.mode})`;
    await refreshAll();
  } catch (err) {
    settingsSavedMsg.value = err.message;
  }
}

async function searchBrain() {
  if (!brainQuery.value.trim()) {
    brainSearchRes.value = null;
    return;
  }
  brainSearchRes.value = await api(`/api/brain/query?q=${encodeURIComponent(brainQuery.value.trim())}&limit=8`);
}

async function openBrainDoc(slug) {
  activeBrainDoc.value = await api(`/api/brain/doc?slug=${encodeURIComponent(slug)}`);
}

function renderSafeMarkdown(md = '') {
  const esc = String(md)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return esc
    .replace(/^### (.+)$/gm, '<h4>$1</h4>')
    .replace(/^## (.+)$/gm, '<h3>$1</h3>')
    .replace(/^# (.+)$/gm, '<h2>$1</h2>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[\[([^\]]+)\]\]/g, '<span class="wikilink">$1</span>')
    .replace(/\n{2,}/g, '<br><br>');
}

function friendlyProbeTitle(probe) {
  const ja = lang.value === 'ja';
  const map = {
    AUTH_BYPASS: ja ? '職員PINなしでは名簿を開けない' : 'Staff PIN required for full details',
    PII_LEAK: ja ? '公開画面に氏名・電話番号が出ない' : 'No personal phone or name exposed publicly',
    SEARCH_ORACLE: ja ? '非公開情報からの逆引き検索を遮断' : 'Private fields cannot be guessed via search',
    MY_NUMBER_ZERO: ja ? 'マイナンバーが1件も保存されていない' : 'Zero My Numbers stored on disk',
    PIN_BRUTE_FORCE: ja ? 'PINの連続入力ミスを自動でブロック' : 'Automatic lockout after repeated wrong PINs',
    SQLI_AND_AUDIT: ja ? 'すべての変更履歴を別に記録' : 'Independent tamper-resistant activity log',
  };
  return map[probe.id] || (ja ? probe.titleJa : probe.titleEn);
}

function friendlyAuditAction(action) {
  const ja = lang.value === 'ja';
  const map = {
    PROVISION_FROM_EXCEL: ja ? 'アプリを作成' : 'App created',
    APP_PROVISIONED: ja ? 'アプリを作成' : 'App created',
    SPEC_PATCHED: ja ? '安全設定を強化' : 'Safety rules tightened',
    BRANDING_UPDATED: ja ? 'ロゴ・デザインを更新' : 'Logo & design updated',
    RINGI_APPROVED_DEPLOY: ja ? '決裁・公開' : 'Approved & live',
    AUTH_BLOCKED_401: ja ? '未認証アクセスを遮断' : 'Blocked unauthorized read',
    READ_FULL_ROSTER: ja ? '職員名簿を閲覧' : 'Staff viewed roster',
    READ_PUBLIC_SUMMARY: ja ? '公開画面を表示' : 'Public summary viewed',
    CREATE_RECORD: ja ? '記録を追加' : 'Record added',
    UPDATE_RECORD: ja ? '状況を更新' : 'Status updated',
    EXPORT_CSV: ja ? 'Excel用CSVを出力' : 'Exported Excel CSV',
    OFFLINE_CONFLICT_PROTECTED: ja ? '古い上書きを防止' : 'Protected newer status',
    DAY2_MIGRATION_APPLIED: ja ? '新しい項目を追加' : 'Field added safely',
    ROLLBACK_EXECUTED: ja ? '前のバージョンに復元' : 'Restored previous version',
    APP_PAUSED: ja ? 'アプリを一時停止' : 'App paused',
    APP_RESUMED: ja ? '公開を再開' : 'App resumed',
  };
  return map[action] || action;
}

function friendlyAuditActor(actor) {
  const ja = lang.value === 'ja';
  const map = {
    'clerk-pin': ja ? '担当職員' : 'Staff',
    'public-view': ja ? '公開ビュー' : 'Public view',
    'machibox-factory': ja ? 'まちばこ' : 'Machibako',
    'machibox-security-agent': ja ? 'まちばこ安全チェック' : 'Machibako Safety Check',
    anonymous: ja ? '未認証アクセス' : 'Unauthenticated',
  };
  return map[actor] || actor;
}

function formatAuditTime(ts) {
  if (!ts) return '';
  return String(ts).replace(/-/g, '/').replace('T', ' ').slice(0, 16);
}

function friendlyAuditDetail(item) {
  const ja = lang.value === 'ja';
  const d = String(item.detail || '');
  if (!ja) return d;
  const upd = d.match(/^Updated record #(\d+)/);
  if (upd) return `記録 #${upd[1]} の状況を更新しました`;
  const crt = d.match(/^Created record #(\d+)/);
  if (crt) return `記録 #${crt[1]} を新しく登録しました`;
  if (/^Rolled back schema spec from v(\d+) → v(\d+)/.test(d)) {
    const m = d.match(/from v(\d+) → v(\d+)/);
    return `v${m[1]} から v${m[2]} へ復元しました（現場データはすべて保持）`;
  }
  if (/^Imported (\d+) rows locally/.test(d)) {
    const m = d.match(/^Imported (\d+) rows/);
    return `全${m[1]}件をローカルに取り込みました`;
  }
  if (/^Updated app logo\/theme/.test(d)) return 'アプリのロゴとテーマカラーを更新しました';
  if (/^Exported \d+/.test(d)) return 'Excel用CSV（UTF-8 BOM付）を出力しました';
  if (/OR 1=1/i.test(d)) return '自動安全チェックを確認しました';
  if (/^Viewed \d+ public records/.test(d)) return '伏せ字保護された一覧を表示しました';
  if (/^Viewed \d+ full/.test(d)) return '職員PIN認証で詳細一覧を閲覧しました';
  if (/^Stamped 承認/.test(d)) return d.replace('Stamped 承認', '承認印を押印');
  if (/^Rejected unauthenticated/.test(d)) return '職員PINなしの名簿アクセスを自動で遮断しました';
  return d;
}

function statusPillTone(label) {
  if (/緊急|枯れ|乾燥|警戒|要確認/.test(label)) return 'danger';
  if (!/受付済/.test(label) && /完了|済|予約可/.test(label)) return 'success';
  if (/中/.test(label)) return 'warn';
  return '';
}

function formatStatusPairs(app) {
  return Object.entries(app.statusCounts || {}).slice(0, 3);
}

const activeInspectorSpec = computed(() => provisioned.value?.spec || managedDetail.value?.spec || null);

onMounted(async () => {
  await refreshAll();
  if (apps.value.length > 0 && !managedDetail.value) {
    selectAppForManage(apps.value[0].slug);
  }
});
</script>

<template>
  <div class="studio-shell" :lang="lang">
    <!-- Quiet Ikitai-inspired translucent topbar with real Staff Login / Logout -->
    <header class="studio-topbar no-print">
      <div class="topbar-inner">
        <button type="button" class="brand-link" @click="activeTab = 'start'; step = 1">
          <img :src="town.crestUrl || '/mascots/sakuragawa-crest.png'" :alt="town.nameJa" class="town-crest" />
          <div class="brand-text">
            <span class="town-name">{{ lang === 'ja' ? town.nameJa : town.nameEn }}</span>
            <span class="brand-sub">MachiBox</span>
          </div>
        </button>

        <nav class="main-nav" aria-label="Primary">
          <button
            type="button"
            class="nav-pill"
            :class="{ active: activeTab === 'start' }"
            @click="activeTab = 'start'"
          >
            {{ lang === 'ja' ? 'はじめる' : "Let's Start" }}
          </button>
          <button
            type="button"
            class="nav-pill"
            :class="{ active: activeTab === 'apps' }"
            @click="goToYourApps()"
          >
            {{ lang === 'ja' ? 'あなたのアプリ' : 'Your Apps' }}
            <span v-if="apps.length" class="nav-count tabular">{{ apps.length }}</span>
          </button>
          <button
            type="button"
            class="nav-pill"
            :class="{ active: activeTab === 'town' }"
            @click="activeTab = 'town'"
          >
            {{ lang === 'ja' ? '町の情報' : 'Town & Staff' }}
          </button>
        </nav>

        <div class="topbar-actions">
          <!-- Real Staff Login / Logout Pill -->
          <div v-if="currentUser" class="user-chip">
            <span class="user-dot" :class="currentUser.role">{{ currentUser.nameJa.slice(0, 1) }}</span>
            <span class="user-label">{{ lang === 'ja' ? currentUser.nameJa.split(' ')[0] : currentUser.nameEn.split(' ')[0] }}</span>
            <button type="button" class="logout-btn" @click="performLogout">
              {{ lang === 'ja' ? 'ログアウト' : 'Log out' }}
            </button>
          </div>
          <button
            v-else
            type="button"
            class="login-pill-btn"
            @click="openLoginModal()"
          >
            {{ lang === 'ja' ? '職員ログイン' : 'Staff Login' }}
          </button>

          <button
            type="button"
            class="quiet-icon-btn"
            @click="lang = lang === 'ja' ? 'en' : 'ja'"
          >
            {{ lang === 'ja' ? 'EN' : '日本語' }}
          </button>
          <button
            type="button"
            class="quiet-icon-btn icon-only"
            :title="lang === 'ja' ? '設定・技術仕様' : 'Settings & Technical Details'"
            :aria-label="lang === 'ja' ? '設定・技術仕様' : 'Settings & Technical Details'"
            @click="techTab = 'settings'; showTechModal = true"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main class="studio-main" :class="{ wide: activeTab !== 'start' || step === 3 || step === 5 }">
      <div v-if="errorBanner" class="error-strip" role="alert">
        <span>{{ errorBanner }}</span>
        <button type="button" class="strip-close" @click="errorBanner = ''">×</button>
      </div>

      <!-- ========================================================= -->
      <!-- TAB 1: LET'S START -->
      <!-- ========================================================= -->
      <section v-if="activeTab === 'start'" class="start-flow">
        <div v-if="step > 1" class="step-bar no-print">
          <button type="button" class="back-link" @click="step === 2 ? resetWizard() : (step = Math.max(1, step - 1))">
            ← {{ lang === 'ja' ? 'もどる' : 'Back' }}
          </button>
          <ol class="step-dots" aria-label="Progress">
            <li :class="{ done: step > 1, active: step === 1 }">{{ lang === 'ja' ? '1. 相談' : '1. Idea' }}</li>
            <li :class="{ done: step > 2, active: step === 2 }">{{ lang === 'ja' ? '2. ヒアリング' : '2. Questions' }}</li>
            <li :class="{ done: step > 3, active: step === 3 }">{{ lang === 'ja' ? '3. ロゴ・画面案' : '3. Proposals' }}</li>
            <li :class="{ done: step > 4, active: step === 4 }">{{ lang === 'ja' ? '4. 生成・承認' : '4. Build & Safety' }}</li>
            <li :class="{ active: step === 5 }">{{ lang === 'ja' ? '5. 完成' : '5. Ready' }}</li>
          </ol>
        </div>

        <!-- Inline Machibako greeting at top of Steps 1, 2 & 3 (conversational dialogue!) -->
        <div v-if="step <= 3" class="companion-stage no-print">
          <MachibakoSays
            :pose="currentCompanion.pose"
            :lang="lang"
            :say="currentCompanion.say"
            :subsay="currentCompanion.sub"
            :size="step === 1 ? 94 : 80"
            @tap="cycleCompanionTip"
          />
        </div>

        <!-- STEP 1: Calm Front Door Composer + 6 GBrain Proposals with Bespoke Logos -->
        <div v-if="step === 1" class="front-door">
          <div
            class="composer-sheet"
            :class="{ dragover: isDragOver }"
            @dragover.prevent="isDragOver = true"
            @dragleave="isDragOver = false"
            @drop.prevent="handleFileSelect"
          >
            <label for="town-goal-input" class="sr-only">
              {{ lang === 'ja' ? '作りたいアプリの内容' : 'What does your town need?' }}
            </label>
            <textarea
              id="town-goal-input"
              v-model="promptText"
              rows="2"
              class="composer-textarea"
              :placeholder="lang === 'ja'
                ? '例：公園の水やり当番をスマホで管理したい'
                : 'e.g., I need something to water my city\'s plants…'"
              @keydown.meta.enter.prevent="proceedFromComposer"
              @keydown.ctrl.enter.prevent="proceedFromComposer"
            ></textarea>

            <div v-if="attachedFile" class="attached-chip">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <span>
                {{ attachedFile.stats.filename }} · {{ attachedFile.stats.totalRows }}{{ lang === 'ja' ? '件' : ' rows' }}
              </span>
              <span v-if="attachedFile.blockedColumns?.length" class="chip-shield">
                {{ lang === 'ja' ? 'マイナンバー除外済' : 'My Number removed' }}
              </span>
              <button type="button" class="chip-remove" @click="attachedFile = null">×</button>
            </div>

            <div class="composer-footer">
              <label class="attach-trigger">
                <input type="file" accept=".xlsx,.xls,.csv" class="hidden-file" @change="handleFileSelect" />
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                </svg>
                <span>{{ lang === 'ja' ? 'Excel / CSV を添える（任意）' : 'Attach Excel / CSV (optional)' }}</span>
              </label>

              <button
                type="button"
                class="btn btn-primary"
                :disabled="busy || (!promptText.trim() && !attachedFile)"
                @click="proceedFromComposer"
              >
                <span v-if="busy">{{ busyLabel || (lang === 'ja' ? '準備中…' : 'Working…') }}</span>
                <span v-else>{{ lang === 'ja' ? 'いっしょに作る' : 'Build Together' }} →</span>
              </button>
            </div>
          </div>

          <p class="privacy-whisper">
            {{ lang === 'ja'
              ? `住民の氏名や電話番号は書かずに、やりたいことだけ伝えてください。データはすべてこのパソコン（${town.nameJa}役場）の中に残ります。`
              : `Describe your workflow — no need to type real resident names or numbers. All ${town.nameEn} data stays locally on this computer.` }}
          </p>

          <!-- 6 GBrain-Matched Town Proposals with Bespoke Municipal App Logos -->
          <div class="proposals-section">
            <div class="section-head">
              <h2 class="section-title">
                {{ lang === 'ja' ? `${town.nameJa}でよくあるアイデアから始める` : `Start from an idea for ${town.nameEn}` }}
              </h2>
              <span class="section-note">
                {{ lang === 'ja' ? '選ぶだけですぐ組み立てを始められます' : 'Pick any card to start together' }}
              </span>
            </div>

            <div class="proposal-grid">
              <button
                v-for="p in proposals"
                :key="p.id"
                type="button"
                class="proposal-card"
                :disabled="busy"
                @click="startFromProposal(p)"
              >
                <img
                  :src="p.logoUrl || '/mascots/sakuragawa-crest.png'"
                  :alt="lang === 'ja' ? p.titleJa : p.titleEn"
                  class="prop-logo"
                />
                <div class="prop-body">
                  <div class="prop-top">
                    <span class="prop-title">{{ lang === 'ja' ? p.titleJa : p.titleEn }}</span>
                    <span class="prop-tag">
                      {{ p.mode === 'excel'
                        ? (lang === 'ja' ? 'Excel付' : 'Sheet')
                        : (lang === 'ja' ? 'すぐ作成' : 'Prompt') }}
                    </span>
                  </div>
                  <p class="prop-desc">{{ lang === 'ja' ? p.subtitleJa : p.subtitleEn }}</p>
                </div>
              </button>
            </div>

            <div v-if="allPlaybooks.length" class="more-ideas-wrap">
              <button type="button" class="text-toggle-btn" @click="showAllPlaybooks = !showAllPlaybooks">
                {{ showAllPlaybooks
                  ? (lang === 'ja' ? '閉じる' : 'Hide full list')
                  : (lang === 'ja' ? `すべての町役場テンプレートを見る（${allPlaybooks.length}件）` : `Browse all ${allPlaybooks.length} town templates`) }}
                <span>{{ showAllPlaybooks ? '↑' : '↓' }}</span>
              </button>

              <div v-if="showAllPlaybooks" class="playbook-drawer">
                <button
                  v-for="pb in allPlaybooks"
                  :key="pb.slug"
                  type="button"
                  class="playbook-row"
                  :disabled="busy"
                  @click="startFromPlaybook(pb)"
                >
                  <span class="pb-title">{{ pb.title }}</span>
                  <span class="pb-action">{{ lang === 'ja' ? 'これを作る →' : 'Start →' }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- STEP 2: Review Draft, 3 Questions & Bespoke App Logo / Design Pass -->
        <div v-else-if="step === 2" class="work-step">
          <div v-if="attachedFile?.blockedColumns?.length" class="shield-notice">
            <div class="shield-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <polyline points="9 12 11 14 15 10" />
              </svg>
            </div>
            <div>
              <p class="shield-title">
                {{ lang === 'ja'
                  ? `マイナンバー ${attachedFile.blockedColumns[0].validCheckDigitCount}件をこのパソコンの中で安全に除外しました`
                  : `Safely removed ${attachedFile.blockedColumns[0].validCheckDigitCount} My Numbers locally on this computer` }}
              </p>
              <p class="shield-sub">
                {{ lang === 'ja'
                  ? '和暦の日付や同上マークも自動で読みやすく整えました。'
                  : 'Japanese era dates and ditto marks were also cleaned automatically.' }}
              </p>
            </div>
          </div>

          <!-- Starter Sheet Preview -->
          <div class="surface-card step-card">
            <div class="card-head-row">
              <div>
                <p class="eyebrow">
                  {{ ideateDraft
                    ? (lang === 'ja' ? 'まちばこが用意したたたき台' : 'Starter draft sketched together')
                    : (attachedFile?.stats?.filename || (lang === 'ja' ? '読み込んだ名簿' : 'Cleaned spreadsheet')) }}
                </p>
                <h2 class="card-title">
                  {{ ideateDraft
                    ? (lang === 'ja' ? ideateDraft.titleJa : ideateDraft.titleEn)
                    : (lang === 'ja'
                      ? (attachedFile?.sampleMeta?.titleJa?.replace(/（.*）/, '') || attachedFile?.stats?.filename || '')
                      : (attachedFile?.sampleMeta?.titleEn || attachedFile?.stats?.filename || '')) }}
                </h2>
              </div>
              <span class="quiet-pill tabular">
                {{ ideateDraft
                  ? (lang === 'ja'
                    ? `全${ideateDraft.previewRows?.length || 0}件（先頭4件を表示）`
                    : `${ideateDraft.previewRows?.length || 0} rows (first 4 shown)`)
                  : (lang === 'ja'
                    ? `全${attachedFile?.stats?.totalRows || 0}件（先頭4件を表示）`
                    : `${attachedFile?.stats?.totalRows || 0} total rows (first 4 shown)`) }}
              </span>
            </div>

            <!-- Generated Purpose-Built UI Architecture Strip -->
            <div v-if="ideateDraft?.ui" class="ui-blueprint-strip">
              <span class="ui-bp-badge">{{ appTypeBadgeLabel(ideateDraft.ui) }}</span>
              <span v-if="ideateDraft.ui.dateTrackerField" class="ui-bp-chip">
                {{ lang === 'ja' ? `経過日数メーター（${ideateDraft.ui.dateTrackerLabelJa || '最終日'}）` : 'Days-elapsed care meter' }}
              </span>
              <span v-if="ideateDraft.ui.showDistrictBoard !== false" class="ui-bp-chip">
                {{ lang === 'ja' ? '地区別進捗ボード' : 'Neighborhood progress board' }}
              </span>
              <span v-if="ideateDraft.ui.quickActionLabelJa" class="ui-bp-chip">
                {{ lang === 'ja' ? `1タップ「${ideateDraft.ui.quickActionLabelJa}」` : `1-tap "${ideateDraft.ui.quickActionLabelEn || 'Log'}"` }}
              </span>
            </div>

            <div class="clean-table-wrap">
              <table class="clean-table">
                <thead>
                  <tr>
                    <th v-for="col in (ideateDraft?.columns || attachedFile?.columns || []).slice(0, 5)" :key="col.slug">
                      {{ col.label }}
                      <span v-if="col.pii && col.pii !== 'none'" class="lock-dot">
                        {{ lang === 'ja' ? '保護' : 'Private' }}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, idx) in (ideateDraft?.previewRows || attachedFile?.previewRows || []).slice(0, 4)" :key="idx">
                    <td v-for="col in (ideateDraft?.columns || attachedFile?.columns || []).slice(0, 5)" :key="col.slug">
                      {{ row[col.slug] || '—' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="table-legend">
              {{ lang === 'ja'
                ? '※「保護」のついた列は、公開画面では自動的に伏せ字になり職員PINでのみ確認できます。'
                : '* Columns marked Private are automatically masked in public view and visible only with Staff PIN.' }}
            </p>
          </div>

          <!-- 3 Plain Questions -->
          <div v-if="questionsData?.questions?.length" class="questions-stack">
            <div v-for="q in questionsData.questions" :key="q.id" class="surface-card q-card">
              <h3 class="q-title">{{ lang === 'ja' ? q.titleJa : q.titleEn }}</h3>
              <div class="choice-list">
                <button
                  v-for="opt in q.options"
                  :key="opt.id"
                  type="button"
                  class="choice-row"
                  :class="{ selected: (selectedAnswers[q.id] || []).includes(opt.id) }"
                  @click="toggleAnswer(q.id, opt.id)"
                >
                  <span class="choice-box" aria-hidden="true">
                    <svg v-if="(selectedAnswers[q.id] || []).includes(opt.id)" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span>{{ lang === 'ja' ? opt.labelJa : opt.labelEn }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="action-bar">
            <button type="button" class="btn btn-secondary" @click="resetWizard">
              {{ lang === 'ja' ? '最初からやり直す' : 'Start over' }}
            </button>
            <button type="button" class="btn btn-primary" :disabled="busy" @click="generateDesignProposals">
              <span>{{ lang === 'ja' ? '回答をもとにロゴと画面案を見る' : 'See 3 Logos & 3 App Concepts' }} →</span>
            </button>
          </div>
        </div>

        <!-- STEP 3: "Now I see your needs better!" — 3 AI-Generated Logos (GPT Image + Gemini) & 3 Visual App Proposals -->
        <div v-else-if="step === 3" class="work-step">
          <div v-if="loadingProposals" class="surface-card generating-stage">
            <img src="/mascots/machibako-working.png" alt="Machibako designing" class="gen-mascot-img" />
            <h2 class="card-title">
              {{ lang === 'ja' ? '回答をもとに3つのロゴ案と3つの画面デザインを作成中です…' : 'Generating 3 custom AI logos and 3 visual app concepts…' }}
            </h2>
            <p class="gen-sub">
              {{ lang === 'ja'
                ? 'Gemini Image / GPT Image で専用アイコンを描画しながら、現場向けの画面レイアウトを組み立てています（約10秒）。'
                : 'Parallel image & UX synthesis via Gemini Image + OpenAI GPT Image (zero resident data sent).' }}
            </p>
            <div class="gen-skeleton-row">
              <div class="gen-skel-box"></div>
              <div class="gen-skel-box"></div>
              <div class="gen-skel-box"></div>
            </div>
          </div>

          <template v-else-if="proposalsData">
            <!-- 3A: Choose 1 of 3 Bespoke AI-Generated Logos -->
            <div class="surface-card step-card">
              <div class="card-head-row">
                <div>
                  <p class="eyebrow">{{ lang === 'ja' ? '提案 1 / 2 · アプリアイコン案（AI同時生成）' : 'Proposal 1 / 2 · Choose 1 of 3 AI-Generated Logos' }}</p>
                  <h2 class="card-title">{{ lang === 'ja' ? 'スマホのホーム画面に並ぶロゴを1つえらぶ' : 'Pick your favorite bespoke app logo' }}</h2>
                </div>
                <div class="ai-logo-actions">
                  <button type="button" class="btn btn-secondary btn-sm ai-logo-btn" :disabled="loadingProposals" @click="generateDesignProposals">
                    ✨ {{ lang === 'ja' ? '3案を描き直す' : 'Regenerate 3 Logos' }}
                  </button>
                  <label class="btn btn-ghost btn-sm" style="cursor: pointer">
                    <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden-file" @change="(e) => { selectedLogoId = 'custom'; handleLogoUpload(e, 'draft'); }" />
                    + {{ lang === 'ja' ? '独自画像を登録' : 'Upload' }}
                  </label>
                </div>
              </div>

              <div class="logo-proposals-grid">
                <button
                  v-for="lg in proposalsData.logos"
                  :key="lg.id"
                  type="button"
                  class="logo-proposal-card"
                  :class="{ selected: selectedLogoId === lg.id }"
                  @click="selectProposedLogo(lg)"
                >
                  <div class="logo-prop-img-wrap">
                    <img :src="lg.logoBase64" :alt="lg.styleJa" class="logo-prop-img" />
                    <span v-if="selectedLogoId === lg.id" class="selected-check-badge">✓</span>
                  </div>
                  <strong class="logo-prop-title">{{ lang === 'ja' ? lg.styleJa : lg.styleEn }}</strong>
                  <span class="logo-prop-provider mono">{{ lg.provider }}</span>
                </button>
              </div>
            </div>

            <!-- 3B: Choose 1 of 3 Tailored Visual App UI Proposals (with Live Miniature App Mockups!) -->
            <div class="surface-card step-card">
              <div class="card-head-row">
                <div>
                  <p class="eyebrow">{{ lang === 'ja' ? '提案 2 / 2 · 専用アプリ画面デザイン案' : 'Proposal 2 / 2 · Choose 1 of 3 Tailored App Visuals' }}</p>
                  <h2 class="card-title">{{ lang === 'ja' ? '現場での使い方にいちばん合う画面を1つえらぶ' : 'Pick the visual layout that best fits your staff' }}</h2>
                </div>
                <span class="quiet-pill">{{ lang === 'ja' ? '選んだ画面がそのまま実アプリになります' : 'Compiles directly into live PWA' }}</span>
              </div>

              <div class="visual-proposals-grid">
                <button
                  v-for="v in proposalsData.visuals"
                  :key="v.id"
                  type="button"
                  class="visual-proposal-card"
                  :class="{ selected: selectedVisualId === v.id }"
                  @click="selectProposedVisual(v)"
                >
                  <!-- Distinct Architectural Miniature Preview (Each proposal has a DIFFERENT screen structure!) -->
                  <div
                    class="mini-app-screen"
                    :class="`arch-${v.layoutArchitecture || v.previewStyle || 'split-command'}`"
                    :style="{ borderColor: selectedVisualId === v.id ? v.accentColor : 'var(--border)' }"
                  >
                    <!-- Architecture 1: Interactive Dark Radar Map -->
                    <template v-if="(v.layoutArchitecture || v.previewStyle) === 'interactive-map'">
                      <div class="mini-dark-bar">
                        <img :src="draftLogoUrl" alt="" class="mini-screen-logo" />
                        <span class="mini-dark-title"></span>
                        <span class="mini-pulse-pill">LIVE</span>
                      </div>
                      <div class="mini-radar-split">
                        <div class="mini-radar-canvas">
                          <span class="radar-ring r1"></span>
                          <span class="radar-ring r2"></span>
                          <span class="radar-pin p1"></span>
                          <span class="radar-pin p2"></span>
                          <span class="radar-pin p3 safe"></span>
                        </div>
                        <div class="mini-radar-feed">
                          <span class="mini-dark-card urgent"></span>
                          <span class="mini-dark-card"></span>
                          <span class="mini-dark-card"></span>
                        </div>
                      </div>
                    </template>

                    <!-- Architecture 2: Botanical Moisture Rings -->
                    <template v-else-if="(v.layoutArchitecture || v.previewStyle) === 'botanical-rings'">
                      <div class="mini-bot-bar">
                        <img :src="draftLogoUrl" alt="" class="mini-screen-logo" />
                        <span class="mini-bot-pill">💧 潤いリング</span>
                      </div>
                      <div class="mini-rings-grid">
                        <div class="mini-ring-tile">
                          <span class="mini-svg-ring high"></span>
                          <span class="mini-ring-btn"></span>
                        </div>
                        <div class="mini-ring-tile">
                          <span class="mini-svg-ring low"></span>
                          <span class="mini-ring-btn warn"></span>
                        </div>
                      </div>
                    </template>

                    <!-- Architecture 3: 2-Pane Disaster Command Console -->
                    <template v-else-if="(v.layoutArchitecture || v.previewStyle) === 'split-command'">
                      <div class="mini-navy-bar">
                        <img :src="draftLogoUrl" alt="" class="mini-screen-logo" />
                        <span class="mini-navy-chip">75歳+</span>
                      </div>
                      <div class="mini-split-body">
                        <div class="mini-rail">
                          <span class="mini-rail-bar" style="width: 85%"></span>
                          <span class="mini-rail-bar warn" style="width: 55%"></span>
                          <span class="mini-rail-bar" style="width: 72%"></span>
                        </div>
                        <div class="mini-deck">
                          <span class="mini-deck-card urgent"></span>
                          <span class="mini-deck-card"></span>
                        </div>
                      </div>
                    </template>

                    <!-- Architecture 4: Time-Slot Schedule Grid -->
                    <template v-else-if="(v.layoutArchitecture || v.previewStyle) === 'schedule-grid'">
                      <div class="mini-screen-bar">
                        <img :src="draftLogoUrl" alt="" class="mini-screen-logo" />
                        <span class="mini-sched-badge">空き枠グリッド</span>
                      </div>
                      <div class="mini-lanes">
                        <div class="mini-lane"><span class="slot open"></span><span class="slot busy"></span><span class="slot open"></span></div>
                        <div class="mini-lane"><span class="slot busy"></span><span class="slot open"></span><span class="slot open"></span></div>
                        <div class="mini-lane"><span class="slot open"></span><span class="slot open"></span><span class="slot busy"></span></div>
                      </div>
                    </template>

                    <!-- Architecture 5: Field Photo Work-Order Kanban -->
                    <template v-else-if="(v.layoutArchitecture || v.previewStyle) === 'photo-dispatch'">
                      <div class="mini-charcoal-bar">
                        <img :src="draftLogoUrl" alt="" class="mini-screen-logo" />
                        <span class="mini-amber-dot"></span>
                      </div>
                      <div class="mini-kanban-cols">
                        <div class="mini-kcol"><span class="mini-photo-box"></span><span class="mini-kline"></span></div>
                        <div class="mini-kcol"><span class="mini-photo-box alt"></span><span class="mini-kline"></span></div>
                        <div class="mini-kcol"><span class="mini-photo-box ok"></span><span class="mini-kline"></span></div>
                      </div>
                    </template>

                    <!-- Architecture 6: Urgent Alert Timeline Stream -->
                    <template v-else>
                      <div class="mini-crimson-bar">
                        <img :src="draftLogoUrl" alt="" class="mini-screen-logo" />
                        <span class="mini-crimson-tag">速報タイムライン</span>
                      </div>
                      <div class="mini-timeline-list">
                        <div class="mini-tl-row"><i class="tl-dot red"></i><span class="mini-tl-card"></span></div>
                        <div class="mini-tl-row"><i class="tl-dot amber"></i><span class="mini-tl-card"></span></div>
                        <div class="mini-tl-row"><i class="tl-dot green"></i><span class="mini-tl-card"></span></div>
                      </div>
                    </template>
                  </div>

                  <div class="visual-prop-meta">
                    <div class="visual-prop-head">
                      <strong>{{ lang === 'ja' ? v.nameJa : v.nameEn }}</strong>
                      <span class="accent-dot" :style="{ background: v.accentColor }"></span>
                    </div>
                    <p class="visual-prop-desc">{{ lang === 'ja' ? v.taglineJa : v.taglineEn }}</p>
                    <ul class="visual-prop-features">
                      <li v-for="(ft, fi) in (lang === 'ja' ? v.featuresJa : v.featuresEn)" :key="fi">✓ {{ ft }}</li>
                    </ul>
                  </div>
                </button>
              </div>
            </div>

            <div class="action-bar">
              <button type="button" class="btn btn-secondary" @click="step = 2">
                ← {{ lang === 'ja' ? '質問にもどる' : 'Back to Questions' }}
              </button>
              <button type="button" class="btn btn-primary" :disabled="busy" @click="buildAndCheckSafety">
                <span>{{ lang === 'ja' ? 'このロゴと画面でアプリを作る' : 'Generate App with This Design' }} →</span>
              </button>
            </div>
          </template>
        </div>

        <!-- STEP 4: "Wait, I'm generating the app…" -> 6-Point Safety Check & Paper Ringi -->
        <div v-else-if="step === 4 && buildingApp" class="surface-card generating-stage">
          <img src="/mascots/machibako-working.png" alt="Machibako building app" class="gen-mascot-img" />
          <h2 class="card-title">{{ lang === 'ja' ? 'いま専用アプリを生成していますばこ…' : 'Wait a moment — generating your app…' }}</h2>
          <ol class="build-progress-list">
            <li :class="{ done: buildStage >= 1 }">{{ lang === 'ja' ? '1. このパソコン内に専用SQLiteデータベース＆プライバシー保護APIを作成' : '1. Provisioning local SQLite database & privacy API' }}</li>
            <li :class="{ done: buildStage >= 2 }">{{ lang === 'ja' ? '2. 選んだ画面設計をもとに専用UIコード（HTML/CSS/SVG/JS）をAIが新規書き起こし・構文検証中（約10秒）' : '2. AI writing & validating bespoke standalone app UI code (~10s)' }}</li>
            <li :class="{ done: buildStage >= 3 }">{{ lang === 'ja' ? '3. 公開前の6項目セキュリティテストを実機実行' : '3. Running 6 live HTTP & disk security probes' }}</li>
          </ol>
        </div>

        <div v-else-if="step === 4 && provisioned" class="work-step">
          <div v-if="customUiBuildInfo?.ok" class="surface-card bespoke-built-banner">
            <span class="bespoke-pill">✨ {{ lang === 'ja' ? '専用UIコード新規生成済' : 'Bespoke UI Generated' }}</span>
            <span>
              {{ lang === 'ja'
                ? `${customUiBuildInfo.provider} が「${customUiBuildInfo.architectureLabelJa || customUiBuildInfo.architecture}」の専用UI（${customUiBuildInfo.lines}行）を生成し、構文検証を通過しました。`
                : `${customUiBuildInfo.provider} compiled a ${customUiBuildInfo.lines}-line bespoke ${customUiBuildInfo.architecture} UI.` }}
            </span>
          </div>
          <div class="surface-card step-card">
            <div class="card-head-row">
              <div>
                <p class="eyebrow">{{ lang === 'ja' ? '公開まえの安心チェック' : 'Pre-launch safety check' }}</p>
                <h2 class="card-title">
                  {{ activeProbeReport?.allPassed
                    ? (lang === 'ja' ? '6つの安全項目をすべてクリアしました' : 'All 6 safety checks passed')
                    : (lang === 'ja' ? '公開まえに保護設定を強化しましょう' : 'Tighten privacy before publishing') }}
                </h2>
              </div>
              <span class="quiet-pill" :class="activeProbeReport?.allPassed ? 'success' : 'danger'">
                {{ activeProbeReport?.passedCount || 0 }} / {{ activeProbeReport?.totalCount || 6 }}
              </span>
            </div>

            <ul class="safety-list">
              <li v-for="probe in (activeProbeReport?.probes || [])" :key="probe.id" class="safety-item">
                <span class="safety-mark" :class="probe.pass ? 'ok' : 'fail'" aria-hidden="true">
                  <svg v-if="probe.pass" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                    <line x1="12" y1="8" x2="12" y2="12" /><circle cx="12" cy="16" r="0.8" fill="currentColor" />
                  </svg>
                </span>
                <span class="safety-text">{{ friendlyProbeTitle(probe) }}</span>
                <span class="safety-state" :class="probe.pass ? 'ok' : 'fail'">
                  {{ probe.pass ? (lang === 'ja' ? '確認済' : 'Protected') : (lang === 'ja' ? '要修正' : 'Needs fix') }}
                </span>
              </li>
            </ul>

            <div v-if="activeProbeReport && !activeProbeReport.allPassed" class="harden-cta-row">
              <button type="button" class="btn btn-primary" :disabled="busy" @click="fixSafetyIssues">
                <span v-if="busy">{{ busyLabel }}</span>
                <span v-else>{{ lang === 'ja' ? 'まちばこに自動で直してもらう' : 'Fix Safety Issues Together' }}</span>
              </button>
            </div>

            <details class="tech-disclosure">
              <summary>{{ lang === 'ja' ? '技術的な検証ログを見る' : 'View technical verification log' }}</summary>
              <div class="tech-log-list">
                <div v-for="p in (activeProbeReport?.probes || [])" :key="p.id" class="tech-log-row">
                  <div class="tech-log-top">
                    <span class="mono">{{ p.id }}</span>
                    <span class="mono">HTTP {{ p.httpStatus }} · {{ p.pass ? 'PASS' : 'FAIL' }}</span>
                  </div>
                  <code class="tech-cmd">{{ p.command }}</code>
                  <p class="tech-detail">{{ p.detail }}</p>
                </div>
              </div>
            </details>
          </div>

          <div class="ringi-paper" :class="{ locked: !activeProbeReport?.allPassed }">
            <div class="ringi-top">
              <div class="ringi-title-group">
                <img :src="provisioned.spec?.branding?.logoUrl || draftLogoUrl" alt="App Logo" class="ringi-app-logo" />
                <div>
                  <p class="eyebrow">{{ lang === 'ja' ? '回覧・決裁書（稟議ゲート）' : 'Town Hall Approval Sheet (Ringi)' }}</p>
                  <h2 class="card-title">{{ lang === 'ja' ? provisioned.spec.titleJa : provisioned.spec.titleEn }}</h2>
                </div>
              </div>
              <RingiStamp
                :stamped="stampedLive"
                :approver="approverName"
                :qa-label="activeProbeReport?.allPassed ? '6/6合格' : '未完了'"
              />
            </div>

            <dl class="ringi-meta-grid">
              <div>
                <dt>{{ lang === 'ja' ? '担当課' : 'Department' }}</dt>
                <dd>{{ lang === 'ja' ? provisioned.spec.departmentJa : provisioned.spec.departmentEn }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '保管先' : 'Storage' }}</dt>
                <dd>{{ lang === 'ja' ? `${town.nameJa}役場 このパソコン内` : `${town.nameEn} Hall (this local computer)` }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '初期データ' : 'Starter records' }}</dt>
                <dd class="tabular">{{ provisioned.summary.rowCount }}{{ lang === 'ja' ? '件' : ' rows' }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '安全チェック' : 'Safety check' }}</dt>
                <dd>{{ activeProbeReport?.allPassed ? (lang === 'ja' ? '全6項目 合格' : 'All 6 passed') : (lang === 'ja' ? '修正待ち' : 'Pending fix') }}</dd>
              </div>
            </dl>

            <div class="ringi-controls no-print">
              <div class="ringi-inputs">
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '決裁者' : 'Approver' }}</span>
                  <input v-model="approverName" type="text" class="field-input" />
                </label>
                <label v-if="currentUser?.role !== 'manager'" class="mini-field pin-field">
                  <span>{{ lang === 'ja' ? '課長決裁PIN' : 'Manager PIN' }}</span>
                  <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" placeholder="4桁PIN" class="field-input tabular" />
                </label>
                <div v-else class="mgr-auth-badge">
                  {{ lang === 'ja' ? `課長ログイン中（${currentUser.nameJa}）` : `Signed in as Manager (${currentUser.nameEn})` }}
                </div>
              </div>

              <button
                type="button"
                class="btn btn-hanko"
                :disabled="busy || !activeProbeReport?.allPassed || stampedLive"
                @click="approveAndPublish"
              >
                <span v-if="busy">{{ busyLabel }}</span>
                <span v-else-if="stampedLive">{{ lang === 'ja' ? '承認しました' : 'Approved' }}</span>
                <span v-else>{{ lang === 'ja' ? '承認印を押して公開する' : 'Stamp & Publish App' }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- STEP 5: Ready on Phone & Desktop ("It's ready!!") -->
        <div v-else-if="step === 5 && provisioned" class="ready-split">
          <div class="surface-card ready-card">
            <div class="ready-header-row">
              <img :src="provisioned.spec?.branding?.logoUrl || draftLogoUrl" alt="App Logo" class="ready-app-logo" />
              <div>
                <span class="quiet-pill brand">{{ lang === 'ja' ? '公開中' : 'Live on this computer' }}</span>
                <h2 class="ready-title">{{ lang === 'ja' ? provisioned.spec.titleJa : provisioned.spec.titleEn }}</h2>
                <p class="ready-dept">
                  {{ lang === 'ja' ? provisioned.spec.departmentJa : provisioned.spec.departmentEn }}
                  · {{ provisioned.summary.rowCount }}{{ lang === 'ja' ? '件' : ' records' }}
                </p>
              </div>
            </div>

            <div class="qr-share-box">
              <img :src="`/api/apps/${provisioned.summary.slug}/qr`" alt="App QR Code" class="qr-img" />
              <div class="qr-copy">
                <p class="qr-label">{{ lang === 'ja' ? 'スマホで読み取ってホーム画面に追加' : 'Scan on any staff phone to install' }}</p>
                <div class="url-copy-row">
                  <a :href="`/a/${provisioned.summary.slug}`" target="_blank" rel="noopener" class="app-link-mono mono">
                    {{ appUrl(provisioned.summary.slug) }}
                  </a>
                  <button type="button" class="copy-pill-btn" @click="copyAppUrl(provisioned.summary.slug)">
                    {{ copiedSlug === provisioned.summary.slug
                      ? (lang === 'ja' ? 'コピー済 ✓' : 'Copied ✓')
                      : (lang === 'ja' ? 'URLコピー' : 'Copy URL') }}
                  </button>
                </div>
                <p class="pin-hint">
                  {{ lang === 'ja'
                    ? 'ログイン中の職員アカウント、または担当課の職員PINで詳細を確認できます。'
                    : 'Signed-in town staff unlock automatically; field phones can also use their division PIN.' }}
                </p>
              </div>
            </div>

            <div class="ready-actions">
              <a :href="`/a/${provisioned.summary.slug}`" target="_blank" rel="noopener" class="btn btn-primary">
                {{ lang === 'ja' ? 'アプリを開く' : 'Open App' }} ↗
              </a>
              <button type="button" class="btn btn-secondary" @click="openInstallSheet(provisioned.summary)">
                {{ lang === 'ja' ? 'ホーム画面に追加' : 'Install App' }}
              </button>
              <button type="button" class="btn btn-ghost" @click="goToYourApps(provisioned.summary.slug)">
                {{ lang === 'ja' ? 'あなたのアプリ一覧へ' : 'Your Apps' }}
              </button>
            </div>

            <p class="gbrain-loop-note">
              {{ lang === 'ja'
                ? '自治体ナレッジ（GBrain）に自動記録済 — この設計と安全ルールは次回のアプリ作成に活かされます。'
                : 'Recorded in Municipal Knowledge (GBrain) — approved patterns automatically inform future town apps.' }}
            </p>
          </div>

          <div class="phone-preview-col">
            <p class="phone-caption">{{ lang === 'ja' ? 'スマホ画面プレビュー（実機と同じ動作）' : 'Live phone preview' }}</p>
            <div class="phone-bezel">
              <iframe
                :key="`${provisioned.summary.slug}-${phoneFrameKey}`"
                :src="`/a/${provisioned.summary.slug}`"
                title="Live Town App Preview"
                class="phone-iframe"
              ></iframe>
            </div>
          </div>
        </div>
      </section>

      <!-- ========================================================= -->
      <!-- TAB 2: YOUR APPS (Master-Detail with Bespoke Logos, Home Install & Always-Visible Phone Preview!) -->
      <!-- ========================================================= -->
      <section v-else-if="activeTab === 'apps'" class="apps-workspace">
        <div class="town-banner">
          <div class="town-banner-left">
            <img :src="town.crestUrl || '/mascots/sakuragawa-crest.png'" :alt="town.nameJa" class="town-crest-lg" />
            <div>
              <h1 class="town-heading">
                {{ lang === 'ja' ? `${town.nameJa}のアプリ` : `${town.nameEn} Apps` }}
              </h1>
              <p class="town-subline">
                {{ lang === 'ja'
                  ? `${town.prefectureJa}${town.nameJa}（人口 ${Number(town.population || 0).toLocaleString()}人）· このパソコン内で稼働中`
                  : `${town.prefectureEn} · Pop. ${Number(town.population || 0).toLocaleString()} · Running on this local computer` }}
              </p>
            </div>
          </div>
          <div class="banner-actions">
            <button type="button" class="btn btn-secondary btn-sm" :disabled="fleetAuditBusy" @click="runFleetAudit">
              {{ fleetAuditBusy
                ? (lang === 'ja' ? '全アプリを安全点検中…' : 'Auditing all apps…')
                : (lang === 'ja' ? '全アプリ一括安全点検' : 'Audit All Apps') }}
            </button>
            <button type="button" class="btn btn-primary btn-sm" @click="activeTab = 'start'; resetWizard()">
              + {{ lang === 'ja' ? '新しく作る' : 'New App' }}
            </button>
          </div>
        </div>

        <!-- Fleet-Wide Software Factory Security Posture Strip -->
        <div v-if="fleetAuditResult" class="fleet-audit-banner" :class="fleetAuditResult.allPassed ? 'ok' : 'warn'">
          <div class="fleet-audit-top">
            <div class="fleet-audit-headline">
              <strong>
                {{ fleetAuditResult.allPassed
                  ? (lang === 'ja'
                    ? `✓ 全${fleetAuditResult.totalApps}アプリ · ${fleetAuditResult.passedProbes}/${fleetAuditResult.totalProbes} 安全検証合格 · SQLite整合性 OK`
                    : `✓ All ${fleetAuditResult.totalApps} apps passed (${fleetAuditResult.passedProbes}/${fleetAuditResult.totalProbes} probes · SQLite OK)`)
                  : (lang === 'ja'
                    ? `要確認：${fleetAuditResult.passedApps}/${fleetAuditResult.totalApps} アプリ合格（${fleetAuditResult.passedProbes}/${fleetAuditResult.totalProbes} 検証）`
                    : `Attention: ${fleetAuditResult.passedApps}/${fleetAuditResult.totalApps} apps passed`) }}
              </strong>
              <span class="fleet-audit-sub">
                {{ lang === 'ja' ? '住民データの外部送信 0件 · リアルタイムHTTP＆DB走査済' : '0 resident rows sent externally · Live HTTP & SQLite verified' }}
              </span>
            </div>
            <button type="button" class="strip-close" @click="fleetAuditResult = null">×</button>
          </div>
          <div class="fleet-audit-chips">
            <button
              v-for="r in fleetAuditResult.results"
              :key="r.slug"
              type="button"
              class="fleet-chip"
              :class="r.allPassed && r.dbIntegrity?.ok ? 'ok' : 'fail'"
              @click="selectAppForManage(r.slug)"
            >
              <span>{{ lang === 'ja' ? r.titleJa : r.titleEn }}</span>
              <strong class="tabular">{{ r.passedCount }}/{{ r.totalCount }} · DB {{ r.dbIntegrity?.ok ? 'OK' : 'NG' }}</strong>
            </button>
          </div>
        </div>

        <!-- Always-visible 2-Column Layout: Left = Compact App Selector + Focused Management; Right = Sticky Live Phone Preview! -->
        <div class="apps-master-detail">
          <div class="apps-left-col">
            <div class="apps-selector-list" role="listbox" :aria-label="lang === 'ja' ? '町のアプリ一覧' : 'Town Apps'">
              <div
                v-for="app in apps"
                :key="app.slug"
                class="surface-card app-list-row"
                :class="{ active: selectedAppSlug === app.slug }"
                role="option"
                :aria-selected="selectedAppSlug === app.slug"
                tabindex="0"
                @click="selectAppForManage(app.slug)"
                @keydown.enter.prevent="selectAppForManage(app.slug)"
              >
                <img
                  :src="app.branding?.logoUrl || '/mascots/sakuragawa-crest.png'"
                  :alt="app.titleJa"
                  class="app-row-logo"
                />
                <div class="app-row-body">
                  <div class="app-row-head">
                    <h2 class="app-row-title">{{ lang === 'ja' ? app.titleJa : app.titleEn }}</h2>
                    <div class="app-row-badges">
                      <span v-if="app.customUi?.enabled" class="bespoke-mini-pill">
                        {{ lang === 'ja' ? '✨ AI専用UI' : '✨ Bespoke AI' }}
                      </span>
                      <span v-if="app.lastAudit?.allPassed" class="audit-mini-pill tabular">
                        {{ app.lastAudit.passedCount }}/{{ app.lastAudit.totalCount }} {{ lang === 'ja' ? '安全' : 'Safe' }}
                      </span>
                      <span class="status-indicator" :class="app.status === 'live' ? 'live' : app.status === 'paused' ? 'paused' : 'draft'">
                        <i class="dot" aria-hidden="true"></i>
                        {{ app.status === 'live'
                          ? (lang === 'ja' ? '稼働中' : 'Live')
                          : app.status === 'paused'
                          ? (lang === 'ja' ? '一時停止中' : 'Paused')
                          : (lang === 'ja' ? '承認待ち' : 'Staging') }}
                      </span>
                    </div>
                  </div>
                  <div class="app-row-meta">
                    <span class="app-dept">{{ lang === 'ja' ? app.departmentJa : app.departmentEn }}</span>
                    <span class="quiet-pill tabular">{{ app.rowCount }}{{ lang === 'ja' ? '件' : ' items' }}</span>
                    <span
                      v-for="[label, count] in formatStatusPairs(app)"
                      :key="label"
                      class="quiet-pill tabular"
                      :class="statusPillTone(label)"
                    >
                      {{ label }} {{ count }}
                    </span>
                  </div>
                </div>
                <a
                  v-if="app.status === 'live'"
                  :href="`/a/${app.slug}`"
                  target="_blank"
                  rel="noopener"
                  class="row-open-link"
                  @click.stop
                >
                  {{ lang === 'ja' ? '開く' : 'Open' }} ↗
                </a>
              </div>
            </div>

            <!-- Selected App Controls: Share/Install, Logo & Design Editor, Day-2 Update, Recent Activity -->
            <div v-if="managedDetail?.spec" class="manage-stack">
              <div class="surface-card step-card">
                <div class="card-head-row">
                  <div class="detail-head-brand">
                    <img
                      :src="managedDetail.spec.branding?.logoUrl || '/mascots/sakuragawa-crest.png'"
                      :alt="managedDetail.spec.titleJa"
                      class="detail-logo"
                    />
                    <div>
                      <p class="eyebrow">{{ lang === 'ja' ? managedDetail.spec.departmentJa : managedDetail.spec.departmentEn }}</p>
                      <h2 class="card-title">{{ lang === 'ja' ? managedDetail.spec.titleJa : managedDetail.spec.titleEn }}</h2>
                    </div>
                  </div>
                  <div class="head-right-pills">
                    <span class="quiet-pill tabular">v{{ managedDetail.spec.version || 1 }}</span>
                    <button type="button" class="btn btn-secondary btn-sm" @click="showDesignEditor = !showDesignEditor">
                      {{ showDesignEditor
                        ? (lang === 'ja' ? 'デザインを閉じる' : 'Close Design')
                        : (lang === 'ja' ? 'ロゴ・デザイン変更' : 'Customize Logo') }}
                    </button>
                  </div>
                </div>

                <!-- Per-App Logo & Design Editor -->
                <div v-if="showDesignEditor" class="inline-design-panel">
                  <div class="design-block" style="margin-top: 0">
                    <div class="design-label-row">
                      <span class="design-label" style="margin-bottom: 0">{{ lang === 'ja' ? 'アプリアイコン' : 'App Logo' }}</span>
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm ai-logo-btn"
                        :disabled="generatingLogo"
                        @click="generateAiLogo('edit')"
                      >
                        {{ generatingLogo
                          ? (lang === 'ja' ? 'AIが専用ロゴを描画中…' : 'Generating…')
                          : (lang === 'ja' ? '✨ AIで専用ロゴを生成' : '✨ Generate AI Logo') }}
                      </button>
                    </div>
                    <div v-if="editBranding.logoBase64" class="ai-edit-preview">
                      <img :src="editBranding.logoBase64" alt="Generated Logo" class="preview-logo-img" />
                      <span>{{ lang === 'ja' ? '新しい専用ロゴが生成されました。「ロゴと配色を保存」で反映されます。' : 'New custom logo ready — click Save Logo & Design to apply.' }}</span>
                    </div>
                    <div class="logo-picker-row">
                      <button
                        v-for="lg in APP_LOGO_PRESETS"
                        :key="lg.id"
                        type="button"
                        class="logo-choice"
                        :class="{ selected: editBranding.logoUrl === lg.url && !editBranding.logoBase64 }"
                        @click="editBranding.logoUrl = lg.url; editBranding.logoBase64 = ''; editBranding.accentColor = lg.accent"
                      >
                        <img :src="lg.url" :alt="lg.labelJa" class="logo-thumb" />
                        <span>{{ lang === 'ja' ? lg.labelJa : lg.labelEn }}</span>
                      </button>
                      <label class="logo-choice upload-choice">
                        <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden-file" @change="(e) => handleLogoUpload(e, 'edit')" />
                        <span class="upload-plus">+</span>
                        <span>{{ lang === 'ja' ? '画像を登録' : 'Upload' }}</span>
                      </label>
                    </div>
                  </div>

                  <div class="design-block">
                    <span class="design-label">{{ lang === 'ja' ? 'テーマカラー' : 'Accent Color' }}</span>
                    <div class="accent-row">
                      <button
                        v-for="ac in ACCENT_SWATCHES"
                        :key="ac.hex"
                        type="button"
                        class="accent-pill"
                        :class="{ selected: editBranding.accentColor === ac.hex }"
                        @click="editBranding.accentColor = ac.hex"
                      >
                        <i class="accent-dot" :style="{ background: ac.hex }"></i>
                        <span>{{ lang === 'ja' ? ac.nameJa : ac.nameEn }}</span>
                      </button>
                    </div>
                  </div>

                  <div class="design-save-row">
                    <label v-if="currentUser?.role !== 'manager'" class="inline-pin">
                      <span>{{ lang === 'ja' ? '課長PIN' : 'Manager PIN' }}</span>
                      <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" placeholder="4桁PIN" class="field-input pin-sm tabular" />
                    </label>
                    <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="saveAppDesign">
                      {{ lang === 'ja' ? 'ロゴと配色を保存' : 'Save Logo & Design' }}
                    </button>
                    <span v-if="brandingSavedMsg" class="saved-msg">{{ brandingSavedMsg }}</span>
                  </div>

                  <!-- Bespoke AI UI Architecture Generator (Rewrites data/apps/<slug>/ui.html live!) -->
                  <div class="design-block bespoke-regen-box">
                    <div class="design-label-row">
                      <span class="design-label">
                        ✨ {{ lang === 'ja' ? 'アプリ専用UIコード（AIカスタム設計）' : 'Bespoke AI-Generated App UI' }}
                      </span>
                      <span v-if="managedDetail.spec.customUi?.enabled" class="bespoke-mini-pill">
                        {{ managedDetail.spec.customUi.architectureLabelJa || managedDetail.spec.customUi.architecture }} · {{ managedDetail.spec.customUi.provider }}
                      </span>
                    </div>
                    <div class="regen-controls-row">
                      <select v-model="selectedRegenArch" class="field-select regen-arch-select">
                        <option v-for="ar in UI_ARCHITECTURES" :key="ar.id" :value="ar.id">
                          {{ lang === 'ja' ? ar.labelJa : ar.labelEn }}
                        </option>
                      </select>
                      <input
                        v-model="regenDesignNote"
                        type="text"
                        class="field-input regen-note-input"
                        :placeholder="lang === 'ja' ? 'デザイン要望（任意：例 地図を大きく、色覚バリアフリー）' : 'Optional UI tweak note…'"
                      />
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm ai-logo-btn"
                        :disabled="regeneratingUi"
                        @click="regenerateBespokeUiForApp"
                      >
                        {{ regeneratingUi
                          ? (lang === 'ja' ? 'AIがUI生成中…' : 'Generating UI…')
                          : (lang === 'ja' ? '✨ 専用UIをAI生成' : '✨ Generate Bespoke UI') }}
                      </button>
                    </div>
                    <p v-if="regenUiMsg" class="saved-msg" style="margin: 4px 0 0">{{ regenUiMsg }}</p>
                  </div>
                </div>

                <div class="qr-share-box compact-qr">
                  <img :src="`/api/apps/${managedDetail.spec.slug}/qr`" alt="QR Code" class="qr-img-sm" />
                  <div class="qr-copy">
                    <div class="url-copy-row">
                      <a :href="`/a/${managedDetail.spec.slug}`" target="_blank" rel="noopener" class="app-link-mono mono">
                        {{ appUrl(managedDetail.spec.slug) }}
                      </a>
                      <button type="button" class="copy-pill-btn" @click="copyAppUrl(managedDetail.spec.slug)">
                        {{ copiedSlug === managedDetail.spec.slug
                          ? (lang === 'ja' ? 'コピー済 ✓' : 'Copied ✓')
                          : (lang === 'ja' ? 'URLコピー' : 'Copy') }}
                      </button>
                    </div>
                    <p class="pin-hint">
                      {{ lang === 'ja'
                        ? `このパソコン内に ${managedDetail.summary.rowCount}件をローカル保管中`
                        : `${managedDetail.summary.rowCount} records stored locally on this computer` }}
                    </p>
                    <div class="mini-action-row">
                      <a :href="`/a/${managedDetail.spec.slug}`" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
                        {{ lang === 'ja' ? '別タブで開く' : 'Open App' }} ↗
                      </a>
                      <button type="button" class="btn btn-secondary btn-sm" @click="openInstallSheet(managedDetail.summary)">
                        {{ lang === 'ja' ? 'ホーム画面に追加' : 'Install App' }}
                      </button>
                      <button type="button" class="btn btn-secondary btn-sm" @click="downloadCsv(managedDetail.spec.slug)">
                        {{ lang === 'ja' ? 'Excel用CSV' : 'Excel CSV' }}
                      </button>
                      <button type="button" class="btn btn-ghost btn-sm" @click="downloadBackup(managedDetail.spec.slug)">
                        {{ lang === 'ja' ? 'バックアップ' : 'Backup' }}
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Live Per-App Security Audit & Lifecycle Governance Bar (Day-N Software Factory Ops) -->
                <div class="ops-governance-bar">
                  <div class="ops-left">
                    <span class="ops-pill" :class="(appAuditReport?.allPassed ?? managedDetail.summary.lastAudit?.allPassed) ? 'ok' : ''">
                      {{ (appAuditReport?.allPassed ?? managedDetail.summary.lastAudit?.allPassed)
                        ? (lang === 'ja'
                          ? `✓ 安全診断 ${appAuditReport?.passedCount ?? managedDetail.summary.lastAudit?.passedCount ?? 6}/6 合格 · DB整合性OK`
                          : `✓ Verified ${appAuditReport?.passedCount ?? managedDetail.summary.lastAudit?.passedCount ?? 6}/6 · SQLite OK`)
                        : (lang === 'ja' ? 'いつでも6項目の安全診断を実行できます' : 'Run live 6-point security audit anytime') }}
                    </span>
                  </div>
                  <div class="ops-actions">
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      :disabled="appAuditBusy"
                      @click="runSingleAppAudit(managedDetail.spec.slug)"
                    >
                      {{ appAuditBusy
                        ? (lang === 'ja' ? '診断中…' : 'Auditing…')
                        : (lang === 'ja' ? '安全診断を再実行 (6項目)' : 'Re-run Security Audit') }}
                    </button>
                    <button
                      v-if="managedDetail.summary.status === 'live' || managedDetail.summary.status === 'paused'"
                      type="button"
                      class="btn btn-sm"
                      :class="managedDetail.summary.status === 'paused' ? 'btn-primary' : 'btn-ghost'"
                      :disabled="lifecycleBusy"
                      @click="toggleAppLifecycle(managedDetail.spec.slug, managedDetail.summary.status === 'paused' ? 'live' : 'paused')"
                    >
                      {{ managedDetail.summary.status === 'paused'
                        ? (lang === 'ja' ? '公開を再開' : 'Resume Live')
                        : (lang === 'ja' ? '一時停止' : 'Pause App') }}
                    </button>
                  </div>
                </div>

                <div v-if="lifecycleMsg" class="day2-ok" style="margin-top: 10px">{{ lifecycleMsg }}</div>

                <!-- Live Per-App 6-Point Security Audit Report (shown immediately after re-run) -->
                <div v-if="appAuditReport" class="inline-audit-report">
                  <div class="inline-audit-head">
                    <strong>
                      {{ lang === 'ja'
                        ? `リアルタイム安全診断結果（${appAuditReport.passedCount}/${appAuditReport.totalCount} 合格 · PRAGMA quick_check: ${appAuditReport.dbIntegrity?.ok ? 'OK' : 'NG'}）`
                        : `Live Security Audit (${appAuditReport.passedCount}/${appAuditReport.totalCount} passed · SQLite ${appAuditReport.dbIntegrity?.ok ? 'OK' : 'FAIL'})` }}
                    </strong>
                    <button type="button" class="strip-close" @click="appAuditReport = null">×</button>
                  </div>
                  <ul class="mini-probe-list">
                    <li v-for="p in appAuditReport.probes" :key="p.id" class="mini-probe-row">
                      <span class="mini-probe-mark" :class="p.pass ? 'ok' : 'fail'">{{ p.pass ? '✓' : '!' }}</span>
                      <span class="mini-probe-title">{{ friendlyProbeTitle(p) }}</span>
                      <span class="mono mini-probe-code">HTTP {{ p.httpStatus }}</span>
                    </li>
                  </ul>
                  <details class="tech-disclosure">
                    <summary>{{ lang === 'ja' ? '技術的な検証コマンド・証跡を見る' : 'View technical probe evidence' }}</summary>
                    <div class="tech-log-list">
                      <div v-for="p in appAuditReport.probes" :key="p.id" class="tech-log-row">
                        <div class="tech-log-top">
                          <span class="mono">{{ p.id }}</span>
                          <span class="mono">HTTP {{ p.httpStatus }} · {{ p.pass ? 'PASS' : 'FAIL' }}</span>
                        </div>
                        <code class="tech-cmd">{{ p.command }}</code>
                        <p class="tech-detail">{{ p.detail }}</p>
                      </div>
                    </div>
                  </details>
                </div>
              </div>

              <!-- Day-2 Plain-Language Update Card -->
              <div class="surface-card step-card">
                <p class="eyebrow">{{ lang === 'ja' ? 'まちばこに改善を頼む' : 'Ask Machibako for a change' }}</p>
                <h3 class="q-title">
                  {{ lang === 'ja' ? '項目の追加や変更を、いつもの言葉で伝えられます' : 'Add a field or adjust this app in plain words' }}
                </h3>

                <div class="day2-row">
                  <input
                    v-model="day2Request"
                    type="text"
                    class="field-input"
                    :placeholder="lang === 'ja'
                      ? '例：車椅子介助が必要かどうかの項目を追加して'
                      : 'e.g., Add a wheelchair assistance field'"
                    @keydown.enter.prevent="planDay2"
                  />
                  <button type="button" class="btn btn-primary btn-sm" :disabled="busy || !day2Request.trim()" @click="planDay2">
                    {{ lang === 'ja' ? '変更案を確認' : 'Preview Change' }}
                  </button>
                </div>

                <div v-if="day2Message" class="day2-ok">{{ day2Message }}</div>

                <div v-if="day2PlanResult?.plan" class="shadow-plan-box">
                  <p class="shadow-plan-title">
                    {{ lang === 'ja'
                      ? `追加する項目：「${day2PlanResult.plan.field?.label || day2PlanResult.shadowResult?.specDiff?.addedField?.label || '新項目'}」（v${day2PlanResult.shadowResult?.specDiff?.fromVersion || 1} → v${day2PlanResult.shadowResult?.specDiff?.toVersion || 2}）`
                      : `Field to add: "${day2PlanResult.plan.field?.label || day2PlanResult.shadowResult?.specDiff?.addedField?.label || 'New field'}" (v${day2PlanResult.shadowResult?.specDiff?.fromVersion || 1} → v${day2PlanResult.shadowResult?.specDiff?.toVersion || 2})` }}
                  </p>
                  <!-- Explicit Software Factory Shadow-DB & Privacy Proof Chips -->
                  <div class="shadow-proof-chips">
                    <span class="proof-chip ok">
                      {{ lang === 'ja'
                        ? `✓ shadow.sqlite クローン検証済（${day2PlanResult.shadowResult?.rowsBefore ?? 0}→${day2PlanResult.shadowResult?.rowsAfter ?? 0}件 · 損失${day2PlanResult.shadowResult?.rowsLost ?? 0}件）`
                        : `✓ shadow.sqlite clone verified (${day2PlanResult.shadowResult?.rowsBefore ?? 0}→${day2PlanResult.shadowResult?.rowsAfter ?? 0} rows, 0 lost)` }}
                    </span>
                    <span class="proof-chip" :class="day2PlanResult.shadowResult?.shadowPrivacyProtected ? 'ok' : 'warn'">
                      {{ lang === 'ja'
                        ? `✓ 新規列の公開マスク確認済（公開表示：「${day2PlanResult.shadowResult?.publicPreviewOfNewCol || '保護済'}」）`
                        : `✓ Public mask verified (public view: "${day2PlanResult.shadowResult?.publicPreviewOfNewCol || 'Protected'}")` }}
                    </span>
                    <span class="proof-chip ok">
                      {{ lang === 'ja'
                        ? '✓ 反映後に6項目セキュリティ自動再検証（失敗時は自動ロールバック）'
                        : '✓ Post-apply 6-point security re-check with auto-rollback' }}
                    </span>
                  </div>
                  <div class="shadow-apply-row">
                    <label v-if="currentUser?.role !== 'manager'" class="inline-pin">
                      <span>{{ lang === 'ja' ? '課長PIN' : 'Manager PIN' }}</span>
                      <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" placeholder="4桁PIN" class="field-input pin-sm tabular" />
                    </label>
                    <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="applyDay2">
                      {{ lang === 'ja' ? '承認して反映する' : 'Approve & Apply' }}
                    </button>
                  </div>
                </div>

                <!-- Version Snapshot & Ringi History Timeline (1-Click Non-Destructive Rollback) -->
                <div v-if="(managedDetail.summary?.versions || []).length > 0" class="version-timeline">
                  <div class="version-head">
                    <span class="eyebrow" style="margin: 0">
                      {{ lang === 'ja' ? 'バージョン履歴・ローカルスナップショット（データ保持ロールバック対応）' : 'Version History & Local Snapshots (Non-Destructive Rollback)' }}
                    </span>
                  </div>
                  <ul class="version-list">
                    <li
                      v-for="ver in (managedDetail.summary.versions || []).slice().reverse().slice(0, 4)"
                      :key="ver.version"
                      class="version-item"
                      :class="{ current: ver.version === (managedDetail.spec.version || 1) }"
                    >
                      <div class="ver-info">
                        <span class="quiet-pill tabular" :class="ver.version === (managedDetail.spec.version || 1) ? 'brand' : ''">
                          v{{ ver.version }}
                        </span>
                        <span class="ver-summary">{{ ver.summary }}</span>
                      </div>
                      <div class="ver-right">
                        <span class="act-time tabular">{{ formatAuditTime(ver.createdAt) }}</span>
                        <span v-if="ver.version === (managedDetail.spec.version || 1)" class="quiet-pill success">
                          {{ lang === 'ja' ? '稼働版' : 'Active' }}
                        </span>
                        <button
                          v-else
                          type="button"
                          class="btn btn-ghost btn-sm"
                          :disabled="busy"
                          @click="rollbackManaged(ver.version)"
                        >
                          {{ lang === 'ja' ? `v${ver.version}に戻す` : `Restore v${ver.version}` }}
                        </button>
                      </div>
                    </li>
                  </ul>
                </div>

                <p class="gbrain-loop-note">
                  {{ lang === 'ja'
                    ? '自治体ナレッジ（GBrain）に自動記録済 — 改善・決裁の履歴は次回のアプリ設計に活かされます。'
                    : 'Recorded in Municipal Knowledge (GBrain) — Day-2 updates automatically enrich future designs.' }}
                </p>
              </div>

              <!-- Humanized Activity Log -->
              <div class="surface-card step-card">
                <h3 class="q-title">{{ lang === 'ja' ? '最近のきろく' : 'Recent activity' }}</h3>
                <ul class="activity-list">
                  <li v-for="item in (managedDetail.auditLog || []).slice(0, 6)" :key="item.id" class="activity-item">
                    <div class="act-top">
                      <span class="act-action">{{ friendlyAuditAction(item.action) }}</span>
                      <span class="act-time tabular">{{ formatAuditTime(item.created_at) }}</span>
                    </div>
                    <p class="act-detail">{{ friendlyAuditActor(item.actor) }} — {{ friendlyAuditDetail(item) }}</p>
                  </li>
                </ul>
              </div>

              <!-- Verified App Deletion (Manager-gated Danger Zone) -->
              <div class="surface-card step-card danger-zone-card">
                <div class="danger-zone-row">
                  <div>
                    <p class="eyebrow" style="color: var(--hanko)">{{ lang === 'ja' ? 'アプリの削除（課長権限・確認必須）' : 'Delete App (Manager Verification)' }}</p>
                    <p class="pin-hint" style="margin-top: 2px">
                      {{ lang === 'ja'
                        ? '不要になったアプリを稼働一覧から安全に削除します（監査ログはローカル退避）。'
                        : 'Remove this app from active town apps after confirmation (audit log archived locally).' }}
                    </p>
                  </div>
                  <button
                    type="button"
                    class="btn btn-danger-outline btn-sm"
                    @click="openDeleteModal(managedDetail.summary)"
                  >
                    {{ lang === 'ja' ? 'アプリを削除…' : 'Delete App…' }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Always-Visible Sticky Phone Preview Column -->
          <div v-if="managedDetail?.spec" class="phone-preview-col sticky-phone">
            <div class="phone-preview-head">
              <img :src="managedDetail.spec.branding?.logoUrl || '/mascots/sakuragawa-crest.png'" alt="" class="mini-phone-logo" />
              <p class="phone-caption">
                {{ lang === 'ja' ? '手元のスマホ画面（リアルタイム連動）' : 'Live phone preview' }}
              </p>
            </div>
            <div class="phone-bezel">
              <iframe
                :key="`${managedDetail.spec.slug}-${phoneFrameKey}`"
                :src="`/a/${managedDetail.spec.slug}`"
                title="Managed Town App Preview"
                class="phone-iframe"
              ></iframe>
            </div>
          </div>
        </div>
      </section>

      <!-- ========================================================= -->
      <!-- TAB 3: TOWN & STAFF (Real Japanese Municipality Profile, Photos, Offline Map & Local Telemetry!) -->
      <!-- ========================================================= -->
      <section v-else class="town-workspace">
        <div class="surface-card town-profile-card has-hero">
          <!-- Full-bleed Local Town Landscape Hero Banner -->
          <div class="town-hero-banner">
            <img
              :src="town.heroPhotoUrl || '/town/niseko-yotei.jpg'"
              :alt="lang === 'ja' ? town.nameJa : town.nameEn"
              class="town-hero-img"
            />
            <div class="town-hero-scrim"></div>

            <div class="town-hero-top-bar">
              <span v-if="town.isDemoSandbox" class="demo-sandbox-pill">
                {{ lang === 'ja' ? 'デモ用自治体モデル（住民データは架空）' : 'Demo Municipality Sandbox · Synthetic Data' }}
              </span>
              <span v-if="town.municipalityCode" class="jis-code-pill mono">
                {{ lang === 'ja' ? `自治体コード ${town.municipalityCode}` : `JIS ${town.municipalityCode}` }}
              </span>
            </div>

            <div class="town-hero-bottom">
              <div class="town-banner-left">
                <img :src="town.crestUrl || '/mascots/sakuragawa-crest.png'" :alt="town.nameJa" class="town-crest-xl hero-crest" />
                <div>
                  <p class="hero-kicker">
                    {{ lang === 'ja' ? `${town.prefectureJa} · ローカル自治体ノード` : `${town.prefectureEn} · Local Town Node` }}
                  </p>
                  <h1 class="hero-town-heading">{{ lang === 'ja' ? town.nameJa : town.nameEn }}</h1>
                  <p class="hero-town-subline">{{ lang === 'ja' ? town.sloganJa : town.sloganEn }}</p>
                </div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm hero-edit-btn" @click="editingTown ? (editingTown = false) : startEditTown()">
                {{ editingTown
                  ? (lang === 'ja' ? '閉じる' : 'Cancel')
                  : (lang === 'ja' ? '自治体の切り替え・編集' : 'Switch / Edit Town') }}
              </button>
            </div>
          </div>

          <div class="town-card-body">
            <div v-if="townSaveMsg" class="day2-ok" style="margin-bottom: 14px">{{ townSaveMsg }}</div>

            <!-- Real Photos + Offline Area Map & Google Maps Link -->
            <div v-if="!editingTown" class="town-place-grid">
              <div class="town-photo-col">
                <div class="town-photo-pair">
                  <figure class="town-figure">
                    <img
                      :src="town.hallPhotoUrl || '/town/niseko-hall.jpg'"
                      :alt="lang === 'ja' ? `${town.nameJa}役場` : `${town.nameEn} Hall`"
                      class="town-sub-photo"
                    />
                    <figcaption>{{ lang === 'ja' ? `${town.nameJa}役場・庁舎風景` : `${town.nameEn} Town Hall` }}</figcaption>
                  </figure>
                  <figure class="town-figure">
                    <img
                      :src="town.landmarkPhotoUrl || '/town/niseko-station.jpg'"
                      :alt="lang === 'ja' ? `${town.nameJa}の拠点風景` : `${town.nameEn} Landmark`"
                      class="town-sub-photo"
                    />
                    <figcaption>
                      {{ town.slug === 'niseko'
                        ? (lang === 'ja' ? '道の駅ニセコビュープラザ' : 'Niseko View Plaza')
                        : (lang === 'ja' ? `${town.nameJa}の地域拠点` : `${town.nameEn} Local Hub`) }}
                    </figcaption>
                  </figure>
                </div>
                <p v-if="town.photoCredit" class="photo-credit">{{ town.photoCredit }}</p>
              </div>

              <div class="town-map-card">
                <a :href="town.mapsUrl" target="_blank" rel="noopener" class="map-img-link" :title="lang === 'ja' ? 'Googleマップで役場周辺を開く' : 'Open in Google Maps'">
                  <img
                    :src="town.mapImageUrl || '/town/niseko-map.png'"
                    :alt="lang === 'ja' ? `${town.nameJa}役場 周辺マップ` : `${town.nameEn} Area Map`"
                    class="town-map-img"
                  />
                  <span class="map-offline-chip">
                    {{ lang === 'ja' ? 'オフライン表示対応 · 役場ピン' : 'Offline Map · Town Hall Pin' }}
                  </span>
                </a>
                <div class="map-links-bar">
                  <a :href="town.mapsUrl" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
                    {{ lang === 'ja' ? 'Googleマップで開く' : 'Open in Google Maps' }} ↗
                  </a>
                  <a v-if="town.officialUrl" :href="town.officialUrl" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">
                    {{ lang === 'ja' ? '町公式サイト' : 'Official Site' }} ↗
                  </a>
                </div>
              </div>
            </div>

            <dl v-if="!editingTown" class="town-info-grid">
              <div>
                <dt>{{ lang === 'ja' ? '人口（住民基本台帳参考）' : 'Population' }}</dt>
                <dd class="tabular">{{ Number(town.population || 0).toLocaleString() }}{{ lang === 'ja' ? '人' : '' }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '全国地方公共団体コード' : 'JIS Municipality Code' }}</dt>
                <dd class="mono">{{ town.municipalityCode || '01395-1' }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '役場所在地' : 'Town Hall Address' }}</dt>
                <dd>{{ lang === 'ja' ? town.addressJa : town.addressEn }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '代表電話' : 'Main Phone' }}</dt>
                <dd class="tabular">{{ town.phone }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '接続ドメイン（machibox.jp）' : 'Connected Domain' }}</dt>
                <dd class="mono">{{ town.domain || 'niseko.machibox.jp' }}</dd>
              </div>
              <div>
                <dt>{{ lang === 'ja' ? '緯度・経度' : 'Coordinates' }}</dt>
                <dd class="mono">{{ Number(town.lat || 42.805).toFixed(4) }}, {{ Number(town.lng || 140.6879).toFixed(4) }}</dd>
              </div>
            </dl>

            <!-- Live Local Computer & SQLite Telemetry Bar -->
            <div v-if="!editingTown && machine" class="machine-telemetry-bar">
              <div class="tele-item">
                <span class="tele-label">{{ lang === 'ja' ? '稼働マシン' : 'Local Computer' }}</span>
                <strong class="mono">{{ machine.osLabel }} · {{ machine.hostname }}</strong>
              </div>
              <div class="tele-item">
                <span class="tele-label">{{ lang === 'ja' ? 'ローカルSQLite保存量' : 'Local SQLite Storage' }}</span>
                <strong class="tabular">{{ machine.sqliteSizeKb }} KB（{{ machine.sqliteFileCount }} DB）</strong>
              </div>
              <div class="tele-item">
                <span class="tele-label">{{ lang === 'ja' ? '庁内LAN接続先' : 'Local LAN URL' }}</span>
                <strong class="mono">http://{{ status?.lanIp || '127.0.0.1' }}:{{ status?.port || 3150 }}</strong>
              </div>
              <div class="tele-item">
                <span class="tele-label">{{ lang === 'ja' ? '住民データの外部送信' : 'External Data Egress' }}</span>
                <strong class="tele-zero">{{ status?.sovereignty?.externalResidentRowsSent ?? 0 }}{{ lang === 'ja' ? '件（完全ローカル）' : ' rows (local only)' }}</strong>
              </div>
            </div>

            <!-- Editable Town Setup Form + 1-Click Real Municipality Presets -->
            <div v-if="editingTown" class="town-edit-form">
              <div v-if="townPresets.length" class="preset-picker-bar">
                <span class="design-label">
                  {{ lang === 'ja' ? '日本の実在自治体プリセットから初期設定を読み込む' : 'Quick-load a real Japanese municipality preset' }}
                </span>
                <div class="preset-chips">
                  <button
                    v-for="pr in townPresets"
                    :key="pr.slug"
                    type="button"
                    class="preset-chip"
                    :class="{ active: townForm.slug === pr.slug }"
                    @click="applyTownPresetChoice(pr)"
                  >
                    <strong>{{ lang === 'ja' ? `${pr.prefectureJa} ${pr.nameJa}` : `${pr.nameEn}` }}</strong>
                    <span class="mono">{{ pr.municipalityCode }} · {{ Number(pr.population).toLocaleString() }}{{ lang === 'ja' ? '人' : '' }}</span>
                  </button>
                </div>
              </div>

              <div class="edit-grid-2">
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '自治体名（日本語）' : 'Town Name (JP)' }}</span>
                  <input v-model="townForm.nameJa" type="text" class="field-input" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '自治体名（英語）' : 'Town Name (EN)' }}</span>
                  <input v-model="townForm.nameEn" type="text" class="field-input" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '都道府県' : 'Prefecture' }}</span>
                  <input v-model="townForm.prefectureJa" type="text" class="field-input" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '全国地方公共団体コード' : 'JIS Code' }}</span>
                  <input v-model="townForm.municipalityCode" type="text" class="field-input mono" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '人口' : 'Population' }}</span>
                  <input v-model.number="townForm.population" type="number" class="field-input tabular" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '代表電話' : 'Phone' }}</span>
                  <input v-model="townForm.phone" type="text" class="field-input tabular" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '所在地' : 'Address' }}</span>
                  <input v-model="townForm.addressJa" type="text" class="field-input" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '接続ドメイン' : 'Domain' }}</span>
                  <input v-model="townForm.domain" type="text" class="field-input mono" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? 'GoogleマップURL' : 'Google Maps URL' }}</span>
                  <input v-model="townForm.mapsUrl" type="url" class="field-input mono" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '町公式ホームページURL' : 'Official Town URL' }}</span>
                  <input v-model="townForm.officialUrl" type="url" class="field-input mono" />
                </label>
              </div>
              <div class="design-save-row">
                <label v-if="currentUser?.role !== 'manager'" class="inline-pin">
                  <span>{{ lang === 'ja' ? '課長PIN' : 'Manager PIN' }}</span>
                  <input v-model="managerPin" type="password" inputmode="numeric" class="field-input pin-sm tabular" />
                </label>
                <button type="button" class="btn btn-primary btn-sm" @click="saveTownProfile">
                  {{ lang === 'ja' ? '町の情報を保存' : 'Save Town Profile' }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Departments (4 real divisions in data/town.sqlite) -->
        <div class="town-sub-section">
          <h2 class="section-title">{{ lang === 'ja' ? `部署・担当課（${departments.length}課）` : `Divisions (${departments.length})` }}</h2>
          <div class="dept-grid">
            <article v-for="d in departments" :key="d.slug" class="surface-card dept-card">
              <div class="dept-top">
                <strong class="dept-name">{{ lang === 'ja' ? d.nameJa : d.nameEn }}</strong>
                <span class="quiet-pill tabular">{{ appsCountForDept(d) }}{{ lang === 'ja' ? 'アプリ' : ' apps' }}</span>
              </div>
              <p class="dept-meta">{{ d.floorJa }} · {{ d.extension }}</p>
              <p class="dept-desc">{{ lang === 'ja' ? d.descriptionJa : d.descriptionEn }}</p>
            </article>
          </div>
        </div>

        <!-- Real Staff Directory & Login Switching (Protected until authenticated!) -->
        <div class="town-sub-section">
          <div class="section-head">
            <h2 class="section-title">
              {{ currentUser
                ? (lang === 'ja' ? `役場職員メンバー（${staffList.length}名）` : `Town Hall Staff (${staffList.length})`)
                : (lang === 'ja' ? '役場職員メンバー' : 'Town Hall Staff') }}
            </h2>
            <button
              v-if="currentUser?.role === 'manager'"
              type="button"
              class="btn btn-secondary btn-sm"
              @click="showAddStaff = !showAddStaff"
            >
              {{ showAddStaff ? (lang === 'ja' ? '閉じる' : 'Cancel') : (lang === 'ja' ? '+ 職員を追加' : '+ Add Staff') }}
            </button>
          </div>

          <div v-if="staffSaveMsg" class="day2-ok" style="margin-bottom: 12px">{{ staffSaveMsg }}</div>

          <div v-if="!currentUser" class="surface-card staff-locked-card">
            <div>
              <h3 class="q-title" style="margin-bottom: 4px">
                {{ lang === 'ja' ? '職員名簿はログイン後に表示されます' : 'Sign in to view the Town Hall staff directory' }}
              </h3>
              <p class="town-subline">
                {{ lang === 'ja'
                  ? '職員の氏名・メールアドレス保護のため、ログイン後に一覧確認やアカウント管理ができます。'
                  : 'Staff names and emails are protected locally and only shown to signed-in staff.' }}
              </p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" @click="openLoginModal()">
              {{ lang === 'ja' ? '職員ログイン' : 'Staff Login' }}
            </button>
          </div>

          <template v-else>
            <div v-if="showAddStaff" class="surface-card step-card" style="margin-bottom: 14px">
              <div class="edit-grid-2">
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '氏名' : 'Name' }}</span>
                  <input v-model="newStaff.nameJa" type="text" class="field-input" placeholder="例：中村 太郎" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? 'メールアドレス' : 'Staff Email' }}</span>
                  <input v-model="newStaff.email" type="email" class="field-input mono" :placeholder="`nakamura@${town.domain || 'niseko.machibox.jp'}`" />
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '担当課' : 'Division' }}</span>
                  <select v-model="newStaff.departmentSlug" class="field-select">
                    <option v-for="d in departments" :key="d.slug" :value="d.slug">{{ lang === 'ja' ? d.nameJa : d.nameEn }}</option>
                  </select>
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '権限' : 'Role' }}</span>
                  <select v-model="newStaff.role" class="field-select">
                    <option value="clerk">{{ lang === 'ja' ? '担当職員（アプリ作成・更新）' : 'Staff Clerk (Build & Update)' }}</option>
                    <option value="manager">{{ lang === 'ja' ? '課長（稟議決裁・公開承認）' : 'Manager (Ringi Approval)' }}</option>
                  </select>
                </label>
                <label class="mini-field">
                  <span>{{ lang === 'ja' ? '初期ログインPIN（4桁以上・必須）' : 'Initial PIN (4+ digits, required)' }}</span>
                  <input v-model="newStaff.pin" type="password" inputmode="numeric" placeholder="例：4821" class="field-input tabular" />
                </label>
              </div>
              <div class="design-save-row">
                <button type="button" class="btn btn-primary btn-sm" :disabled="!newStaff.nameJa || !newStaff.email || newStaff.pin.length < 4" @click="submitNewStaff">
                  {{ lang === 'ja' ? '職員を登録する' : 'Save Staff Account' }}
                </button>
              </div>
            </div>

            <div class="staff-grid">
              <article
                v-for="st in staffList"
                :key="st.id"
                class="surface-card staff-card"
                :class="{ current: currentUser?.id === st.id }"
              >
                <div class="staff-card-top">
                  <div class="staff-avatar" :class="st.role">{{ st.nameJa.slice(0, 1) }}</div>
                  <div class="staff-meta">
                    <div class="staff-name-row">
                      <strong>{{ lang === 'ja' ? st.nameJa : st.nameEn }}</strong>
                      <span class="quiet-pill" :class="st.role === 'manager' ? 'brand' : ''">
                        {{ st.role === 'manager' ? (lang === 'ja' ? '課長・決裁権' : 'Manager') : (lang === 'ja' ? st.titleJa : st.titleEn) }}
                      </span>
                    </div>
                    <p class="staff-dept">{{ lang === 'ja' ? st.departmentJa : st.departmentEn }}</p>
                    <p class="staff-email mono">{{ st.email }}</p>
                  </div>
                </div>
                <div class="staff-actions">
                  <span v-if="currentUser?.id === st.id" class="quiet-pill success">
                    {{ lang === 'ja' ? 'ログイン中' : 'Signed in' }}
                  </span>
                  <template v-else>
                    <button
                      v-if="currentUser?.role === 'manager'"
                      type="button"
                      class="btn btn-ghost btn-sm"
                      @click="deactivateStaff(st)"
                    >
                      {{ lang === 'ja' ? '無効化' : 'Deactivate' }}
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm" @click="openLoginModal(st.email)">
                      {{ lang === 'ja' ? 'この職員でログイン' : 'Sign in as staff' }}
                    </button>
                  </template>
                </div>
              </article>
            </div>
          </template>
        </div>
      </section>
    </main>

    <!-- Contextual Floating Machibako Companion (travels with you as you scroll or switch views!) -->
    <FloatingMachibako
      :pose="currentCompanion.pose"
      :say="currentCompanion.say"
      :lang="lang"
      :always-show="activeTab !== 'start' || step >= 4"
      @tap="cycleCompanionTip"
    />

    <!-- Quiet Hardware-Neutral Footer with Live Local-Sovereignty Counter -->
    <footer class="studio-footer no-print">
      <div class="footer-inner">
        <span class="footer-sovereignty">
          {{ lang === 'ja'
            ? `${town.nameJa}役場 MachiBox · このパソコンで稼働中 · 住民データの外部送信 ${status?.sovereignty?.externalResidentRowsSent ?? 0}件`
            : `${town.nameEn} Hall · MachiBox · Running locally · ${status?.sovereignty?.externalResidentRowsSent ?? 0} resident rows sent externally` }}
        </span>
        <div class="footer-links">
          <button type="button" class="footer-link-btn" @click="techTab = 'spec'; showTechModal = true">
            {{ lang === 'ja' ? '技術仕様' : 'Technical Details' }}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" class="footer-link-btn" @click="techTab = 'brain'; showTechModal = true">
            {{ lang === 'ja' ? '自治体ナレッジ（GBrain）' : 'Municipal Knowledge (GBrain)' }}
          </button>
        </div>
      </div>
    </footer>

    <!-- Real Staff Login Sheet Modal -->
    <div v-if="showLoginModal" class="modal-backdrop no-print" @click.self="showLoginModal = false">
      <div class="modal-sheet login-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div class="login-head-title">
            <img :src="town.crestUrl || '/mascots/sakuragawa-crest.png'" alt="" class="town-crest" />
            <strong>{{ lang === 'ja' ? `${town.nameJa} 職員ログイン` : `${town.nameEn} Staff Login` }}</strong>
          </div>
          <button type="button" class="strip-close" @click="showLoginModal = false">×</button>
        </div>
        <div class="modal-body">
          <p class="modal-intro">
            {{ lang === 'ja'
              ? 'このパソコン内に登録された職員アカウントでログインします。課長アカウントは稟議承認・町の情報編集ができます。'
              : 'Sign in with a local town hall account stored in town.sqlite. Manager accounts can stamp Ringi approvals.' }}
          </p>

          <!-- Quick pick shown only when already authenticated (switching accounts) — never leaks PINs -->
          <div v-if="currentUser && staffList.length" class="quick-staff-list">
            <button
              v-for="st in staffList.slice(0, 4)"
              :key="st.id"
              type="button"
              class="quick-staff-btn"
              :class="{ selected: loginEmail === st.email }"
              @click="selectQuickStaff(st)"
            >
              <span>{{ st.nameJa }}（{{ st.departmentJa }}）</span>
              <small>{{ st.role === 'manager' ? (lang === 'ja' ? '課長' : 'Manager') : (lang === 'ja' ? st.titleJa : st.titleEn) }}</small>
            </button>
          </div>

          <label class="mini-field">
            <span>{{ lang === 'ja' ? '職員メールアドレス' : 'Staff Email' }}</span>
            <input v-model="loginEmail" type="email" class="field-input mono" :placeholder="`sato@${town.domain || 'niseko.machibox.jp'}`" />
          </label>
          <label class="mini-field">
            <span>{{ lang === 'ja' ? '職員PIN' : 'Staff PIN' }}</span>
            <input
              v-model="loginPin"
              type="password"
              inputmode="numeric"
              maxlength="8"
              class="field-input tabular"
              placeholder="••••"
              @keydown.enter.prevent="submitLogin"
            />
          </label>
          <p v-if="loginError" class="login-err">{{ loginError }}</p>
          <div class="modal-footer-row" style="justify-content: flex-end">
            <button type="button" class="btn btn-secondary btn-sm" @click="showLoginModal = false">
              {{ lang === 'ja' ? 'キャンセル' : 'Cancel' }}
            </button>
            <button type="button" class="btn btn-primary btn-sm" :disabled="loginBusy || !loginEmail || !loginPin" @click="submitLogin">
              {{ loginBusy ? '…' : (lang === 'ja' ? 'ログイン' : 'Sign in') }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Safe Verified App Deletion Modal (Manager Auth + Exact Slug Typing) -->
    <div v-if="showDeleteModal && deleteTargetApp" class="modal-backdrop no-print" @click.self="showDeleteModal = false">
      <div class="modal-sheet login-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <strong style="color: var(--hanko)">{{ lang === 'ja' ? 'アプリの削除確認' : 'Confirm App Deletion' }}</strong>
          <button type="button" class="strip-close" @click="showDeleteModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="install-preview-row">
            <img
              :src="deleteTargetApp.branding?.logoUrl || '/mascots/sakuragawa-crest.png'"
              :alt="deleteTargetApp.titleJa"
              class="install-big-logo"
            />
            <div>
              <h3 class="card-title">{{ lang === 'ja' ? deleteTargetApp.titleJa : deleteTargetApp.titleEn }}</h3>
              <p class="pin-hint">
                {{ lang === 'ja'
                  ? `ID: ${deleteTargetApp.slug} · 記録 ${deleteTargetApp.rowCount}件`
                  : `Slug: ${deleteTargetApp.slug} · ${deleteTargetApp.rowCount} records` }}
              </p>
            </div>
          </div>

          <p class="modal-intro">
            {{ lang === 'ja'
              ? `誤操作を防ぐため、削除するアプリID「${deleteTargetApp.slug}」を下の入力欄にそのまま入力してください。削除後も監査記録は役場パソコン内のアーカイブに退避されます。`
              : `To prevent accidental deletion, type the exact app ID "${deleteTargetApp.slug}" below. An immutable archive copy is preserved locally.` }}
          </p>

          <label class="mini-field">
            <span>{{ lang === 'ja' ? `確認用アプリID（${deleteTargetApp.slug} と入力）` : `Type "${deleteTargetApp.slug}" to confirm` }}</span>
            <input
              v-model="deleteConfirmText"
              type="text"
              class="field-input mono"
              :placeholder="deleteTargetApp.slug"
              @keydown.enter.prevent="deleteConfirmText.trim() === deleteTargetApp.slug && confirmDeleteApp()"
            />
          </label>

          <label v-if="currentUser?.role !== 'manager'" class="mini-field">
            <span>{{ lang === 'ja' ? '課長決裁PIN' : 'Manager PIN' }}</span>
            <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" placeholder="4桁PIN" class="field-input tabular" />
          </label>

          <p v-if="deleteError" class="login-err">{{ deleteError }}</p>

          <div class="modal-footer-row" style="justify-content: flex-end">
            <button type="button" class="btn btn-secondary btn-sm" @click="showDeleteModal = false">
              {{ lang === 'ja' ? 'キャンセル' : 'Cancel' }}
            </button>
            <button
              type="button"
              class="btn btn-hanko btn-sm"
              :disabled="deleteBusy || deleteConfirmText.trim() !== deleteTargetApp.slug"
              @click="confirmDeleteApp"
            >
              {{ deleteBusy ? '…' : (lang === 'ja' ? '確認してアプリを削除する' : 'Confirm & Delete App') }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Home Screen Install App Modal -->
    <div v-if="showInstallModal && installTargetApp" class="modal-backdrop no-print" @click.self="showInstallModal = false">
      <div class="modal-sheet login-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <strong>{{ lang === 'ja' ? 'ホーム画面に追加（アプリとして使う）' : 'Install on Phone or Desktop' }}</strong>
          <button type="button" class="strip-close" @click="showInstallModal = false">×</button>
        </div>
        <div class="modal-body">
          <div class="install-preview-row">
            <img
              :src="installTargetApp.branding?.logoUrl || '/mascots/sakuragawa-crest.png'"
              :alt="installTargetApp.titleJa"
              class="install-big-logo"
            />
            <div>
              <h3 class="card-title">{{ lang === 'ja' ? installTargetApp.titleJa : installTargetApp.titleEn }}</h3>
              <p class="pin-hint">{{ lang === 'ja' ? installTargetApp.departmentJa : installTargetApp.departmentEn }} · PWA対応（オフライン可）</p>
            </div>
          </div>

          <div class="qr-share-box">
            <img :src="`/api/apps/${installTargetApp.slug}/qr`" alt="Install QR" class="qr-img" />
            <div class="qr-copy">
              <p class="qr-label">{{ lang === 'ja' ? '1. スマホのカメラで読み取る' : '1. Scan with any phone camera' }}</p>
              <a :href="`/a/${installTargetApp.slug}`" target="_blank" rel="noopener" class="app-link-mono mono">
                {{ appUrl(installTargetApp.slug) }}
              </a>
              <p class="pin-hint">
                {{ lang === 'ja'
                  ? '2. Safariは「共有 → ホーム画面に追加」、Chromeは「インストール」で専用アイコンが並びます。'
                  : '2. On iPhone tap Share → Add to Home Screen; on Android/Desktop tap Install.' }}
              </p>
            </div>
          </div>

          <div class="modal-footer-row" style="justify-content: flex-end">
            <a :href="`/a/${installTargetApp.slug}`" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
              {{ lang === 'ja' ? 'この端末で開いて追加' : 'Open App to Install' }} ↗
            </a>
          </div>
        </div>
      </div>
    </div>

    <!-- Discreet Settings, Technical Details & GBrain Modal -->
    <div v-if="showTechModal" class="modal-backdrop no-print" @click.self="showTechModal = false">
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div class="modal-tabs">
            <button type="button" class="modal-tab" :class="{ active: techTab === 'settings' }" @click="techTab = 'settings'">
              {{ lang === 'ja' ? '設定' : 'Settings' }}
            </button>
            <button type="button" class="modal-tab" :class="{ active: techTab === 'spec' }" @click="techTab = 'spec'">
              {{ lang === 'ja' ? '技術仕様' : 'Technical Spec' }}
            </button>
            <button type="button" class="modal-tab" :class="{ active: techTab === 'brain' }" @click="techTab = 'brain'">
              {{ lang === 'ja' ? 'GBrain ナレッジ' : 'GBrain Knowledge' }}
            </button>
          </div>
          <button type="button" class="strip-close" @click="showTechModal = false">×</button>
        </div>

        <div v-if="techTab === 'settings'" class="modal-body">
          <div class="tech-summary-grid">
            <div class="tech-kv">
              <span>Node / Port</span>
              <strong class="mono">v{{ status?.nodeVersion }} · :{{ status?.port }}</strong>
            </div>
            <div class="tech-kv">
              <span>LAN</span>
              <strong class="mono">http://{{ status?.lanIp }}:{{ status?.port }}</strong>
            </div>
            <div class="tech-kv">
              <span>AI Mode</span>
              <strong>{{ status?.llm?.mode === 'live' ? `Live (${status?.llm?.activeProviders?.join(', ')})` : 'Replay Mode (zero-key)' }}</strong>
            </div>
            <div class="tech-kv">
              <span>GBrain Engine</span>
              <strong>{{ status?.gbrain?.engine || 'Local Graph' }}</strong>
            </div>
          </div>

          <div class="settings-form">
            <label class="mini-field">
              <span>{{ lang === 'ja' ? '共有用URL（machibox.jp / Tailscale HTTPS・任意）' : 'Public / Tailscale HTTPS URL (optional)' }}</span>
              <input v-model="settingsPublicUrl" type="text" class="field-input mono" placeholder="https://sakuragawa.machibox.jp" />
            </label>

            <label class="check-inline">
              <input v-model="settingsForceReplay" type="checkbox" />
              <span>{{ lang === 'ja' ? 'オフライン再生モードを強制（APIキー不要）' : 'Force deterministic Replay Mode (zero API keys)' }}</span>
            </label>

            <label v-if="currentUser?.role !== 'manager'" class="mini-field">
              <span>{{ lang === 'ja' ? '設定変更用の課長決裁PIN（初期値 8888）' : 'Manager PIN to save settings (default 8888)' }}</span>
              <input v-model="managerPin" type="password" inputmode="numeric" class="field-input tabular" />
            </label>

            <div class="modal-footer-row">
              <button type="button" class="btn btn-primary btn-sm" @click="saveSettings">
                {{ lang === 'ja' ? '設定を保存' : 'Save Settings' }}
              </button>
              <span v-if="settingsSavedMsg" class="saved-msg">{{ settingsSavedMsg }}</span>
            </div>
          </div>
        </div>

        <div v-else-if="techTab === 'spec'" class="modal-body">
          <p class="modal-intro">
            {{ lang === 'ja'
              ? '町の情報・職員は data/town.sqlite に、各アプリは独立した prod.sqlite と追記専用の audit.sqlite に分離保存されます。'
              : 'Town & staff live in local data/town.sqlite; each app runs on an isolated prod.sqlite plus append-only audit.sqlite.' }}
          </p>
          <div v-if="activeInspectorSpec" class="spec-code-block">
            <div class="spec-head">
              <span class="mono">data/apps/{{ activeInspectorSpec.slug }}/spec.json</span>
              <span class="quiet-pill success">v{{ activeInspectorSpec.version || 1 }}</span>
            </div>
            <pre class="code-pre">{{ JSON.stringify(activeInspectorSpec, null, 2) }}</pre>
          </div>
        </div>

        <div v-else class="modal-body">
          <div class="brain-bar">
            <input
              v-model="brainQuery"
              type="text"
              class="field-input"
              :placeholder="lang === 'ja' ? '自治体事例・法令を検索（例：避難名簿、水やり、マイナンバー）' : 'Search municipal playbooks & laws…'"
              @keydown.enter="searchBrain"
            />
            <button type="button" class="btn btn-primary btn-sm" @click="searchBrain">
              {{ lang === 'ja' ? '検索' : 'Search' }}
            </button>
          </div>

          <p class="brain-stats mono">
            {{ status?.gbrain?.engine }} · {{ status?.gbrain?.counts?.useCases || 13 }} playbooks · {{ status?.gbrain?.counts?.regulations || 4 }} regulations
          </p>

          <div v-if="activeBrainDoc" class="brain-reader">
            <button type="button" class="back-link" @click="activeBrainDoc = null">← {{ lang === 'ja' ? '一覧にもどる' : 'Back to list' }}</button>
            <h3 class="brain-doc-title">{{ activeBrainDoc.title }}</h3>
            <div v-if="activeBrainDoc.backlinks?.length" class="backlinks-row">
              <span>{{ lang === 'ja' ? '関連リンク:' : 'Backlinks:' }}</span>
              <button v-for="bl in activeBrainDoc.backlinks" :key="bl.slug" type="button" class="wikilink-btn" @click="openBrainDoc(bl.slug)">
                {{ bl.slug }}
              </button>
            </div>
            <div class="brain-markdown" v-html="renderSafeMarkdown(activeBrainDoc.body)"></div>
          </div>

          <div v-else class="brain-list">
            <button
              v-for="doc in (brainSearchRes?.results || [...(brainList.useCases || []), ...(brainList.regulations || [])])"
              :key="doc.slug"
              type="button"
              class="brain-item"
              @click="openBrainDoc(doc.slug)"
            >
              <span class="brain-item-title">{{ doc.title }}</span>
              <span class="brain-item-slug mono">{{ doc.slug }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.studio-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--canvas);
  color: var(--text);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}

.studio-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: color-mix(in srgb, var(--canvas) 90%, transparent);
  backdrop-filter: saturate(1.2) blur(12px);
  border-bottom: 1px solid var(--border);
}

.topbar-inner {
  max-width: 1080px;
  margin: 0 auto;
  padding: 10px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: transparent;
  border: none;
  padding: 4px 6px 4px 0;
  text-align: left;
  white-space: nowrap;
  flex-shrink: 0;
}

.town-crest {
  width: 30px;
  height: 30px;
  object-fit: contain;
  border-radius: 50%;
  flex-shrink: 0;
}

.brand-text {
  display: flex;
  align-items: baseline;
  gap: 7px;
  white-space: nowrap;
}

.town-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  white-space: nowrap;
}

.brand-sub {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-muted);
}

.main-nav {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: var(--r-pill);
}

.nav-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: none;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--text-2);
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  transition: background var(--quick) ease, color var(--quick) ease;
}

.nav-pill.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 3px rgb(24 40 32 / 10%);
}

.nav-count {
  font-size: 11.5px;
  color: var(--brand);
  background: var(--brand-tint);
  padding: 0 7px;
  border-radius: var(--r-pill);
  line-height: 1.55;
}

.topbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.login-pill-btn {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  padding: 0 13px;
  border-radius: var(--r-pill);
  border: 1px solid var(--brand-border);
  background: var(--brand-tint);
  color: var(--brand);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.login-pill-btn:hover {
  background: var(--brand);
  color: #ffffff;
}

.user-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 4px 3px 5px;
  border-radius: var(--r-pill);
  background: var(--surface);
  border: 1px solid var(--border-strong);
}

.user-dot {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--surface-muted);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.user-dot.manager {
  background: var(--brand);
  color: #ffffff;
}

.user-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}

.logout-btn {
  border: none;
  background: var(--surface-muted);
  color: var(--text-2);
  border-radius: var(--r-pill);
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.logout-btn:hover {
  background: var(--hanko-tint);
  color: var(--hanko);
}

.quiet-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.quiet-icon-btn.icon-only {
  width: 34px;
  padding: 0;
}

.quiet-icon-btn:hover {
  background: var(--surface-muted);
  color: var(--text);
}

.studio-main {
  flex: 1;
  width: 100%;
  max-width: 780px;
  margin: 0 auto;
  padding: 26px 20px 110px;
}

.studio-main.wide {
  max-width: 1080px;
}

.error-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  margin-bottom: 18px;
  border-radius: var(--r-control);
  background: var(--hanko-tint);
  border: 1px solid var(--hanko-border);
  color: var(--hanko);
  font-size: 14px;
  font-weight: 600;
}

.strip-close {
  border: none;
  background: transparent;
  font-size: 20px;
  line-height: 1;
  padding: 4px 8px;
  color: inherit;
}

.step-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.back-link {
  background: transparent;
  border: none;
  padding: 4px 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-2);
}

.back-link:hover { color: var(--brand); }

.step-dots {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  gap: 14px;
  font-size: 13px;
  color: var(--text-muted);
}

.step-dots li.active { color: var(--brand); font-weight: 700; }
.step-dots li.done { color: var(--text-2); }

.companion-stage {
  margin-bottom: 22px;
}

/* Composer */
.composer-sheet {
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--r-sheet);
  padding: 18px 20px 14px;
  box-shadow: var(--sheet-shadow);
  transition: border-color var(--quick) ease, box-shadow var(--quick) ease;
}

.composer-sheet:focus-within,
.composer-sheet.dragover {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 12%, transparent), var(--sheet-shadow);
}

.composer-textarea {
  width: 100%;
  border: none;
  background: transparent;
  resize: none;
  font-size: 16.5px;
  line-height: 1.6;
  color: var(--text);
  padding: 2px 0 10px;
}

.composer-textarea:focus { outline: none; }
.composer-textarea::placeholder { color: var(--text-muted); }

.attached-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  margin-bottom: 10px;
  border-radius: var(--r-pill);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  font-size: 13px;
}

.chip-shield {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--success);
  background: var(--success-tint);
  padding: 1px 8px;
  border-radius: var(--r-pill);
}

.chip-remove {
  border: none;
  background: transparent;
  font-size: 16px;
  color: var(--text-2);
}

.composer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.attach-trigger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-2);
  cursor: pointer;
}

.attach-trigger:hover { background: var(--surface-muted); color: var(--text); }
.hidden-file { display: none; }

.privacy-whisper {
  margin-top: 10px;
  font-size: 12.5px;
  color: var(--text-muted);
  padding: 0 4px;
}

/* Proposals with bespoke app logos */
.proposals-section { margin-top: 32px; }

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.section-title { font-size: 16px; font-weight: 700; color: var(--text); }
.section-note { font-size: 13px; color: var(--text-muted); }

.proposal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.proposal-card {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  padding: 14px 15px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  box-shadow: var(--card-shadow);
  transition: border-color var(--quick) ease, transform var(--quick) ease;
}

.proposal-card:hover:not(:disabled) {
  border-color: var(--brand-border);
  transform: translateY(-1px);
}

.prop-logo {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border);
}

.prop-body { min-width: 0; flex: 1; }
.prop-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.prop-title { font-size: 14.5px; font-weight: 700; line-height: 1.35; }
.prop-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  background: var(--surface-muted);
  padding: 2px 7px;
  border-radius: var(--r-pill);
  white-space: nowrap;
}
.prop-desc { margin-top: 4px; font-size: 13px; line-height: 1.5; color: var(--text-2); }

.more-ideas-wrap { margin-top: 16px; }
.text-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  border: none;
  padding: 6px 2px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--brand);
}

.playbook-drawer {
  margin-top: 10px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  overflow: hidden;
}

.playbook-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  text-align: left;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--border);
  font-size: 14px;
}
.playbook-row:last-child { border-bottom: none; }
.playbook-row:hover { background: var(--surface-tint); }
.pb-title { font-weight: 600; }
.pb-action { font-size: 13px; color: var(--brand); white-space: nowrap; }

/* Step 2 & 3 */
.work-step { display: flex; flex-direction: column; gap: 16px; }

.shield-notice {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--r-card);
  background: var(--success-tint);
  border: 1px solid var(--success-border);
}
.shield-icon { color: var(--success); padding-top: 2px; }
.shield-title { font-size: 14.5px; font-weight: 700; color: var(--success); }
.shield-sub { margin-top: 2px; font-size: 13px; color: var(--text-2); }

.step-card { padding: 20px 22px; }

.card-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.eyebrow { font-size: 12px; font-weight: 600; color: var(--text-muted); margin-bottom: 2px; }
.card-title { font-size: 18px; font-weight: 700; line-height: 1.35; }

.clean-table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 12px; }
.clean-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.clean-table th, .clean-table td { padding: 9px 12px; text-align: left; border-bottom: 1px solid var(--border); }
.clean-table th { background: var(--surface-muted); font-weight: 600; color: var(--text-2); white-space: nowrap; }
.clean-table tr:last-child td { border-bottom: none; }
.lock-dot {
  margin-left: 5px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-tint);
  padding: 1px 6px;
  border-radius: var(--r-pill);
}
.table-legend { margin-top: 9px; font-size: 12.5px; color: var(--text-muted); }

.questions-stack { display: flex; flex-direction: column; gap: 12px; }
.q-card { padding: 18px 20px; }
.q-title { font-size: 15.5px; font-weight: 700; margin-bottom: 12px; }

.choice-list { display: flex; flex-direction: column; gap: 8px; }
.choice-row {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 13px;
  text-align: left;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 14.5px;
}
.choice-row.selected { background: var(--brand-tint); border-color: var(--brand-border); }
.choice-box {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: 1.5px solid var(--control-border);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface);
  color: #ffffff;
}
.choice-row.selected .choice-box { background: var(--brand); border-color: var(--brand); }

/* App Logo & Design Pass */
.live-brand-preview {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 11px 6px 6px;
  border-radius: 14px;
  background: var(--canvas);
  border: 1.5px solid var(--brand);
}
.preview-logo-img { width: 38px; height: 38px; border-radius: 10px; object-fit: cover; }
.preview-brand-text { display: flex; flex-direction: column; gap: 4px; }
.preview-accent-bar { display: block; width: 48px; height: 6px; border-radius: 99px; }
.preview-brand-text small { font-size: 11px; color: var(--text-muted); }

.design-block { margin-top: 14px; }
.design-label { display: block; font-size: 12.5px; font-weight: 600; color: var(--text-2); margin-bottom: 8px; }

.logo-picker-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.logo-choice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 7px 8px;
  width: 78px;
  border-radius: 12px;
  border: 1.5px solid var(--border);
  background: var(--surface);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-2);
  cursor: pointer;
}
.logo-choice.selected {
  border-color: var(--brand);
  background: var(--brand-tint);
  color: var(--brand);
}
.logo-thumb { width: 40px; height: 40px; border-radius: 10px; object-fit: cover; }
.upload-choice { border-style: dashed; }
.upload-plus {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--surface-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  color: var(--text-2);
}

.accent-row { display: flex; flex-wrap: wrap; gap: 8px; }
.accent-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: var(--r-pill);
  border: 1.5px solid var(--border);
  background: var(--surface);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
}
.accent-pill.selected { border-color: var(--text); color: var(--text); background: var(--surface-muted); }
.accent-dot { width: 12px; height: 12px; border-radius: 50%; }

.theme-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.theme-opt {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 11px 12px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}
.theme-opt.selected { border-color: var(--brand); background: var(--brand-tint); }
.swatch-row { display: flex; gap: 5px; }
.swatch-dot { width: 14px; height: 14px; border-radius: 50%; border: 1px solid rgb(0 0 0 / 12%); }
.theme-name { font-size: 13.5px; font-weight: 700; }
.theme-desc { font-size: 12px; color: var(--text-2); line-height: 1.4; }

.action-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 6px; }

/* Safety Checklist & Ringi */
.safety-list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--border); }
.safety-item { display: flex; align-items: center; gap: 11px; padding: 11px 0; border-bottom: 1px solid var(--border); font-size: 14.5px; }
.safety-mark { width: 24px; height: 24px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.safety-mark.ok { background: var(--success-tint); color: var(--success); }
.safety-mark.fail { background: var(--hanko-tint); color: var(--hanko); }
.safety-text { flex: 1; }
.safety-state { font-size: 12.5px; font-weight: 600; }
.safety-state.ok { color: var(--success); }
.safety-state.fail { color: var(--hanko); }
.harden-cta-row { margin-top: 16px; }
.tech-disclosure { margin-top: 14px; font-size: 13px; color: var(--text-2); }
.tech-disclosure summary { cursor: pointer; font-weight: 600; color: var(--text-muted); }
.tech-log-list { margin-top: 10px; display: flex; flex-direction: column; gap: 8px; }
.tech-log-row { padding: 10px 12px; border-radius: 10px; background: var(--surface-muted); border: 1px solid var(--border); }
.tech-log-top { display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; }
.tech-cmd { display: block; margin-top: 4px; font-family: var(--font-mono); font-size: 11.5px; color: var(--text-2); word-break: break-all; }
.tech-detail { margin-top: 4px; font-size: 12.5px; color: var(--text-2); }

.ringi-paper {
  background: #fffdf8;
  border: 1px solid #d9d1c0;
  border-radius: var(--r-card);
  padding: 22px;
  box-shadow: var(--card-shadow);
}
.ringi-paper.locked { opacity: 0.58; }
.ringi-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.ringi-title-group { display: flex; align-items: center; gap: 12px; }
.ringi-app-logo { width: 48px; height: 48px; border-radius: 12px; object-fit: cover; border: 1px solid var(--border); }
.ringi-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 18px;
  margin: 16px 0 18px;
  padding: 14px 0;
  border-top: 1px solid #e7dfd0;
  border-bottom: 1px solid #e7dfd0;
}
.ringi-meta-grid dt { font-size: 12px; color: var(--text-muted); }
.ringi-meta-grid dd { margin: 2px 0 0; font-size: 14.5px; font-weight: 600; }
.ringi-controls { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.ringi-inputs { display: flex; align-items: flex-end; gap: 12px; flex: 1; min-width: 240px; }
.mgr-auth-badge {
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--brand-tint);
  color: var(--brand);
  font-size: 13px;
  font-weight: 600;
}
.mini-field { display: flex; flex-direction: column; gap: 5px; flex: 1; }
.mini-field span { font-size: 12.5px; font-weight: 600; color: var(--text-2); }
.pin-field { max-width: 190px; }

/* Step 4 & Master-Detail Your Apps */
.ready-split,
.apps-master-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 24px;
  align-items: start;
}

.ready-card { padding: 24px; }
.ready-header-row { display: flex; align-items: center; gap: 14px; }
.ready-app-logo { width: 60px; height: 60px; border-radius: 16px; object-fit: cover; border: 1px solid var(--border); }
.ready-title { margin-top: 6px; font-size: 21px; font-weight: 700; line-height: 1.3; }
.ready-dept { margin-top: 2px; font-size: 14px; color: var(--text-2); }

.qr-share-box {
  margin-top: 16px;
  padding: 15px;
  border-radius: 14px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: 15px;
}
.qr-img { width: 108px; height: 108px; border-radius: 10px; background: #fff; padding: 6px; border: 1px solid var(--border); flex-shrink: 0; }
.qr-img-sm { width: 86px; height: 86px; border-radius: 10px; background: #fff; padding: 5px; border: 1px solid var(--border); flex-shrink: 0; }
.qr-copy { min-width: 0; flex: 1; }
.qr-label { font-size: 13px; font-weight: 600; }
.url-copy-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  min-width: 0;
}
.app-link-mono {
  display: block;
  font-size: 13px;
  color: var(--brand);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
}
.copy-pill-btn {
  flex-shrink: 0;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-2);
  border-radius: 8px;
  padding: 3px 9px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.copy-pill-btn:hover {
  border-color: var(--brand);
  color: var(--brand);
}
.pin-hint { margin-top: 5px; font-size: 12.5px; color: var(--text-2); }
.ready-actions, .mini-action-row { margin-top: 16px; display: flex; flex-wrap: wrap; gap: 8px; }
.mini-action-row { margin-top: 10px; }

.phone-preview-col { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.sticky-phone { position: sticky; top: 76px; }
.phone-preview-head { display: inline-flex; align-items: center; gap: 8px; }
.mini-phone-logo { width: 22px; height: 22px; border-radius: 6px; object-fit: cover; }
.phone-caption { font-size: 12.5px; color: var(--text-muted); font-weight: 600; }
.phone-bezel {
  width: 344px;
  height: 640px;
  border-radius: 34px;
  padding: 10px;
  background: #1f2723;
  box-shadow: 0 18px 40px -20px rgb(20 35 28 / 45%);
}
.phone-iframe { width: 100%; height: 100%; border: none; border-radius: 24px; background: var(--canvas); }

/* Tab 2: Your Apps */
.town-banner { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
.town-banner-left { display: flex; align-items: center; gap: 14px; }
.town-crest-lg { width: 46px; height: 46px; object-fit: contain; border-radius: 50%; }
.town-crest-xl { width: 58px; height: 58px; object-fit: contain; border-radius: 50%; }
.town-heading { font-size: 22px; font-weight: 700; line-height: 1.3; }
.town-subline { font-size: 13.5px; color: var(--text-2); }

.apps-left-col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.apps-selector-list { display: flex; flex-direction: column; gap: 8px; }

.app-list-row {
  padding: 12px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  transition: border-color var(--quick) ease, background var(--quick) ease;
}
.app-list-row:hover {
  border-color: var(--brand-border);
}
.app-list-row.active {
  border-color: var(--brand);
  background: var(--surface-tint);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 12%, transparent);
}
.app-row-logo {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border);
}
.app-row-body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 5px; }
.app-row-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.app-row-title { font-size: 15px; font-weight: 700; line-height: 1.3; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.app-row-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.app-dept { font-size: 12px; font-weight: 600; color: var(--text-muted); margin-right: 2px; }
.status-indicator { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 600; color: var(--text-2); flex-shrink: 0; }
.status-indicator .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-muted); }
.status-indicator.live { color: var(--success); }
.status-indicator.live .dot { background: var(--success); }
.row-open-link {
  flex-shrink: 0;
  padding: 6px 11px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.row-open-link:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.manage-stack { display: flex; flex-direction: column; gap: 16px; }
.detail-head-brand { display: flex; align-items: center; gap: 12px; }
.detail-logo { width: 46px; height: 46px; border-radius: 12px; object-fit: cover; border: 1px solid var(--border); }
.head-right-pills { display: inline-flex; align-items: center; gap: 8px; }

.inline-design-panel {
  margin-bottom: 14px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--canvas);
  border: 1px solid var(--border);
}
.design-save-row { margin-top: 14px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }

.day2-row { display: flex; gap: 10px; }
.day2-ok {
  margin-top: 10px;
  padding: 10px 13px;
  border-radius: 10px;
  background: var(--success-tint);
  border: 1px solid var(--success-border);
  color: var(--success);
  font-size: 13.5px;
  font-weight: 600;
}
.shadow-plan-box { margin-top: 12px; padding: 14px; border-radius: 12px; background: var(--surface-tint); border: 1px solid var(--brand-border); }
.shadow-plan-title { font-size: 14px; font-weight: 700; }
.shadow-apply-row { margin-top: 12px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.inline-pin { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-2); }
.pin-sm { width: 96px; padding: 6px 10px; font-size: 14px; }
.rollback-row { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.rollback-label { font-size: 12.5px; color: var(--text-muted); }

.activity-list { list-style: none; margin: 0; padding: 0; }
.activity-item { padding: 9px 0; border-bottom: 1px solid var(--border); }
.activity-item:last-child { border-bottom: none; }
.act-top { display: flex; justify-content: space-between; gap: 8px; font-size: 13.5px; }
.act-action { font-weight: 600; }
.act-time { font-size: 12px; color: var(--text-muted); }
.act-detail { margin-top: 2px; font-size: 12.5px; color: var(--text-2); }

/* Tab 3: Town & Staff */
.town-workspace { display: flex; flex-direction: column; gap: 26px; }
.town-profile-card { padding: 22px 24px; }
.town-profile-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.town-info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px 18px;
  margin: 18px 0 0;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}
.town-info-grid dt { font-size: 12px; color: var(--text-muted); }
.town-info-grid dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; }

.town-edit-form { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--border); }
.edit-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }

.town-sub-section { display: flex; flex-direction: column; gap: 12px; }
.dept-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.dept-card { padding: 16px 18px; display: flex; flex-direction: column; gap: 5px; }
.dept-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dept-name { font-size: 15.5px; }
.dept-meta { font-size: 12.5px; color: var(--text-muted); }
.dept-desc { font-size: 13.5px; color: var(--text-2); }

.staff-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.staff-card { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
.staff-card.current { border-color: var(--brand); background: var(--surface-tint); }
.staff-card-top { display: flex; align-items: flex-start; gap: 12px; }
.staff-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--surface-muted);
  color: var(--text);
  font-weight: 700;
  font-size: 15px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.staff-avatar.manager { background: var(--brand); color: #ffffff; }
.staff-meta { min-width: 0; flex: 1; }
.staff-name-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.staff-dept { margin-top: 2px; font-size: 13px; color: var(--text-2); }
.staff-email { margin-top: 2px; font-size: 12px; color: var(--text-muted); word-break: break-all; }
.staff-actions { display: flex; justify-content: flex-end; gap: 8px; align-items: center; }
.staff-locked-card {
  padding: 20px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.footer-sovereignty { font-variant-numeric: tabular-nums; }

/* Footer & Modals */
.studio-footer { border-top: 1px solid var(--border); padding: 16px 20px; font-size: 12.5px; color: var(--text-muted); }
.footer-inner { max-width: 1080px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.footer-links { display: inline-flex; align-items: center; gap: 8px; }
.footer-link-btn { background: transparent; border: none; padding: 2px 4px; font-size: 12.5px; color: var(--text-2); text-decoration: underline; text-underline-offset: 3px; }
.footer-link-btn:hover { color: var(--brand); }

.modal-backdrop { position: fixed; inset: 0; z-index: 50; background: rgb(20 32 26 / 45%); display: flex; align-items: center; justify-content: center; padding: 20px; }
.modal-sheet {
  width: 100%;
  max-width: 680px;
  max-height: 86vh;
  background: var(--surface);
  border-radius: var(--r-sheet);
  border: 1px solid var(--border);
  box-shadow: var(--sheet-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.login-sheet { max-width: 480px; }
.login-head-title { display: flex; align-items: center; gap: 9px; font-size: 15px; }
.modal-header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--border); background: var(--canvas); }
.modal-tabs { display: flex; gap: 6px; }
.modal-tab { border: none; background: transparent; padding: 6px 12px; border-radius: 10px; font-size: 13.5px; font-weight: 600; color: var(--text-2); }
.modal-tab.active { background: var(--surface); color: var(--brand); box-shadow: 0 1px 2px rgb(24 40 32 / 8%); }
.modal-body { padding: 18px 20px 22px; overflow-y: auto; display: flex; flex-direction: column; gap: 13px; }

.quick-staff-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.quick-staff-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 9px 11px;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--canvas);
  font-size: 12.5px;
  font-weight: 600;
  text-align: left;
}
.quick-staff-btn.selected { border-color: var(--brand); background: var(--brand-tint); color: var(--brand); }
.quick-staff-btn small { font-size: 11px; color: var(--text-muted); font-weight: 500; }
.login-err { font-size: 13px; color: var(--hanko); font-weight: 600; }

.install-preview-row { display: flex; align-items: center; gap: 14px; }
.install-big-logo { width: 58px; height: 58px; border-radius: 15px; object-fit: cover; border: 1px solid var(--border); }

.tech-summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.tech-kv { padding: 10px 12px; border-radius: 10px; background: var(--surface-muted); display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.tech-kv span { font-size: 11.5px; color: var(--text-muted); }
.settings-form { display: flex; flex-direction: column; gap: 12px; }
.check-inline { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.modal-footer-row { display: flex; align-items: center; gap: 10px; }
.saved-msg { font-size: 13px; color: var(--success); font-weight: 600; }
.modal-intro { font-size: 13.5px; color: var(--text-2); }
.spec-code-block { border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
.spec-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; background: var(--surface-muted); font-size: 12.5px; }
.code-pre { margin: 0; padding: 12px; font-family: var(--font-mono); font-size: 12px; line-height: 1.5; overflow-x: auto; max-height: 360px; background: #fbfaf7; }

.brain-bar { display: flex; gap: 8px; }
.brain-stats { font-size: 12px; color: var(--text-muted); }
.brain-list { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
.brain-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; text-align: left; background: var(--surface); border: none; border-bottom: 1px solid var(--border); font-size: 13.5px; }
.brain-item:last-child { border-bottom: none; }
.brain-item:hover { background: var(--surface-tint); }
.brain-item-title { font-weight: 600; }
.brain-item-slug { font-size: 11.5px; color: var(--text-muted); }
.brain-reader { display: flex; flex-direction: column; gap: 10px; }
.brain-doc-title { font-size: 17px; font-weight: 700; }
.backlinks-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-2); }
.wikilink-btn { border: 1px solid var(--brand-border); background: var(--brand-tint); color: var(--brand); border-radius: var(--r-pill); padding: 2px 9px; font-size: 12px; }
.brain-markdown { font-size: 13.5px; line-height: 1.65; }
.brain-markdown :deep(.wikilink) { color: var(--brand); font-weight: 600; }

/* Tab 3: Town & Staff — Real Municipality Hero, Photos, Offline Map & Telemetry */
.town-profile-card.has-hero { padding: 0; overflow: hidden; }
.town-hero-banner {
  position: relative;
  height: 224px;
  background: #1c2e26;
  overflow: hidden;
}
.town-hero-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 45%;
  display: block;
}
.town-hero-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgb(14 24 20 / 35%) 0%, rgb(14 24 20 / 12%) 38%, rgb(14 24 20 / 78%) 100%);
}
.town-hero-top-bar {
  position: absolute;
  top: 14px;
  left: 18px;
  right: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.demo-sandbox-pill,
.jis-code-pill {
  padding: 4px 10px;
  border-radius: var(--r-pill);
  font-size: 11.5px;
  font-weight: 600;
  color: #ffffff;
  background: rgb(18 30 24 / 68%);
  backdrop-filter: blur(8px);
  border: 1px solid rgb(255 255 255 / 22%);
}
.town-hero-bottom {
  position: absolute;
  left: 20px;
  right: 20px;
  bottom: 16px;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.hero-crest {
  background: rgb(255 255 255 / 92%);
  padding: 3px;
  box-shadow: 0 4px 14px rgb(0 0 0 / 28%);
}
.hero-kicker { font-size: 12px; font-weight: 600; color: rgb(255 255 255 / 86%); }
.hero-town-heading { font-size: 26px; font-weight: 800; line-height: 1.2; color: #ffffff; text-shadow: 0 2px 10px rgb(0 0 0 / 35%); }
.hero-town-subline { margin-top: 2px; font-size: 13px; color: rgb(255 255 255 / 90%); }
.hero-edit-btn { background: rgb(255 255 255 / 92%); border-color: transparent; color: var(--text); }
.hero-edit-btn:hover { background: #ffffff; }

.town-card-body { padding: 20px 22px 22px; }

.town-place-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 16px;
  align-items: start;
}
.town-photo-col { display: flex; flex-direction: column; gap: 8px; }
.town-photo-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.town-figure {
  margin: 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--canvas);
}
.town-sub-photo { width: 100%; height: 142px; object-fit: cover; display: block; }
.town-figure figcaption {
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}
.photo-credit { font-size: 11px; color: var(--text-muted); }

.town-map-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.map-img-link {
  position: relative;
  display: block;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border);
}
.town-map-img { width: 100%; height: 170px; object-fit: cover; display: block; }
.map-offline-chip {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 3px 9px;
  border-radius: var(--r-pill);
  font-size: 11px;
  font-weight: 600;
  background: rgb(255 255 255 / 92%);
  color: var(--text);
  border: 1px solid var(--border);
}
.map-links-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.machine-telemetry-bar {
  margin-top: 16px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px 14px;
}
.tele-item { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.tele-label { font-size: 11px; color: var(--text-muted); font-weight: 600; }
.tele-item strong { font-size: 12.5px; color: var(--text); overflow-wrap: anywhere; }
.tele-zero { color: var(--success) !important; }

.preset-picker-bar { margin-bottom: 16px; padding-bottom: 14px; border-bottom: 1px solid var(--border); }
.preset-chips { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.preset-chip {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1.5px solid var(--border);
  background: var(--canvas);
  text-align: left;
  font-size: 13px;
}
.preset-chip span { font-size: 11.5px; color: var(--text-muted); }
.preset-chip.active { border-color: var(--brand); background: var(--brand-tint); color: var(--brand); }

.ui-blueprint-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--brand-tint);
  border: 1px solid var(--brand-border);
}
.ui-bp-badge {
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
  background: var(--brand);
  padding: 2px 10px;
  border-radius: 99px;
}
.ui-bp-chip {
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
  background: var(--surface);
  border: 1px solid var(--brand-border);
  padding: 2px 9px;
  border-radius: 99px;
}
.design-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.ai-logo-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.ai-logo-btn {
  border-color: var(--brand-border);
  color: var(--brand);
  background: var(--brand-tint);
}
.ai-edit-preview {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  margin-bottom: 10px;
  border-radius: 10px;
  background: var(--success-tint);
  border: 1px solid var(--success-border);
  font-size: 12.5px;
  color: var(--success);
  font-weight: 600;
}

.danger-zone-card {
  border-color: var(--hanko-border);
  background: color-mix(in srgb, var(--hanko-tint) 38%, var(--surface));
}
.danger-zone-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.btn-danger-outline {
  border: 1px solid var(--hanko-border);
  background: var(--surface);
  color: var(--hanko);
  border-radius: var(--r-control);
  font-weight: 700;
}
.btn-danger-outline:hover {
  background: var(--hanko);
  border-color: var(--hanko);
  color: #ffffff;
}

/* === Step 3: 3 AI Logos + 3 Visual App Proposals & Step 4 Building Stage === */
.generating-stage {
  padding: 36px 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}
.gen-mascot-img {
  width: 96px;
  height: 96px;
  object-fit: contain;
}
.gen-sub {
  max-width: 520px;
  font-size: 13.5px;
  color: var(--text-2);
}
.gen-skeleton-row {
  margin-top: 8px;
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.gen-skel-box {
  height: 150px;
  border-radius: 14px;
  background: linear-gradient(90deg, var(--surface-muted) 25%, var(--canvas) 50%, var(--surface-muted) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.6s infinite linear;
  border: 1px solid var(--border);
}
@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
.build-progress-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  text-align: left;
  width: 100%;
  max-width: 420px;
}
.build-progress-list li {
  padding: 9px 14px;
  border-radius: 10px;
  background: var(--canvas);
  border: 1px solid var(--border);
  font-size: 13.5px;
  color: var(--text-muted);
}
.build-progress-list li.done {
  background: var(--brand-tint);
  border-color: var(--brand-border);
  color: var(--brand);
  font-weight: 700;
}

.logo-proposals-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.logo-proposal-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px 12px;
  border-radius: 16px;
  border: 1.5px solid var(--border);
  background: var(--canvas);
  cursor: pointer;
  transition: border-color 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease;
}
.logo-proposal-card:hover {
  border-color: var(--brand-border);
  transform: translateY(-2px);
}
.logo-proposal-card.selected {
  border-color: var(--brand);
  background: var(--brand-tint);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 16%, transparent);
}
.logo-prop-img-wrap {
  position: relative;
  width: 112px;
  height: 112px;
}
.logo-prop-img {
  width: 112px;
  height: 112px;
  border-radius: 24px;
  object-fit: cover;
  border: 1px solid var(--border);
  background: #ffffff;
  box-shadow: 0 6px 16px -8px rgb(20 35 28 / 22%);
}
.selected-check-badge {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--surface);
}
.logo-prop-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
}
.logo-prop-provider {
  font-size: 11px;
  color: var(--text-muted);
  background: var(--surface);
  border: 1px solid var(--border);
  padding: 1px 8px;
  border-radius: 99px;
}

.visual-proposals-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.visual-proposal-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 16px;
  border: 1.5px solid var(--border);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease;
}
.visual-proposal-card:hover {
  border-color: var(--brand-border);
  transform: translateY(-2px);
}
.visual-proposal-card.selected {
  border-color: var(--brand);
  background: var(--surface-tint);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 16%, transparent);
}
.mini-app-screen {
  border: 1.5px solid var(--border);
  border-radius: 12px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.mini-screen-bar {
  display: flex;
  align-items: center;
  gap: 7px;
}
.mini-screen-logo {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  object-fit: cover;
  border: 1px solid var(--border);
  flex-shrink: 0;
}
.mini-screen-title-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.mini-line-accent {
  width: 44%;
  height: 4px;
  border-radius: 99px;
}
.mini-line-dark {
  width: 78%;
  height: 6px;
  border-radius: 99px;
  background: #23312b;
  opacity: 0.72;
}
.mini-screen-pill {
  width: 26px;
  height: 12px;
  border-radius: 99px;
  opacity: 0.85;
}
.mini-alert-strip {
  font-size: 9.5px;
  font-weight: 700;
  padding: 3px 6px;
  border-radius: 6px;
  border: 1px solid;
  background: rgb(255 255 255 / 70%);
}
.mini-kpi-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}
.mini-kpi-box {
  height: 24px;
  border-radius: 6px;
  background: #ffffff;
  border: 1px solid var(--border);
}
.mini-card-mock {
  background: #ffffff;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 7px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mini-progress-bar {
  height: 5px;
  border-radius: 99px;
  background: #e6e2d8;
  overflow: hidden;
}
.mini-progress-bar span {
  display: block;
  height: 100%;
  border-radius: 99px;
}
.mini-btn-mock {
  height: 16px;
  border-radius: 6px;
  opacity: 0.9;
}
.visual-prop-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.visual-prop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 14px;
}
.visual-prop-desc {
  font-size: 12.5px;
  line-height: 1.48;
  color: var(--text-2);
}
.visual-prop-features {
  list-style: none;
  margin: 2px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
}

@media (max-width: 920px) {
  .logo-proposals-grid,
  .visual-proposals-grid,
  .gen-skeleton-row {
    grid-template-columns: 1fr;
  }
  .town-place-grid { grid-template-columns: 1fr; }
  .machine-telemetry-bar { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .preset-chips { grid-template-columns: 1fr; }
  .ready-split,
  .apps-master-detail {
    grid-template-columns: 1fr;
  }
  .sticky-phone {
    position: static;
  }
  .phone-bezel {
    width: 100%;
    max-width: 360px;
  }
  .town-info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* === Software Factory Security Center, Shadow Proof, Lifecycle & GBrain Loop === */
.banner-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fleet-audit-banner {
  margin-bottom: 16px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--success-tint);
  border: 1px solid var(--success-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.fleet-audit-banner.warn {
  background: var(--warning-tint);
  border-color: var(--warning-border);
}
.fleet-audit-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.fleet-audit-headline {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--success);
  font-size: 14px;
}
.fleet-audit-banner.warn .fleet-audit-headline { color: var(--warning); }
.fleet-audit-sub { font-size: 12px; color: var(--text-2); }
.fleet-audit-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.fleet-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 10px;
  border-radius: var(--r-pill);
  border: 1px solid var(--success-border);
  background: var(--surface);
  font-size: 12px;
  color: var(--text);
}
.fleet-chip strong { color: var(--success); }
.fleet-chip.fail { border-color: var(--hanko-border); }
.fleet-chip.fail strong { color: var(--hanko); }

.app-row-badges { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; }
.audit-mini-pill {
  padding: 1px 7px;
  border-radius: var(--r-pill);
  font-size: 11px;
  font-weight: 700;
  color: var(--success);
  background: var(--success-tint);
  border: 1px solid var(--success-border);
}
.status-indicator.paused { color: var(--warning); }
.status-indicator.paused .dot { background: #d97706; }

.ops-governance-bar {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.ops-pill {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
}
.ops-pill.ok { color: var(--success); }
.ops-actions { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }

.inline-audit-report {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--canvas);
  border: 1px solid var(--border);
}
.inline-audit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  color: var(--success);
  margin-bottom: 8px;
}
.mini-probe-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.mini-probe-row { display: flex; align-items: center; gap: 8px; font-size: 12.5px; }
.mini-probe-mark {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
  flex-shrink: 0;
}
.mini-probe-mark.ok { background: var(--success-tint); color: var(--success); }
.mini-probe-mark.fail { background: var(--hanko-tint); color: var(--hanko); }
.mini-probe-title { flex: 1; color: var(--text); }
.mini-probe-code { font-size: 11.5px; color: var(--text-muted); }

.shadow-proof-chips {
  margin-top: 9px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.proof-chip {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text-2);
}
.proof-chip.ok {
  border-color: var(--success-border);
  background: var(--success-tint);
  color: var(--success);
}
.proof-chip.warn {
  border-color: var(--warning-border);
  background: var(--warning-tint);
  color: var(--warning);
}

.version-timeline {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
.version-head { margin-bottom: 8px; }
.version-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.version-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--canvas);
  border: 1px solid var(--border);
  font-size: 12.5px;
  flex-wrap: wrap;
}
.version-item.current {
  border-color: var(--brand-border);
  background: var(--surface-tint);
}
.ver-info { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; }
.ver-summary { color: var(--text); font-weight: 500; }
.ver-right { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; }

.gbrain-loop-note {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--border);
  font-size: 12px;
  color: var(--text-muted);
}

/* Distinct Architectural Miniatures in Step 3 */
.mini-app-screen.arch-interactive-map {
  background: #0b1220 !important;
  color: #f8fafc;
}
.mini-dark-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
}
.mini-dark-title {
  height: 7px;
  flex: 1;
  border-radius: 4px;
  background: rgba(248, 250, 252, 0.72);
}
.mini-pulse-pill {
  font-size: 8px;
  font-weight: 800;
  padding: 2px 5px;
  border-radius: 999px;
  background: #ef4444;
  color: #fff;
}
.mini-radar-split {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 6px;
  margin-top: 6px;
}
.mini-radar-canvas {
  position: relative;
  height: 66px;
  border-radius: 8px;
  background: radial-gradient(circle at 46% 52%, rgba(239, 68, 68, 0.22), #111b2e 68%);
  border: 1px solid rgba(148, 163, 184, 0.22);
  overflow: hidden;
}
.radar-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 1px dashed rgba(248, 113, 113, 0.4);
}
.radar-ring.r1 { width: 32px; height: 32px; }
.radar-ring.r2 { width: 58px; height: 58px; }
.radar-pin {
  position: absolute;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ef4444;
  box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.35);
}
.radar-pin.p1 { left: 32%; top: 28%; }
.radar-pin.p2 { left: 58%; top: 55%; }
.radar-pin.p3.safe { left: 26%; top: 68%; background: #10b981; box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.3); }
.mini-radar-feed { display: flex; flex-direction: column; gap: 5px; }
.mini-dark-card {
  height: 18px;
  border-radius: 5px;
  background: #17233a;
  border-left: 3px solid #64748b;
}
.mini-dark-card.urgent { border-left-color: #ef4444; background: #261620; }

.mini-app-screen.arch-botanical-rings { background: #eef6f0 !important; }
.mini-bot-bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; }
.mini-bot-pill { font-size: 9px; font-weight: 700; color: #166534; background: #dcfce7; padding: 2px 7px; border-radius: 999px; }
.mini-rings-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.mini-ring-tile {
  background: #fff;
  border-radius: 8px;
  padding: 6px;
  border: 1px solid #d1e7d7;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.mini-svg-ring {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 4px solid #e2e8f0;
}
.mini-svg-ring.high { border-color: #0284c7 #0284c7 #0284c7 #e2e8f0; }
.mini-svg-ring.low { border-color: #ea580c #e2e8f0 #e2e8f0 #e2e8f0; }
.mini-ring-btn { height: 10px; width: 100%; border-radius: 4px; background: #15803d; }
.mini-ring-btn.warn { background: #ea580c; }

.mini-app-screen.arch-split-command { background: #f1f5f9 !important; }
.mini-navy-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #0f172a;
  padding: 5px 7px;
  border-radius: 7px;
  border-bottom: 2px solid #dc2626;
  margin-bottom: 6px;
}
.mini-navy-chip { font-size: 9px; font-weight: 800; color: #fff; background: #dc2626; padding: 1px 6px; border-radius: 4px; }
.mini-split-body { display: grid; grid-template-columns: 0.9fr 1.3fr; gap: 6px; }
.mini-rail {
  background: #fff;
  border-radius: 6px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border: 1px solid #cbd5e1;
}
.mini-rail-bar { display: block; height: 7px; border-radius: 4px; background: #059669; }
.mini-rail-bar.warn { background: #dc2626; }
.mini-deck { display: flex; flex-direction: column; gap: 5px; }
.mini-deck-card { height: 24px; border-radius: 6px; background: #fff; border: 1px solid #cbd5e1; border-left: 3px solid #0f172a; }
.mini-deck-card.urgent { border-left-color: #dc2626; background: #fef2f2; }

.mini-app-screen.arch-schedule-grid { background: #f4f6fa !important; }
.mini-sched-badge { font-size: 9px; font-weight: 700; color: #1e3a8a; background: #dbeafe; padding: 2px 6px; border-radius: 999px; }
.mini-lanes { display: flex; flex-direction: column; gap: 5px; margin-top: 6px; }
.mini-lane { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.mini-lane .slot { height: 17px; border-radius: 5px; }
.mini-lane .slot.open { background: #ccfbf1; border: 1px solid #0d9488; }
.mini-lane .slot.busy { background: #e0e7ff; border: 1px solid #4338ca; }

.mini-app-screen.arch-photo-dispatch { background: #f5f4f0 !important; }
.mini-charcoal-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #1c1917;
  padding: 4px 7px;
  border-radius: 7px;
  border-bottom: 2px solid #d97706;
  margin-bottom: 6px;
}
.mini-amber-dot { width: 10px; height: 10px; border-radius: 50%; background: #d97706; }
.mini-kanban-cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
.mini-kcol { background: #fff; border-radius: 6px; padding: 4px; border: 1px solid #d6d3d1; display: flex; flex-direction: column; gap: 4px; }
.mini-photo-box { height: 28px; border-radius: 4px; background: linear-gradient(135deg, #d97706, #92400e); }
.mini-photo-box.alt { background: linear-gradient(135deg, #334155, #64748b); }
.mini-photo-box.ok { background: linear-gradient(135deg, #15803d, #22c55e); }
.mini-kline { height: 6px; border-radius: 3px; background: #e7e5e4; }

.mini-app-screen.arch-alert-timeline { background: #ffffff !important; }
.mini-crimson-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #991b1b;
  color: #fff;
  padding: 4px 7px;
  border-radius: 7px;
  margin-bottom: 7px;
}
.mini-crimson-tag { font-size: 9px; font-weight: 700; }
.mini-timeline-list { display: flex; flex-direction: column; gap: 5px; border-left: 2px solid #e2e8f0; margin-left: 5px; padding-left: 8px; }
.mini-tl-row { display: flex; align-items: center; gap: 5px; position: relative; }
.tl-dot { position: absolute; left: -13px; width: 8px; height: 8px; border-radius: 50%; }
.tl-dot.red { background: #dc2626; }
.tl-dot.amber { background: #d97706; }
.tl-dot.green { background: #059669; }
.mini-tl-card { height: 16px; flex: 1; border-radius: 5px; background: #f8fafc; border: 1px solid #e2e8f0; }

.bespoke-built-banner {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 16px;
  background: #ecfdf5;
  border-color: #a7f3d0;
  color: #065f46;
  font-size: 13px;
  font-weight: 600;
}
.bespoke-pill,
.bespoke-mini-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: #eef2ff;
  color: #3730a3;
  border: 1px solid #c7d2fe;
}
.bespoke-regen-box {
  margin-top: 10px;
  padding-top: 12px;
  border-top: 1px dashed var(--border);
}
.regen-controls-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.regen-arch-select {
  min-width: 195px;
  font-size: 12.5px;
}
.regen-note-input {
  flex: 1;
  min-width: 180px;
  font-size: 12.5px;
}

@media (max-width: 680px) {
  .topbar-inner {
    padding: 10px 14px;
    flex-wrap: wrap;
    row-gap: 8px;
  }
  .brand-sub { display: none; }
  .main-nav {
    order: 3;
    width: 100%;
    justify-content: center;
  }
  .nav-pill {
    flex: 1;
    justify-content: center;
    padding: 7px 8px;
    font-size: 12.5px;
  }
  .section-head { flex-direction: column; gap: 2px; }
  .proposal-grid,
  .apps-list-grid,
  .theme-grid,
  .ringi-meta-grid,
  .tech-summary-grid,
  .town-info-grid,
  .edit-grid-2,
  .dept-grid,
  .staff-grid,
  .quick-staff-list {
    grid-template-columns: 1fr;
  }
  .composer-footer { flex-direction: column; align-items: stretch; }
  .ringi-inputs { flex-direction: column; align-items: stretch; }
  .pin-field { max-width: none; }
  .qr-share-box { flex-direction: column; text-align: center; }
}
</style>
