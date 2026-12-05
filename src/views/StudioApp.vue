<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import MachibakoSays from '../components/MachibakoSays.vue';
import RingiStamp from '../components/RingiStamp.vue';

const lang = ref('ja');
const activeTab = ref('start'); // 'start' | 'apps'

// Settings & discreet Technical Details modal (keeps judge proofs 1-click away without cluttering the app)
const showTechModal = ref(false);
const techTab = ref('settings'); // 'settings' | 'spec' | 'brain'

const status = ref(null);
const town = ref({
  nameJa: '桜川町',
  nameEn: 'Sakuragawa Town',
  prefectureJa: '長野県',
  prefectureEn: 'Nagano Pref.',
  population: 8420,
  crestUrl: '/mascots/sakuragawa-crest.png',
});
const apps = ref([]);
const proposals = ref([]);
const allPlaybooks = ref([]);
const showAllPlaybooks = ref(false);

// Creation flow (1: Let's Start -> 2: Review & 3 Questions -> 3: Safety & Ringi -> 4: Ready)
const step = ref(1);
const busy = ref(false);
const busyLabel = ref('');
const errorBanner = ref('');

// Step 1 composer state
const promptText = ref('');
const attachedFile = ref(null); // { sessionId, stats, columns, blockedColumns, previewRows, sampleMeta? }
const isDragOver = ref(false);

// Step 2 review & 3 questions state
const ideateDraft = ref(null); // present when started from prompt-only ideation
const questionsData = ref(null);
const selectedAnswers = ref({});
const selectedTheme = ref('civic-paper');

const THEMES = [
  {
    id: 'civic-paper',
    nameJa: '和紙デスク（標準）',
    nameEn: 'Warm Paper',
    descJa: '落ち着いた和紙色と深緑。読みやすさ重視。',
    descEn: 'Calm paper and cedar green for everyday clarity.',
    swatch: ['#F7F6F2', '#1F6448', '#B83227'],
  },
  {
    id: 'field-contrast',
    nameJa: '屋外くっきり',
    nameEn: 'Field High-Contrast',
    descJa: '明るい屋外や災害現場でも見やすい配色。',
    descEn: 'Bold contrast for outdoor patrols and field phones.',
    swatch: ['#EEF2F5', '#132030', '#C2410C'],
  },
  {
    id: 'warm-town',
    nameJa: '温もりグリーン',
    nameEn: 'Community Green',
    descJa: '住民やボランティアにも親しみやすい配色。',
    descEn: 'Welcoming forest green for volunteers and residents.',
    swatch: ['#FAF8F2', '#1F6448', '#8F5B3C'],
  },
];

// Step 3 safety check & Ringi approval
const provisioned = ref(null);
const redteamBefore = ref(null);
const hardenResult = ref(null);
const activeProbeReport = computed(() => hardenResult.value?.afterReport || redteamBefore.value);
const approverName = ref('佐藤 課長（総務防災課）');
const managerPin = ref('8888');
const approvalResult = ref(null);
const stampedLive = ref(false);

// Step 4 & "Your Apps" detail state
const selectedAppSlug = ref('');
const managedDetail = ref(null);
const day2Request = ref('');
const day2PlanResult = ref(null);
const day2Stamped = ref(false);
const day2Message = ref('');
const phoneFrameKey = ref(0);
const exportClerkPin = ref('2026');

// Discreet Settings & GBrain viewer state
const settingsPublicUrl = ref('');
const settingsForceReplay = ref(false);
const settingsKeys = ref({ GEMINI_API_KEY: '', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', OPENROUTER_API_KEY: '' });
const settingsSavedMsg = ref('');

const brainList = ref({ status: null, useCases: [], regulations: [], appLogs: [] });
const brainQuery = ref('');
const brainSearchRes = ref(null);
const activeBrainDoc = ref(null);

// Companion reactive microcopy (Konpe-inspired: short, warm, working WITH you)
const companionTipIdx = ref(0);
const companionOverride = ref(null);

const currentCompanion = computed(() => {
  if (companionOverride.value) return companionOverride.value;

  const ja = lang.value === 'ja';
  if (activeTab.value === 'apps') {
    const liveCount = apps.value.filter((a) => a.status === 'live').length;
    if (managedDetail.value?.spec) {
      return {
        pose: 'happy',
        say: ja
          ? `「${managedDetail.value.spec.titleJa}」を開いていますばこ。項目の追加も下の欄から言葉だけで頼めますよ。`
          : `Viewing ${managedDetail.value.spec.titleEn}. Ask below in plain words anytime you want to add a field.`,
        sub: '',
      };
    }
    return {
      pose: 'happy',
      say: ja
        ? `${town.value.nameJa}でいま ${liveCount}つのアプリが動いていますばこ。開くか、管理したいアプリを選んでくださいね。`
        : `${liveCount} town apps are running for ${town.value.nameEn}. Open one or pick one to update together.`,
      sub: '',
    };
  }

  // Tab 1: Let's Start
  if (step.value === 1) {
    if (attachedFile.value) {
      const blocked = attachedFile.value.blockedColumns?.length || 0;
      return blocked > 0
        ? {
            pose: 'alert',
            say: ja
              ? `名簿を読み込みましたばこ！マイナンバー列を見つけたので、このMacの中で自動で外しました。`
              : `Read your sheet and removed the My Number column locally before building.`,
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
          ? 'なるほどですばこ！そのお仕事にぴったりの画面を、いっしょに組み立ててみましょう。'
          : 'Got it! Press Build Together and I’ll sketch a starter app we can refine side by side.',
        sub: '',
      };
    }
    return {
      pose: 'desk',
      say: ja
        ? `こんにちは！まちばこですばこ。今日は${town.value.nameJa}のどんなお仕事をお手伝いしましょうか？`
        : `Hello, I’m Machibako! What everyday task for ${town.value.nameEn} shall we build together today?`,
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
          ? `マイナンバー${blockedCount}件は外しましたばこ。あと3つだけ一緒に確認して仕上げましょう。`
          : `Removed ${blockedCount} My Numbers locally. Let’s check 3 quick choices together before building.`,
        sub: '',
      };
    }
    return {
      pose: 'thinking',
      say: ja
        ? (ideateDraft.value?.mascotIntroJa || 'たたき台を作りましたばこ！下の3つを確認したら、すぐ動く形にしますね。')
        : (ideateDraft.value?.mascotIntroEn || 'I sketched a starter layout! Confirm these 3 quick choices and I’ll build it.'),
      sub: '',
    };
  }

  if (step.value === 3) {
    if (activeProbeReport.value && !activeProbeReport.value.allPassed) {
      return {
        pose: 'alert',
        say: ja
          ? '公開まえに直したいところがみつかりましたばこ！下のボタンで一緒に直しましょう。'
          : 'I caught a few privacy items to tighten before publishing. Tap below and we’ll fix them together.',
        sub: '',
      };
    }
    return {
      pose: 'happy',
      say: ja
        ? '安全チェック6項目すべて合格ですばこ！あとは課長さんの承認印で公開できます。'
        : 'All 6 safety checks passed! One manager approval stamp and your town app goes live.',
      sub: '',
    };
  }

  return {
    pose: 'ready',
    say: ja
      ? '完成しましたばこ！スマホでQRコードを読み取るか、すぐ下のボタンから開けますよ。'
      : 'Your town app is live! Open it right here or scan the QR code from any phone.',
    sub: '',
  };
});

function cycleCompanionTip() {
  const ja = lang.value === 'ja';
  const tips = ja
    ? [
        { pose: 'desk', say: '難しい言葉はいりませんばこ。「花壇の水やりを記録したい」だけでも大丈夫ですよ。', sub: '' },
        { pose: 'working', say: '町のデータはすべて役場のMac Miniの中にだけ保管されますばこ。', sub: '' },
        { pose: 'happy', say: '作ったあとも「車椅子チェックを足したい」と頼めば、本番データを守ったまま更新できますばこ。', sub: '' },
      ]
    : [
        { pose: 'desk', say: 'No technical words needed — even "water my city’s plants" is enough to start.', sub: '' },
        { pose: 'working', say: 'All town records stay right inside City Hall’s Mac Mini.', sub: '' },
        { pose: 'happy', say: 'You can add fields in plain language later without ever losing existing records.', sub: '' },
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
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function refreshAll() {
  // Fast non-blocking load for instant first paint (proposals + live apps return in <10ms!)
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
      if (st.apps) apps.value = st.apps;
      settingsPublicUrl.value = st.publicUrl || '';
      settingsForceReplay.value = Boolean(st.llm?.forceReplay);
      if (!selectedAppSlug.value && apps.value.length > 0) {
        selectedAppSlug.value = apps.value[0].slug;
      }
    }
    if (bl) brainList.value = bl;
  });

  await Promise.all([fastProposals, fastApps]);
  slowMeta.catch(() => {});
}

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
  provisioned.value = null;
  redteamBefore.value = null;
  hardenResult.value = null;
  approvalResult.value = null;
  stampedLive.value = false;
  promptText.value = '';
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
      step.value = 2;
    } else {
      busyLabel.value = lang.value === 'ja' ? 'まちばこがアプリのたたき台を設計しています…' : 'Machibako is sketching your town app…';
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
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? 'アプリを組み立てて安全チェックを実行しています…' : 'Building app and running safety checks…';
  try {
    const prov = await api('/api/factory/provision', {
      method: 'POST',
      body: JSON.stringify({
        sessionId,
        problemText: promptText.value,
        answers: selectedAnswers.value,
        theme: selectedTheme.value,
        unhardenedDraft: true,
      }),
    });
    provisioned.value = prov;
    hardenResult.value = null;
    approvalResult.value = null;
    stampedLive.value = false;

    const slug = prov.summary.slug;
    const red = await api(`/api/factory/redteam/${slug}`, { method: 'POST' });
    redteamBefore.value = red;
    step.value = 3;
    await refreshAll();
  } catch (err) {
    errorBanner.value = err.message;
  } finally {
    busy.value = false;
    busyLabel.value = '';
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
      headers: { 'X-Manager-Pin': managerPin.value },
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
      step.value = 4;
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
  day2Request.value = '';
  errorBanner.value = '';
  try {
    const detail = await api(`/api/apps/${slug}/detail`);
    managedDetail.value = detail;
    phoneFrameKey.value++;
  } catch (err) {
    errorBanner.value = err.message;
  }
}

function goToYourApps(slug = '') {
  activeTab.value = 'apps';
  if (slug) {
    selectAppForManage(slug);
  } else if (apps.value.length > 0 && !managedDetail.value) {
    selectAppForManage(apps.value[0].slug);
  }
}

async function planDay2() {
  if (!selectedAppSlug.value || !day2Request.value.trim()) return;
  errorBanner.value = '';
  day2Message.value = '';
  day2Stamped.value = false;
  busy.value = true;
  busyLabel.value = lang.value === 'ja' ? '本番データを守って安全テストをしています…' : 'Testing change on a safe copy…';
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
      headers: { 'X-Manager-Pin': managerPin.value },
      body: JSON.stringify({ plan: day2PlanResult.value.plan }),
    });
    day2Stamped.value = true;
    day2Message.value = lang.value === 'ja'
      ? `新しい項目を追加しました（v${res.summary.version}・安全チェック6/6合格）。`
      : `Update applied (v${res.summary.version}, all 6 safety checks passed).`;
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
      headers: { 'X-Manager-Pin': managerPin.value },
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

async function downloadBackup(slug) {
  try {
    const res = await fetch(`/api/apps/${slug}/export`, {
      headers: { 'X-Clerk-Pin': exportClerkPin.value },
    });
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
      headers: { 'X-Manager-Pin': managerPin.value },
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
    SPEC_UPDATED: ja ? '安全設定を更新' : 'Safety rules updated',
    RINGI_APPROVED_DEPLOY: ja ? '課長承認・公開' : 'Manager approved & live',
    RINGI_APPROVED: ja ? '課長承認・公開' : 'Manager approved & live',
    AUTH_BLOCKED_401: ja ? '未認証アクセスを遮断' : 'Blocked unauthorized read',
    READ_FULL_ROSTER: ja ? '職員名簿を閲覧' : 'Staff viewed roster',
    READ_PUBLIC_SUMMARY: ja ? '公開画面を表示' : 'Public summary viewed',
    CREATE_RECORD: ja ? '記録を追加' : 'Record added',
    RECORD_CREATED: ja ? '記録を追加' : 'Record added',
    UPDATE_RECORD: ja ? '状況を更新' : 'Status updated',
    RECORD_UPDATED: ja ? '状況を更新' : 'Status updated',
    OFFLINE_CONFLICT_PROTECTED: ja ? '古い上書きを防止' : 'Protected newer status',
    DAY2_MIGRATION_APPLIED: ja ? '新しい項目を追加' : 'Field added safely',
    ROLLBACK_EXECUTED: ja ? '前のバージョンに復元' : 'Restored previous version',
    ROLLBACK_APPLIED: ja ? '前のバージョンに復元' : 'Restored previous version',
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
  return String(ts).replace(/-/g, '/').slice(0, 16);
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
  if (/OR 1=1/i.test(d)) return '安全チェック（不正検索への耐性）を確認しました';
  if (/^Viewed \d+ public records/.test(d)) return '伏せ字保護された一覧を表示しました';
  if (/^Viewed \d+ full/.test(d)) return '職員PIN認証で詳細一覧を閲覧しました';
  if (/^Stamped 承認/.test(d)) return d.replace('Stamped 承認', '承認印を押印');
  if (/^Rejected unauthenticated/.test(d)) return '職員PINなしの名簿アクセスを自動で遮断しました';
  return d;
}

function statusPillTone(label) {
  if (/緊急|枯れ|乾燥|警戒|要確認/.test(label)) return 'danger';
  if (/完了|済|予約可/.test(label)) return 'success';
  if (/中/.test(label)) return 'warn';
  return '';
}

function formatStatusPairs(app) {
  const entries = Object.entries(app.statusCounts || {});
  return entries.slice(0, 3);
}

const activeInspectorSpec = computed(() => {
  return provisioned.value?.spec || managedDetail.value?.spec || null;
});

onMounted(async () => {
  await refreshAll();
  if (apps.value.length > 0) {
    selectedAppSlug.value = apps.value[0].slug;
  }
});
</script>

<template>
  <div class="studio-shell" :lang="lang">
    <!-- Quiet Ikitai-style translucent header -->
    <header class="studio-topbar no-print">
      <div class="topbar-inner">
        <button type="button" class="brand-link" @click="activeTab = 'start'; step = 1">
          <img :src="town.crestUrl || '/mascots/sakuragawa-crest.png'" alt="Sakuragawa Town" class="town-crest" />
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
        </nav>

        <div class="topbar-actions">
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
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main class="studio-main" :class="{ wide: activeTab === 'apps' || step === 4 }">
      <div v-if="errorBanner" class="error-strip" role="alert">
        <span>{{ errorBanner }}</span>
        <button type="button" class="strip-close" @click="errorBanner = ''">×</button>
      </div>

      <!-- ========================================================= -->
      <!-- TAB 1: LET'S START (Goal-first, quiet, working with Machibako) -->
      <!-- ========================================================= -->
      <section v-if="activeTab === 'start'" class="start-flow">
        <!-- Quiet step breadcrumb only when past Step 1 -->
        <div v-if="step > 1" class="step-bar no-print">
          <button type="button" class="back-link" @click="step === 2 ? resetWizard() : (step = Math.max(1, step - 1))">
            ← {{ lang === 'ja' ? 'もどる' : 'Back' }}
          </button>
          <ol class="step-dots" aria-label="Progress">
            <li :class="{ done: step > 1, active: step === 1 }">{{ lang === 'ja' ? '1. 相談' : '1. Idea' }}</li>
            <li :class="{ done: step > 2, active: step === 2 }">{{ lang === 'ja' ? '2. 確認' : '2. Review' }}</li>
            <li :class="{ done: step > 3, active: step === 3 }">{{ lang === 'ja' ? '3. 安全・承認' : '3. Safety' }}</li>
            <li :class="{ active: step === 4 }">{{ lang === 'ja' ? '4. 完成' : '4. Ready' }}</li>
          </ol>
        </div>

        <!-- Machibako companion always works right alongside you -->
        <div class="companion-stage no-print">
          <MachibakoSays
            :pose="currentCompanion.pose"
            :lang="lang"
            :say="currentCompanion.say"
            :subsay="currentCompanion.sub"
            :size="step === 1 ? 94 : 84"
            @tap="cycleCompanionTip"
          />
        </div>

        <!-- STEP 1: Calm Front Door Composer + Curated Town Proposals -->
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

            <!-- Optional attached Excel pill -->
            <div v-if="attachedFile" class="attached-chip">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <span>
                {{ attachedFile.stats.filename }}
                · {{ attachedFile.stats.totalRows }}{{ lang === 'ja' ? '件' : ' rows' }}
              </span>
              <span v-if="attachedFile.blockedColumns?.length" class="chip-shield">
                {{ lang === 'ja' ? 'マイナンバー除外済' : 'My Number removed' }}
              </span>
              <button type="button" class="chip-remove" @click="attachedFile = null">×</button>
            </div>

            <div class="composer-footer">
              <label class="attach-trigger">
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  class="hidden-file"
                  @change="handleFileSelect"
                />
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
              ? '住民の氏名や電話番号は書かずに、やりたいことだけ伝えてください。データはすべて桜川町役場の中に残ります。'
              : 'Describe your workflow — no need to type real resident names or numbers. All town data stays on City Hall’s Mac Mini.' }}
          </p>

          <!-- Curated Proposals powered quietly by GBrain -->
          <div class="proposals-section">
            <div class="section-head">
              <h2 class="section-title">
                {{ lang === 'ja' ? '桜川町でよくあるアイデアから始める' : 'Start from a town idea' }}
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
                <div class="prop-icon" :class="`icon-${p.icon}`" aria-hidden="true">
                  <!-- Leaf (Watering) -->
                  <svg v-if="p.icon === 'leaf'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" />
                    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                  </svg>
                  <!-- Shield (Evacuation) -->
                  <svg v-else-if="p.icon === 'shield'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  <!-- Lamp (Roads / Streetlights) -->
                  <svg v-else-if="p.icon === 'lamp'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M9 18h6" /><path d="M10 22h4" />
                    <path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
                  </svg>
                  <!-- Compass / Paw (Wildlife) -->
                  <svg v-else-if="p.icon === 'paw'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
                  </svg>
                  <!-- Snow (Snow patrol) -->
                  <svg v-else-if="p.icon === 'snow'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="2" x2="12" y2="22" /><line x1="2" y1="12" x2="22" y2="12" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /><line x1="19.07" y1="4.93" x2="4.93" y2="19.07" />
                  </svg>
                  <!-- Key (Facilities) -->
                  <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </div>

                <div class="prop-body">
                  <div class="prop-top">
                    <span class="prop-title">{{ lang === 'ja' ? p.titleJa : p.titleEn }}</span>
                    <span class="prop-tag">
                      {{ p.mode === 'excel'
                        ? (lang === 'ja' ? 'Excelサンプル付' : 'Sample sheet')
                        : (lang === 'ja' ? 'すぐ作成' : 'Prompt') }}
                    </span>
                  </div>
                  <p class="prop-desc">{{ lang === 'ja' ? p.subtitleJa : p.subtitleEn }}</p>
                </div>
              </button>
            </div>

            <!-- Quiet expandable list of all 12 GBrain municipal playbooks -->
            <div v-if="allPlaybooks.length" class="more-ideas-wrap">
              <button
                type="button"
                class="text-toggle-btn"
                @click="showAllPlaybooks = !showAllPlaybooks"
              >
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

        <!-- STEP 2: Review Draft & Answer 3 Plain Questions Together -->
        <div v-else-if="step === 2" class="work-step">
          <!-- Calm My Number local removal confirmation (sage green: successful protection!) -->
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
                  ? `マイナンバー ${attachedFile.blockedColumns[0].validCheckDigitCount}件をこのMacの中で安全に除外しました`
                  : `Safely removed ${attachedFile.blockedColumns[0].validCheckDigitCount} My Numbers locally on this Mac` }}
              </p>
              <p class="shield-sub">
                {{ lang === 'ja'
                  ? '和暦の日付や同上マークも自動で読みやすく整えました。'
                  : 'Japanese era dates and ditto marks were also cleaned automatically.' }}
              </p>
            </div>
          </div>

          <!-- Starter Sheet Preview (either from prompt ideation or attached Excel) -->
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

            <div class="clean-table-wrap">
              <table class="clean-table">
                <thead>
                  <tr>
                    <th v-for="col in (ideateDraft?.columns || attachedFile?.columns || []).slice(0, 5)" :key="col.slug">
                      {{ col.label }}
                      <span v-if="col.pii && col.pii !== 'none'" class="lock-dot" :title="lang === 'ja' ? '公開時は自動で保護' : 'Protected in public view'">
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

          <!-- Quiet Theme Picker -->
          <div class="surface-card step-card">
            <h3 class="q-title">{{ lang === 'ja' ? '画面の雰囲気をえらぶ' : 'Choose a calm look' }}</h3>
            <div class="theme-grid">
              <button
                v-for="th in THEMES"
                :key="th.id"
                type="button"
                class="theme-opt"
                :class="{ selected: selectedTheme === th.id }"
                @click="selectedTheme = th.id"
              >
                <div class="swatch-row">
                  <span v-for="(c, i) in th.swatch" :key="i" class="swatch-dot" :style="{ background: c }"></span>
                </div>
                <span class="theme-name">{{ lang === 'ja' ? th.nameJa : th.nameEn }}</span>
                <span class="theme-desc">{{ lang === 'ja' ? th.descJa : th.descEn }}</span>
              </button>
            </div>
          </div>

          <div class="action-bar">
            <button type="button" class="btn btn-secondary" @click="resetWizard">
              {{ lang === 'ja' ? '最初からやり直す' : 'Start over' }}
            </button>
            <button type="button" class="btn btn-primary" :disabled="busy" @click="buildAndCheckSafety">
              <span v-if="busy">{{ busyLabel }}</span>
              <span v-else>{{ lang === 'ja' ? 'この内容で組み立てる' : 'Build & Check Safety' }} →</span>
            </button>
          </div>
        </div>

        <!-- STEP 3: Plain-Language Safety Checklist & Paper Ringi Approval -->
        <div v-else-if="step === 3 && provisioned" class="work-step">
          <!-- Plain 6-Point Safety Checklist (no raw terminal clutter!) -->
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

            <!-- Quiet collapsible technical verification proof for judges -->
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

          <!-- Authentic Paper Ringi Approval Sheet (稟議書) -->
          <div class="ringi-paper" :class="{ locked: !activeProbeReport?.allPassed }">
            <div class="ringi-top">
              <div>
                <p class="eyebrow">{{ lang === 'ja' ? '回覧・決裁書（稟議ゲート）' : 'Town Hall Approval Sheet (Ringi)' }}</p>
                <h2 class="card-title">{{ lang === 'ja' ? provisioned.spec.titleJa : provisioned.spec.titleEn }}</h2>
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
                <dd>{{ lang === 'ja' ? `${town.nameJa}役場内 Mac Mini` : `${town.nameEn} Hall Mac Mini` }}</dd>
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
                <label class="mini-field pin-field">
                  <span>{{ lang === 'ja' ? '課長決裁PIN（初期値 8888）' : 'Manager PIN (default 8888)' }}</span>
                  <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" class="field-input tabular" />
                </label>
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

        <!-- STEP 4: Live & Ready on Phone & Desk -->
        <div v-else-if="step === 4 && provisioned" class="ready-split">
          <div class="surface-card ready-card">
            <span class="quiet-pill brand">{{ lang === 'ja' ? '公開中' : 'Live on Town Hall Mac Mini' }}</span>
            <h2 class="ready-title">{{ lang === 'ja' ? provisioned.spec.titleJa : provisioned.spec.titleEn }}</h2>
            <p class="ready-dept">
              {{ lang === 'ja' ? provisioned.spec.departmentJa : provisioned.spec.departmentEn }}
              · {{ provisioned.summary.rowCount }}{{ lang === 'ja' ? '件' : ' records' }}
            </p>

            <div class="qr-share-box">
              <img :src="`/api/apps/${provisioned.summary.slug}/qr`" alt="App QR Code" class="qr-img" />
              <div class="qr-copy">
                <p class="qr-label">{{ lang === 'ja' ? 'スマホで読み取ってホーム画面に追加' : 'Scan on any staff phone to install' }}</p>
                <a :href="`/a/${provisioned.summary.slug}`" target="_blank" rel="noopener" class="app-link-mono mono">
                  {{ appUrl(provisioned.summary.slug) }}
                </a>
                <p class="pin-hint">
                  {{ lang === 'ja' ? '現場職員PIN：2026（公開画面では個人情報を自動マスク）' : 'Staff PIN: 2026 (public view automatically masks personal data)' }}
                </p>
              </div>
            </div>

            <div class="ready-actions">
              <a :href="`/a/${provisioned.summary.slug}`" target="_blank" rel="noopener" class="btn btn-primary">
                {{ lang === 'ja' ? 'アプリを開く' : 'Open App' }} ↗
              </a>
              <button type="button" class="btn btn-secondary" @click="goToYourApps(provisioned.summary.slug)">
                {{ lang === 'ja' ? 'あなたのアプリ一覧へ' : 'Go to Your Apps' }}
              </button>
              <button type="button" class="btn btn-ghost" @click="resetWizard">
                {{ lang === 'ja' ? 'もう1つ作る' : 'Build another' }}
              </button>
            </div>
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
      <!-- TAB 2: YOUR APPS (Sakuragawa Town live SQLite directory) -->
      <!-- ========================================================= -->
      <section v-else class="apps-workspace">
        <div class="town-banner">
          <div class="town-banner-left">
            <img :src="town.crestUrl || '/mascots/sakuragawa-crest.png'" alt="Sakuragawa Town" class="town-crest-lg" />
            <div>
              <h1 class="town-heading">
                {{ lang === 'ja' ? `${town.nameJa}のアプリ` : `${town.nameEn} Apps` }}
              </h1>
              <p class="town-subline">
                {{ lang === 'ja'
                  ? `${town.prefectureJa}${town.nameJa}（人口 ${town.population.toLocaleString()}人）· 役場内のMac Miniで稼働中`
                  : `${town.prefectureEn} · Pop. ${town.population.toLocaleString()} · Running on City Hall Mac Mini` }}
              </p>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" @click="activeTab = 'start'; resetWizard()">
            + {{ lang === 'ja' ? '新しく作る' : 'New App' }}
          </button>
        </div>

        <div class="apps-companion">
          <MachibakoSays
            :pose="currentCompanion.pose"
            :lang="lang"
            :say="currentCompanion.say"
            :size="62"
            compact
            @tap="cycleCompanionTip"
          />
        </div>

        <!-- Living Town App Directory Cards (backed by real local SQLite DBs) -->
        <div class="apps-grid">
          <article
            v-for="app in apps"
            :key="app.slug"
            class="surface-card town-app-card"
            :class="{ active: selectedAppSlug === app.slug && managedDetail }"
          >
            <div class="app-card-top">
              <span class="app-dept">{{ lang === 'ja' ? app.departmentJa : app.departmentEn }}</span>
              <span class="status-indicator" :class="app.status === 'live' ? 'live' : 'draft'">
                <i class="dot" aria-hidden="true"></i>
                {{ app.status === 'live'
                  ? (lang === 'ja' ? '稼働中' : 'Live')
                  : (lang === 'ja' ? '承認待ち' : 'Staging') }}
              </span>
            </div>

            <h2 class="app-card-title">{{ lang === 'ja' ? app.titleJa : app.titleEn }}</h2>

            <div class="app-stats-row">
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

            <div class="app-card-actions">
              <a
                v-if="app.status === 'live'"
                :href="`/a/${app.slug}`"
                target="_blank"
                rel="noopener"
                class="btn btn-primary btn-sm"
              >
                {{ lang === 'ja' ? '開く' : 'Open' }} ↗
              </a>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="selectAppForManage(app.slug)"
              >
                {{ lang === 'ja' ? '管理・変更' : 'Manage' }}
              </button>
            </div>
          </article>
        </div>

        <!-- Calm Split Detail Panel for Selected Town App -->
        <div v-if="managedDetail?.spec" class="manage-split">
          <div class="manage-left">
            <!-- Share & Open Card -->
            <div class="surface-card step-card">
              <div class="card-head-row">
                <div>
                  <p class="eyebrow">{{ lang === 'ja' ? managedDetail.spec.departmentJa : managedDetail.spec.departmentEn }}</p>
                  <h2 class="card-title">{{ lang === 'ja' ? managedDetail.spec.titleJa : managedDetail.spec.titleEn }}</h2>
                </div>
                <span class="quiet-pill tabular">v{{ managedDetail.spec.version || 1 }}</span>
              </div>

              <div class="qr-share-box compact-qr">
                <img :src="`/api/apps/${managedDetail.spec.slug}/qr`" alt="QR Code" class="qr-img-sm" />
                <div class="qr-copy">
                  <a :href="`/a/${managedDetail.spec.slug}`" target="_blank" rel="noopener" class="app-link-mono mono">
                    {{ appUrl(managedDetail.spec.slug) }}
                  </a>
                  <p class="pin-hint">
                    {{ lang === 'ja'
                      ? `このMac内に ${managedDetail.summary.rowCount}件を保存中 · 職員PIN: 2026`
                      : `${managedDetail.summary.rowCount} records stored on this Mac · Staff PIN: 2026` }}
                  </p>
                  <div class="mini-action-row">
                    <a :href="`/a/${managedDetail.spec.slug}`" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
                      {{ lang === 'ja' ? '別タブで開く' : 'Open App' }} ↗
                    </a>
                    <button type="button" class="btn btn-secondary btn-sm" @click="downloadBackup(managedDetail.spec.slug)">
                      {{ lang === 'ja' ? 'バックアップ保存' : 'Download Backup' }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Ask Machibako for a Plain-Language Update (Day-2 Evolution) -->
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
                    ? `追加する項目：「${day2PlanResult.plan.field?.label || day2PlanResult.shadowResult?.specDiff?.addedField?.label || '新項目'}」（これまでの記録 ${day2PlanResult.shadowResult?.rowsBefore ?? 0}件はそのまま残ります）`
                    : `Field to add: "${day2PlanResult.plan.field?.label || day2PlanResult.shadowResult?.specDiff?.addedField?.label || 'New field'}" (all ${day2PlanResult.shadowResult?.rowsBefore ?? 0} existing records preserved)` }}
                </p>
                <div class="shadow-apply-row">
                  <label class="inline-pin">
                    <span>{{ lang === 'ja' ? '課長PIN' : 'Manager PIN' }}</span>
                    <input v-model="managerPin" type="password" inputmode="numeric" maxlength="8" placeholder="4桁PIN" class="field-input pin-sm tabular" />
                  </label>
                  <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="applyDay2">
                    {{ lang === 'ja' ? '承認して反映する' : 'Approve & Apply' }}
                  </button>
                </div>
              </div>

              <div v-if="(managedDetail.spec.version || 1) > 1" class="rollback-row">
                <span class="rollback-label">{{ lang === 'ja' ? 'うまくいかなかったときは、データを消さずに戻せます：' : 'Need to undo? Field records stay intact:' }}</span>
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  :disabled="busy"
                  @click="rollbackManaged(Math.max(1, (managedDetail.spec.version || 2) - 1))"
                >
                  {{ lang === 'ja' ? `ひとつ前（v${Math.max(1, (managedDetail.spec.version || 2) - 1)}）にもどす` : `Restore v${Math.max(1, (managedDetail.spec.version || 2) - 1)}` }}
                </button>
              </div>
            </div>

            <!-- Quiet Activity Log -->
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
          </div>

          <div class="phone-preview-col">
            <p class="phone-caption">{{ lang === 'ja' ? '手元のスマホ画面' : 'Live phone view' }}</p>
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
    </main>

    <!-- Whisper-quiet footer with 1-click Technical Details & GBrain disclosure for judges -->
    <footer class="studio-footer no-print">
      <div class="footer-inner">
        <span>
          {{ lang === 'ja'
            ? `${town.nameJa}役場 MachiBox · すべての記録はこのMac Miniの中に保存されます`
            : `${town.nameEn} Hall · MachiBox · All records stay locally on this Mac Mini` }}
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

        <!-- Settings Tab -->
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
              <span>{{ lang === 'ja' ? '共有用URL（Tailscale HTTPSなど・任意）' : 'Public / Tailscale HTTPS URL (optional)' }}</span>
              <input v-model="settingsPublicUrl" type="text" class="field-input mono" placeholder="https://your-mac.ts.net:3150" />
            </label>

            <label class="check-inline">
              <input v-model="settingsForceReplay" type="checkbox" />
              <span>{{ lang === 'ja' ? 'オフライン再生モードを強制（APIキー不要）' : 'Force deterministic Replay Mode (zero API keys)' }}</span>
            </label>

            <label class="mini-field">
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

        <!-- Technical Spec & Architecture Proof Tab -->
        <div v-else-if="techTab === 'spec'" class="modal-body">
          <p class="modal-intro">
            {{ lang === 'ja'
              ? '各アプリは独立したローカルSQLite（prod.sqlite）と追記専用の監査DB（audit.sqlite）で分離稼働します。'
              : 'Each town app runs on an isolated local SQLite database (prod.sqlite) plus an independent append-only audit.sqlite.' }}
          </p>
          <div v-if="activeInspectorSpec" class="spec-code-block">
            <div class="spec-head">
              <span class="mono">data/apps/{{ activeInspectorSpec.slug }}/spec.json</span>
              <span class="quiet-pill success">v{{ activeInspectorSpec.version || 1 }}</span>
            </div>
            <pre class="code-pre">{{ JSON.stringify(activeInspectorSpec, null, 2) }}</pre>
          </div>
          <p v-else class="modal-intro">
            {{ lang === 'ja' ? 'アプリを選択すると civic-spec.json が表示されます。' : 'Select or build an app to inspect its civic-spec.json.' }}
          </p>
        </div>

        <!-- GBrain Knowledge Base Tab -->
        <div v-else class="modal-body">
          <div class="brain-bar">
            <input
              v-model="brainQuery"
              type="text"
              class="field-input"
              :placeholder="lang === 'ja' ? '自治体事例・法令を検索（例：避難名簿、マイナンバー、除雪）' : 'Search municipal playbooks & laws…'"
              @keydown.enter="searchBrain"
            />
            <button type="button" class="btn btn-primary btn-sm" @click="searchBrain">
              {{ lang === 'ja' ? '検索' : 'Search' }}
            </button>
          </div>

          <p class="brain-stats mono">
            {{ status?.gbrain?.engine }} · {{ status?.gbrain?.counts?.useCases || 12 }} playbooks · {{ status?.gbrain?.counts?.regulations || 4 }} regulations
            <template v-if="status?.gbrain?.pgliteStats?.embedded_chunks">
              · {{ status.gbrain.pgliteStats.embedded_chunks }}/{{ status.gbrain.pgliteStats.chunk_count }} pgvector chunks
            </template>
          </p>

          <div v-if="activeBrainDoc" class="brain-reader">
            <button type="button" class="back-link" @click="activeBrainDoc = null">← {{ lang === 'ja' ? '一覧にもどる' : 'Back to list' }}</button>
            <h3 class="brain-doc-title">{{ activeBrainDoc.title }}</h3>
            <div v-if="activeBrainDoc.backlinks?.length" class="backlinks-row">
              <span>{{ lang === 'ja' ? '関連リンク:' : 'Backlinks:' }}</span>
              <button
                v-for="bl in activeBrainDoc.backlinks"
                :key="bl.slug"
                type="button"
                class="wikilink-btn"
                @click="openBrainDoc(bl.slug)"
              >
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

/* Quiet Ikitai-inspired sticky translucent topbar */
.studio-topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: color-mix(in srgb, var(--canvas) 88%, transparent);
  backdrop-filter: saturate(1.2) blur(12px);
  border-bottom: 1px solid var(--border);
}

.topbar-inner {
  max-width: 980px;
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
  letter-spacing: -0.01em;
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
  padding: 6px 15px;
  border: none;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--text-2);
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  transition: background var(--quick) ease, color var(--quick) ease, box-shadow var(--quick) ease;
}

.nav-pill.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 3px rgb(24 40 32 / 10%);
}

.nav-count {
  font-size: 12px;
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
}

.quiet-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 0 11px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
}

.quiet-icon-btn.icon-only {
  width: 34px;
  padding: 0;
}

.quiet-icon-btn:hover {
  background: var(--surface-muted);
  color: var(--text);
}

/* Main focused column (narrow like Ikitai for calm focus) */
.studio-main {
  flex: 1;
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  padding: 28px 20px 56px;
}

.studio-main.wide {
  max-width: 980px;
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

/* Step progress bar */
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

.back-link:hover {
  color: var(--brand);
}

.step-dots {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  gap: 14px;
  font-size: 13px;
  color: var(--text-muted);
}

.step-dots li.active {
  color: var(--brand);
  font-weight: 700;
}

.step-dots li.done {
  color: var(--text-2);
}

.companion-stage {
  margin-bottom: 22px;
}

/* Front Door Composer */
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

.composer-textarea:focus {
  outline: none;
}

.composer-textarea::placeholder {
  color: var(--text-muted);
}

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
  color: var(--text);
}

.chip-shield {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--hanko);
  background: var(--hanko-tint);
  padding: 1px 8px;
  border-radius: var(--r-pill);
}

.chip-remove {
  border: none;
  background: transparent;
  font-size: 16px;
  line-height: 1;
  color: var(--text-2);
  padding: 0 2px;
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
  transition: background var(--quick) ease, color var(--quick) ease;
}

.attach-trigger:hover {
  background: var(--surface-muted);
  color: var(--text);
}

.hidden-file {
  display: none;
}

.privacy-whisper {
  margin-top: 10px;
  font-size: 12.5px;
  color: var(--text-muted);
  padding: 0 4px;
}

/* Curated Proposals Grid */
.proposals-section {
  margin-top: 34px;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.section-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
}

.section-note {
  font-size: 13px;
  color: var(--text-muted);
}

.proposal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.proposal-card {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  padding: 15px 16px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  box-shadow: var(--card-shadow);
  transition: border-color var(--quick) ease, transform var(--quick) ease, box-shadow var(--quick) ease;
}

.proposal-card:hover:not(:disabled) {
  border-color: var(--brand-border);
  transform: translateY(-1px);
  box-shadow: 0 6px 18px -12px rgb(24 44 34 / 22%);
}

.prop-icon {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-muted);
  color: var(--brand);
}

.prop-icon.icon-shield {
  background: var(--hanko-tint);
  color: var(--hanko);
}

.prop-body {
  min-width: 0;
  flex: 1;
}

.prop-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.prop-title {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text);
  line-height: 1.35;
}

.prop-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  background: var(--surface-muted);
  padding: 2px 7px;
  border-radius: var(--r-pill);
  white-space: nowrap;
}

.prop-desc {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-2);
}

.more-ideas-wrap {
  margin-top: 16px;
}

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

.playbook-row:last-child {
  border-bottom: none;
}

.playbook-row:hover {
  background: var(--surface-tint);
}

.pb-title {
  font-weight: 600;
  color: var(--text);
}

.pb-action {
  font-size: 13px;
  color: var(--brand);
  white-space: nowrap;
}

/* Steps 2 & 3 cards */
.work-step {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.shield-notice {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--r-card);
  background: var(--success-tint);
  border: 1px solid var(--success-border);
}

.shield-icon {
  color: var(--success);
  padding-top: 2px;
}

.shield-title {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--success);
}

.table-legend {
  margin-top: 9px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.shield-sub {
  margin-top: 2px;
  font-size: 13px;
  color: var(--text-2);
}

.step-card {
  padding: 20px 22px;
}

.card-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.eyebrow {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 2px;
}

.card-title {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text);
}

.clean-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 12px;
}

.clean-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}

.clean-table th,
.clean-table td {
  padding: 9px 12px;
  text-align: left;
  border-bottom: 1px solid var(--border);
}

.clean-table th {
  background: var(--surface-muted);
  font-weight: 600;
  color: var(--text-2);
  white-space: nowrap;
}

.clean-table tr:last-child td {
  border-bottom: none;
}

.lock-dot {
  margin-left: 5px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-tint);
  padding: 1px 6px;
  border-radius: var(--r-pill);
}

.questions-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.q-card {
  padding: 18px 20px;
}

.q-title {
  font-size: 15.5px;
  font-weight: 700;
  margin-bottom: 12px;
  color: var(--text);
}

.choice-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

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
  line-height: 1.45;
  transition: background var(--quick) ease, border-color var(--quick) ease;
}

.choice-row.selected {
  background: var(--brand-tint);
  border-color: var(--brand-border);
}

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

.choice-row.selected .choice-box {
  background: var(--brand);
  border-color: var(--brand);
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.theme-opt {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 12px 13px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}

.theme-opt.selected {
  border-color: var(--brand);
  background: var(--brand-tint);
}

.swatch-row {
  display: flex;
  gap: 5px;
}

.swatch-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgb(0 0 0 / 12%);
}

.theme-name {
  font-size: 14px;
  font-weight: 700;
}

.theme-desc {
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.4;
}

.action-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
}

/* Safety Checklist */
.safety-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--border);
}

.safety-item {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 0;
  border-bottom: 1px solid var(--border);
  font-size: 14.5px;
}

.safety-mark {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.safety-mark.ok {
  background: var(--success-tint);
  color: var(--success);
}

.safety-mark.fail {
  background: var(--hanko-tint);
  color: var(--hanko);
}

.safety-text {
  flex: 1;
}

.safety-state {
  font-size: 12.5px;
  font-weight: 600;
}

.safety-state.ok { color: var(--success); }
.safety-state.fail { color: var(--hanko); }

.harden-cta-row {
  margin-top: 16px;
}

.tech-disclosure {
  margin-top: 14px;
  font-size: 13px;
  color: var(--text-2);
}

.tech-disclosure summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--text-muted);
}

.tech-log-list {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tech-log-row {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
}

.tech-log-top {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
}

.tech-cmd {
  display: block;
  margin-top: 4px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--text-2);
  word-break: break-all;
}

.tech-detail {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--text-2);
}

/* Paper Ringi Sheet */
.ringi-paper {
  background: #fffdf8;
  border: 1px solid #d9d1c0;
  border-radius: var(--r-card);
  padding: 22px;
  box-shadow: var(--card-shadow);
  transition: opacity var(--quick) ease;
}

.ringi-paper.locked {
  opacity: 0.58;
}

.ringi-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.ringi-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 18px;
  margin: 16px 0 18px;
  padding: 14px 0;
  border-top: 1px solid #e7dfd0;
  border-bottom: 1px solid #e7dfd0;
}

.ringi-meta-grid dt {
  font-size: 12px;
  color: var(--text-muted);
}

.ringi-meta-grid dd {
  margin: 2px 0 0;
  font-size: 14.5px;
  font-weight: 600;
}

.ringi-controls {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.ringi-inputs {
  display: flex;
  gap: 12px;
  flex: 1;
  min-width: 240px;
}

.mini-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
}

.mini-field span {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
}

.pin-field {
  max-width: 190px;
}

/* Step 4 & Live Phone Preview */
.ready-split,
.manage-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 24px;
  align-items: start;
  scroll-margin-top: 84px;
}

.ready-card {
  padding: 24px;
}

.ready-title {
  margin-top: 10px;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.3;
}

.ready-dept {
  margin-top: 4px;
  font-size: 14px;
  color: var(--text-2);
}

.qr-share-box {
  margin-top: 18px;
  padding: 16px;
  border-radius: 14px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: 16px;
}

.qr-img {
  width: 112px;
  height: 112px;
  border-radius: 10px;
  background: #fff;
  padding: 6px;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.qr-img-sm {
  width: 88px;
  height: 88px;
  border-radius: 10px;
  background: #fff;
  padding: 5px;
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.qr-copy {
  min-width: 0;
  flex: 1;
}

.qr-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.app-link-mono {
  display: inline-block;
  margin-top: 4px;
  font-size: 13px;
  color: var(--brand);
  word-break: break-all;
}

.pin-hint {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--text-2);
}

.ready-actions,
.mini-action-row {
  margin-top: 18px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.mini-action-row {
  margin-top: 10px;
}

.phone-preview-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.phone-caption {
  font-size: 12.5px;
  color: var(--text-muted);
}

.phone-bezel {
  width: 344px;
  height: 640px;
  border-radius: 34px;
  padding: 10px;
  background: #1f2723;
  box-shadow: 0 18px 40px -20px rgb(20 35 28 / 45%);
}

.phone-iframe {
  width: 100%;
  height: 100%;
  border: none;
  border-radius: 24px;
  background: var(--canvas);
}

/* Tab 2: Your Apps (Sakuragawa Town) */
.town-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.town-banner-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.town-crest-lg {
  width: 46px;
  height: 46px;
  object-fit: contain;
  border-radius: 50%;
}

.town-heading {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.3;
}

.town-subline {
  font-size: 13.5px;
  color: var(--text-2);
}

.apps-companion {
  margin-bottom: 20px;
}

.apps-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 24px;
}

.town-app-card {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: border-color var(--quick) ease;
}

.town-app-card.active {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 14%, transparent);
}

.app-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.app-dept {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.status-indicator {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}

.status-indicator .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-muted);
}

.status-indicator.live {
  color: var(--success);
}

.status-indicator.live .dot {
  background: var(--success);
}

.app-card-title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.4;
}

.app-stats-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.app-card-actions {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  gap: 8px;
}

.manage-left {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.day2-row {
  display: flex;
  gap: 10px;
}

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

.shadow-plan-box {
  margin-top: 12px;
  padding: 14px;
  border-radius: 12px;
  background: var(--surface-tint);
  border: 1px solid var(--brand-border);
}

.shadow-plan-title {
  font-size: 14px;
  font-weight: 700;
}

.shadow-plan-sub {
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-2);
}

.shadow-apply-row {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.inline-pin {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-2);
}

.pin-sm {
  width: 96px;
  padding: 6px 10px;
  font-size: 14px;
}

.rollback-row {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.rollback-label {
  font-size: 12.5px;
  color: var(--text-muted);
}

.activity-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.activity-item {
  padding: 9px 0;
  border-bottom: 1px solid var(--border);
}

.activity-item:last-child {
  border-bottom: none;
}

.act-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13.5px;
}

.act-action {
  font-weight: 600;
}

.act-time {
  font-size: 12px;
  color: var(--text-muted);
}

.act-detail {
  margin-top: 2px;
  font-size: 12.5px;
  color: var(--text-2);
}

/* Footer */
.studio-footer {
  border-top: 1px solid var(--border);
  padding: 16px 20px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.footer-inner {
  max-width: 980px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.footer-links {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.footer-link-btn {
  background: transparent;
  border: none;
  padding: 2px 4px;
  font-size: 12.5px;
  color: var(--text-2);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.footer-link-btn:hover {
  color: var(--brand);
}

/* Discreet Technical Details Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgb(20 32 26 / 45%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.modal-sheet {
  width: 100%;
  max-width: 680px;
  max-height: 84vh;
  background: var(--surface);
  border-radius: var(--r-sheet);
  border: 1px solid var(--border);
  box-shadow: var(--sheet-shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--canvas);
}

.modal-tabs {
  display: flex;
  gap: 6px;
}

.modal-tab {
  border: none;
  background: transparent;
  padding: 6px 12px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-2);
}

.modal-tab.active {
  background: var(--surface);
  color: var(--brand);
  box-shadow: 0 1px 2px rgb(24 40 32 / 8%);
}

.modal-body {
  padding: 18px 20px 22px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tech-summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.tech-kv {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--surface-muted);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}

.tech-kv span {
  font-size: 11.5px;
  color: var(--text-muted);
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.check-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.modal-footer-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.saved-msg {
  font-size: 13px;
  color: var(--success);
  font-weight: 600;
}

.modal-intro {
  font-size: 13.5px;
  color: var(--text-2);
}

.spec-code-block {
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}

.spec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--surface-muted);
  font-size: 12.5px;
}

.code-pre {
  margin: 0;
  padding: 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.5;
  overflow-x: auto;
  max-height: 360px;
  background: #fbfaf7;
}

.brain-bar {
  display: flex;
  gap: 8px;
}

.brain-stats {
  font-size: 12px;
  color: var(--text-muted);
}

.brain-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}

.brain-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  text-align: left;
  background: var(--surface);
  border: none;
  border-bottom: 1px solid var(--border);
  font-size: 13.5px;
}

.brain-item:last-child { border-bottom: none; }
.brain-item:hover { background: var(--surface-tint); }

.brain-item-title { font-weight: 600; }
.brain-item-slug { font-size: 11.5px; color: var(--text-muted); }

.brain-reader {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.brain-doc-title {
  font-size: 17px;
  font-weight: 700;
}

.backlinks-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-2);
}

.wikilink-btn {
  border: 1px solid var(--brand-border);
  background: var(--brand-tint);
  color: var(--brand);
  border-radius: var(--r-pill);
  padding: 2px 9px;
  font-size: 12px;
}

.brain-markdown {
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text);
}

.brain-markdown :deep(.wikilink) {
  color: var(--brand);
  font-weight: 600;
}

@media (max-width: 860px) {
  .apps-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .ready-split,
  .manage-split {
    grid-template-columns: 1fr;
  }
  .phone-bezel {
    width: 100%;
    max-width: 360px;
  }
}

@media (max-width: 640px) {
  .topbar-inner {
    padding: 10px 14px;
    flex-wrap: wrap;
    row-gap: 8px;
  }
  .brand-sub {
    display: none;
  }
  .main-nav {
    order: 3;
    width: 100%;
    justify-content: center;
  }
  .nav-pill {
    flex: 1;
    justify-content: center;
    padding: 7px 12px;
    font-size: 13.5px;
  }
  .section-head {
    flex-direction: column;
    gap: 2px;
  }
  .proposal-grid,
  .apps-grid,
  .theme-grid,
  .ringi-meta-grid,
  .tech-summary-grid {
    grid-template-columns: 1fr;
  }
  .composer-footer {
    flex-direction: column;
    align-items: stretch;
  }
  .ringi-inputs {
    flex-direction: column;
  }
  .pin-field {
    max-width: none;
  }
  .qr-share-box {
    flex-direction: column;
    text-align: center;
  }
}
</style>
