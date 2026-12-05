<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';

const props = defineProps({
  slug: { type: String, required: true },
});

const lang = ref('ja');
const role = ref('public'); // 'public' | 'clerk'
const sessionUser = ref(null); // Auto-authenticated via Studio HttpOnly cookie!
const townInfo = ref({
  nameJa: 'ニセコ町',
  nameEn: 'Niseko Town',
  prefectureJa: '北海道',
  prefectureEn: 'Hokkaido',
});
const clerkPin = ref('');
const pinError = ref('');
const pinVerified = ref(false);
const showPinModal = ref(false);
const isStaffUnlocked = computed(() => role.value === 'clerk' && (pinVerified.value || Boolean(sessionUser.value)));

const spec = ref(null);
const records = ref([]);
const analytics = ref(null);
const selectedAgeMin = ref(75);
const filterAgeOver = ref(false);
const filterOverdueOnly = ref(false);
const loading = ref(true);
const loadError = ref('');
const pausedState = ref(null);
const useClassicView = ref(new URLSearchParams(window.location.search).get('view') === 'classic');
const customUiFrame = ref(null);
const showBespokeUi = computed(
  () => Boolean(spec.value?.customUi?.enabled && !useClassicView.value && !effectivelyOffline.value && !pausedState.value)
);
const customUiSrc = computed(() => {
  if (!spec.value?.customUi?.enabled) return '';
  const ts = encodeURIComponent(spec.value.customUi.generatedAt || '');
  return `/api/apps/${props.slug}/ui?role=${encodeURIComponent(role.value)}&lang=${encodeURIComponent(lang.value)}&v=${ts}`;
});
const isOffline = ref(!navigator.onLine);
const simulateOffline = ref(false);
const effectivelyOffline = computed(() => isOffline.value || simulateOffline.value);
const usedOfflineCache = ref(false);
const offlineQueue = ref([]);

const search = ref('');
const selectedDistrict = ref('');
const selectedStatusFilter = ref('');
const showAddModal = ref(false);
const showEditModal = ref(false);
const editingRecordId = ref(null);
const editForm = ref({});
const editError = ref('');
const showInstallModal = ref(false);
const deferredInstallPrompt = ref(null);
const newRecord = ref({});
const saveError = ref('');
const updatingId = ref(null);
const toast = ref('');

const CACHE_KEY = computed(() => `machibox_cache_${props.slug}_${role.value}`);
const QUEUE_KEY = computed(() => `machibox_queue_${props.slug}`);
const themeClass = computed(() => `theme-${spec.value?.theme || 'civic-paper'}`);
const appLogoUrl = computed(() => spec.value?.branding?.logoUrl || '/mascots/sakuragawa-crest.png');
const appBrandStyle = computed(() => {
  const accent = spec.value?.branding?.accentColor;
  if (!accent || !/^#[0-9a-fA-F]{6}$/.test(accent)) return {};
  return {
    '--brand': accent,
    '--brand-pressed': `color-mix(in srgb, ${accent} 82%, #000000)`,
    '--brand-tint': `color-mix(in srgb, ${accent} 10%, #ffffff)`,
    '--brand-border': `color-mix(in srgb, ${accent} 28%, #ffffff)`,
  };
});

const KANJI_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function districtSortKey(label) {
  const s = String(label || '');
  const m = s.match(/第([一二三四五六七八九十\d]+)/);
  if (m) {
    const n = KANJI_NUM[m[1]] ?? Number(m[1]);
    if (!Number.isNaN(n)) return n;
  }
  return 999;
}

const districts = computed(() => {
  const df = spec.value?.districtField;
  if (!df) return [];
  return [...new Set(records.value.map((r) => r[df]).filter(Boolean))].sort((a, b) => {
    const ka = districtSortKey(a);
    const kb = districtSortKey(b);
    if (ka !== kb) return ka - kb;
    return String(a).localeCompare(String(b), 'ja');
  });
});

const statusField = computed(() =>
  spec.value?.fields?.find((f) => f.slug === 'evacuation_status' || f.slug === 'status')
);

const photoField = computed(() =>
  spec.value?.fields?.find((f) => f.type === 'photo' || f.slug === 'photo_url')
);

function isPhotoField(f) {
  return f?.type === 'photo' || f?.slug === 'photo_url';
}

function isSafePhotoUrl(val) {
  const s = String(val || '').trim();
  return /^\/(town|api\/apps\/[a-z0-9-]+\/photos\/)[a-zA-Z0-9._/-]+$/.test(s);
}

/**
 * Build a privacy-safe external Google Maps search link for any record card.
 * In public mode, ONLY uses fields with publicVisibility === 'public' (never personal names or private street numbers!).
 */
function recordMapUrl(rec) {
  if (!rec || !spec.value) return '';
  const townPrefix = `${townInfo.value.prefectureJa || ''}${townInfo.value.nameJa || ''}`.trim();
  const fields = spec.value.fields || [];
  const locCandidates = [];

  for (const f of fields) {
    if (isPhotoField(f) || f.slug === statusField.value?.slug) continue;
    if (role.value === 'public' && f.publicVisibility !== 'public') continue;
    const val = String(rec[f.slug] || '').trim();
    if (!val || val === '🔒 職員専用' || val.includes('***')) continue;
    if (/location|spot|site|facility|place|address|場所|地点|施設|公園|住所/i.test(`${f.slug} ${f.label}`)) {
      locCandidates.push(val);
    }
  }
  if (locCandidates.length === 0 && spec.value.districtField) {
    const dist = String(rec[spec.value.districtField] || '').trim();
    if (dist) locCandidates.push(dist.replace(/（.*）/, ''));
  }
  if (locCandidates.length === 0) return '';
  const query = `${townPrefix} ${locCandidates[0]}`.trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

const uploadingPhoto = ref(false);
async function handleFieldPhotoUpload(ev, targetForm, fieldSlug) {
  const file = ev.target?.files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast(lang.value === 'ja' ? '写真は2MB以下にしてください' : 'Photo must be under 2MB');
    return;
  }
  uploadingPhoto.value = true;
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const res = await fetch(`/api/apps/${props.slug}/photos`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: staffAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ dataUrl }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Photo upload failed');
    targetForm[fieldSlug] = data.url;
    showToast(lang.value === 'ja' ? '現場写真を保存しました' : 'Field photo attached');
  } catch (err) {
    showToast(err.message);
  } finally {
    uploadingPhoto.value = false;
    if (ev.target) ev.target.value = '';
  }
}

const isSensitiveRoster = computed(() =>
  (spec.value?.fields || []).some((f) => f.pii === 'sensitive_health' || f.publicVisibility === 'clerk_only')
);

const appUi = computed(() => spec.value?.ui || { appType: 'field-dispatch', primaryUnitJa: '件', showDistrictBoard: true });
const appType = computed(() => appUi.value.appType || 'field-dispatch');

const birthField = computed(() =>
  (spec.value?.fields || []).find((f) => f.pii === 'birthdate' || /birth|生年月日/i.test(`${f.slug} ${f.label}`))
);

const dateTrackerField = computed(() => {
  const slug = appUi.value.dateTrackerField || analytics.value?.dateStats?.dateField;
  if (slug) return (spec.value?.fields || []).find((f) => f.slug === slug) || null;
  return (spec.value?.fields || []).find((f) => f.type === 'date' && f.slug !== birthField.value?.slug) || null;
});

const highlightFieldObj = computed(() => {
  const slug = appUi.value.highlightField;
  if (!slug) return null;
  return (spec.value?.fields || []).find((f) => f.slug === slug) || null;
});

function todayIsoLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function calcAge(isoStr) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const now = new Date();
  let age = now.getFullYear() - Number(m[1]);
  const md = now.getMonth() + 1 - Number(m[2]);
  if (md < 0 || (md === 0 && now.getDate() < Number(m[3]))) age--;
  return age >= 0 && age <= 125 ? age : null;
}

function calcDaysAgo(isoStr) {
  const m = String(isoStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((todayUtc - target) / 86400000));
}

function recordAge(rec) {
  if (!birthField.value) return null;
  return calcAge(rec[birthField.value.slug]);
}

function recordCareFreshness(rec) {
  if (!dateTrackerField.value) return null;
  const raw = String(rec[dateTrackerField.value.slug] || '').trim();
  const days = calcDaysAgo(raw);
  const overdueDays = Number(appUi.value.overdueDays || 2);
  if (appType.value === 'wildlife-radar') {
    const st = statusField.value ? String(rec[statusField.value.slug] || '') : '';
    const isSafe = /安全確認|完了/.test(st);
    if (days === null) {
      return { days: null, raw: '日付未記録', pct: 50, tone: 'warn', labelJa: '目撃日未記録', labelEn: 'Date not logged' };
    }
    if (isSafe) {
      return { days, raw, pct: 100, tone: 'success', labelJa: `パトロール安全確認済（目撃 ${raw}）`, labelEn: `Patrol verified safe (${raw})` };
    }
    if (days === 0) {
      return { days: 0, raw, pct: 96, tone: 'danger', labelJa: `🔴 本日目撃・通学路厳重警戒（${raw}）`, labelEn: `🔴 Sighted TODAY — High Alert (${raw})` };
    }
    if (days === 1) {
      return { days: 1, raw, pct: 74, tone: 'danger', labelJa: `🟠 昨日目撃（48時間警戒中 · ${raw}）`, labelEn: `🟠 Yesterday — 48h Alert (${raw})` };
    }
    if (days <= 3) {
      return { days, raw, pct: 48, tone: 'warn', labelJa: `🟡 ${days}日前に目撃・見守り継続（${raw}）`, labelEn: `🟡 ${days}d ago — Monitor (${raw})` };
    }
    return { days, raw, pct: 22, tone: 'ok', labelJa: `${days}日経過・落ち着き傾向（${raw}）`, labelEn: `${days}d ago — Cooling down (${raw})` };
  }
  if (days === null) {
    return { days: null, raw: '未記録', pct: 12, tone: 'danger', labelJa: 'まだ記録がありません', labelEn: 'Not logged yet' };
  }
  if (days === 0) {
    return { days: 0, raw, pct: 100, tone: 'success', labelJa: `本日実施済（${raw}）`, labelEn: `Done today (${raw})` };
  }
  if (days === 1) {
    return { days: 1, raw, pct: 74, tone: 'ok', labelJa: `昨日実施（1日前 · ${raw}）`, labelEn: `Yesterday (1d ago)` };
  }
  if (days < overdueDays + 2) {
    return { days, raw, pct: 42, tone: 'warn', labelJa: `${days}日経過 · そろそろ対応（${raw}）`, labelEn: `${days}d ago · Due soon` };
  }
  return { days, raw, pct: 16, tone: 'danger', labelJa: `${days}日経過 · 早めの対応が必要（${raw}）`, labelEn: `${days}d overdue!` };
}

const activeAgeCohortCount = computed(() => {
  const st = analytics.value?.ageStats;
  if (!st?.hasAgeData) return 0;
  if (selectedAgeMin.value === 65) return st.over65;
  if (selectedAgeMin.value === 85) return st.over85;
  return st.over75;
});

function districtAgeCount(d) {
  if (selectedAgeMin.value === 65) return d.over65;
  if (selectedAgeMin.value === 85) return d.over85;
  return d.over75;
}

const sortedDistrictBoard = computed(() => {
  const list = analytics.value?.districtBreakdown || [];
  return list.slice().sort((a, b) => {
    const ka = districtSortKey(a.district);
    const kb = districtSortKey(b.district);
    if (ka !== kb) return ka - kb;
    return String(a.district).localeCompare(String(b.district), 'ja');
  });
});

function urgencyRank(rec) {
  if (appType.value === 'care-tracker' && dateTrackerField.value) {
    const f = recordCareFreshness(rec);
    const st = statusField.value ? String(rec[statusField.value.slug] || '') : '';
    if (/乾燥|枯れ|要注意|要確認|緊急/.test(st)) return 0;
    if (f?.tone === 'danger') return 1;
    if (f?.tone === 'warn') return 2;
    if (f?.tone === 'ok') return 3;
    return 4;
  }
  if (!statusField.value) return 5;
  const s = String(rec[statusField.value.slug] || '');
  if (/緊急|要警戒|枯れ|乾燥/.test(s)) return 0;
  if (/未確認|未実施|未水やり|受付済|目撃/.test(s)) return 1;
  if (/向かい|中|パトロール|利用中/.test(s)) return 2;
  if (/完了|済|予約可/.test(s)) return 3;
  return 2;
}

const filteredRecords = computed(() => {
  const overdueDays = Number(appUi.value.overdueDays || 2);
  return records.value
    .filter((r) => {
      if (selectedDistrict.value && spec.value?.districtField && r[spec.value.districtField] !== selectedDistrict.value) {
        return false;
      }
      if (selectedStatusFilter.value && statusField.value && r[statusField.value.slug] !== selectedStatusFilter.value) {
        return false;
      }
      if (filterAgeOver.value && birthField.value) {
        const age = recordAge(r);
        if (age !== null && age < selectedAgeMin.value) return false;
      }
      if (filterOverdueOnly.value && dateTrackerField.value) {
        const days = calcDaysAgo(r[dateTrackerField.value.slug]);
        if (appType.value === 'wildlife-radar') {
          if (days === null || days > 1) return false;
        } else if (days !== null && days < overdueDays) {
          return false;
        }
      }
      if (search.value.trim()) {
        const q = search.value.trim().toLowerCase();
        return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
      }
      return true;
    })
    .slice()
    .sort((a, b) => urgencyRank(a) - urgencyRank(b));
});

const whisperNote = computed(() => {
  if (effectivelyOffline.value) {
    return lang.value === 'ja'
      ? offlineQueue.value.length
        ? `オフライン稼働中ですばこ。未送信の更新 ${offlineQueue.value.length}件は通信が戻りしだい自動で反映します。`
        : '通信が切れても、手元の記録確認と状況更新ができますばこ。'
      : offlineQueue.value.length
        ? `Offline mode: ${offlineQueue.value.length} update(s) queued to sync when back online.`
        : 'Working offline from local device cache.';
  }
  if (isStaffUnlocked.value) {
    if (sessionUser.value) {
      return lang.value === 'ja'
        ? `${sessionUser.value.nameJa}さん（${sessionUser.value.departmentJa || '役場'}）としてログイン中ですばこ。記録の更新や編集ができます。`
        : `Signed in as ${sessionUser.value.nameEn}. Tap status buttons or Edit to update records.`;
    }
    return lang.value === 'ja'
      ? '職員モードですばこ。下のボタンから1タップで状況更新や編集ができます。'
      : 'Staff mode active. Tap status buttons or Edit to save updates.';
  }
  return lang.value === 'ja'
    ? '個人情報を伏せ字で保護しています。連絡先の確認や更新は「職員」から開いてくださいねばこ。'
    : 'Personal contact details are masked here. Switch to Staff to view and update.';
});

function showToast(msg) {
  toast.value = msg;
  setTimeout(() => {
    if (toast.value === msg) toast.value = '';
  }, 2400);
}

async function hashPinLocal(pin) {
  const text = `machibox_offline_v1:${props.slug}:${String(pin || '')}`;
  if (window.crypto?.subtle) {
    const buf = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function staffAuthHeaders(extra = {}) {
  const h = { ...extra };
  if (clerkPin.value) h['X-Clerk-Pin'] = clerkPin.value;
  return h;
}

async function persistCache() {
  try {
    const pinHash = role.value === 'clerk' && pinVerified.value && clerkPin.value ? await hashPinLocal(clerkPin.value) : null;
    localStorage.setItem(
      CACHE_KEY.value,
      JSON.stringify({ spec: spec.value, records: records.value, analytics: analytics.value, pinHash, sessionAuth: Boolean(sessionUser.value), cachedAt: new Date().toISOString() })
    );
  } catch {}
}

function saveQueue() {
  try {
    localStorage.setItem(QUEUE_KEY.value, JSON.stringify(offlineQueue.value));
  } catch {}
}

async function fetchRecords() {
  loading.value = true;
  loadError.value = '';
  pausedState.value = null;
  usedOfflineCache.value = false;

  if (effectivelyOffline.value) {
    const cachedRaw = localStorage.getItem(CACHE_KEY.value);
    if (!cachedRaw) {
      loadError.value = lang.value === 'ja' ? 'オフライン用データがまだ保存されていません。' : 'No offline cache saved yet.';
      loading.value = false;
      return;
    }
    const cached = JSON.parse(cachedRaw);
    if (role.value === 'clerk' && !sessionUser.value) {
      const candidateHash = await hashPinLocal(clerkPin.value);
      if (!cached.pinHash || candidateHash !== cached.pinHash) {
        pinVerified.value = false;
        pinError.value = lang.value === 'ja' ? 'PINが一致しません（オフライン認証拒否）' : 'Incorrect PIN (offline verification rejected)';
        showPinModal.value = true;
        loading.value = false;
        return;
      }
      pinVerified.value = true;
      showPinModal.value = false;
      pinError.value = '';
    }
    spec.value = cached.spec;
    records.value = cached.records || [];
    if (cached.analytics) analytics.value = cached.analytics;
    usedOfflineCache.value = true;
    loading.value = false;
    return;
  }

  const endpoint =
    role.value === 'clerk'
      ? `/api/apps/${props.slug}/clerk/records`
      : `/api/apps/${props.slug}/public/records`;

  try {
    const res = await fetch(endpoint, {
      credentials: 'same-origin',
      headers: role.value === 'clerk' ? staffAuthHeaders() : {},
    });
    const data = await res.json();

    if (res.status === 423 || data.paused) {
      pausedState.value = data;
      if (data.spec) spec.value = data.spec;
      records.value = [];
      analytics.value = null;
      loading.value = false;
      return;
    }
    if (res.status === 401 || res.status === 429) {
      pinVerified.value = false;
      sessionUser.value = null;
      pinError.value =
        res.status === 429
          ? (lang.value === 'ja' ? '入力ミスの回数上限に達しました。少し待ってから再度お試しください。' : data.error)
          : (lang.value === 'ja' ? '職員PINが正しくありません。' : 'Incorrect Staff PIN.');
      showPinModal.value = true;
      loading.value = false;
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    spec.value = data.spec;
    records.value = data.records || [];
    if (data.analytics) analytics.value = data.analytics;
    if (data.town) townInfo.value = data.town;
    if (data.authenticatedUser) sessionUser.value = data.authenticatedUser;
    if (role.value === 'clerk') {
      pinVerified.value = true;
      showPinModal.value = false;
      pinError.value = '';
    }
    await persistCache();
  } catch (err) {
    const cachedRaw = localStorage.getItem(CACHE_KEY.value);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (role.value === 'clerk' && !sessionUser.value) {
        const candidateHash = await hashPinLocal(clerkPin.value);
        if (!cached.pinHash || candidateHash !== cached.pinHash) {
          pinVerified.value = false;
          pinError.value = lang.value === 'ja' ? 'PINが一致しません（オフライン認証拒否）' : 'Incorrect PIN (offline check)';
          showPinModal.value = true;
          loading.value = false;
          return;
        }
        pinVerified.value = true;
        showPinModal.value = false;
      }
      spec.value = cached.spec;
      records.value = cached.records || [];
      usedOfflineCache.value = true;
    } else {
      loadError.value = err.message;
    }
  } finally {
    loading.value = false;
  }
}

async function flushOfflineQueue() {
  if (effectivelyOffline.value || offlineQueue.value.length === 0 || !isStaffUnlocked.value) return;
  const remaining = [];
  for (const item of offlineQueue.value) {
    try {
      const res = await fetch(`/api/apps/${props.slug}/records/${item.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: staffAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(item.patch),
      });
      if (!res.ok) remaining.push(item);
    } catch {
      remaining.push(item);
    }
  }
  offlineQueue.value = remaining;
  saveQueue();
  if (remaining.length === 0) {
    await fetchRecords();
    showToast(lang.value === 'ja' ? 'オフラインの記録を同期しました' : 'Synced offline updates');
  }
}

async function toggleOfflineSim() {
  simulateOffline.value = !simulateOffline.value;
  if (!simulateOffline.value) {
    await flushOfflineQueue();
  }
}

function switchToPublic() {
  role.value = 'public';
  fetchRecords();
}

async function logoutStaff() {
  if (sessionUser.value && window.self === window.top) {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    sessionUser.value = null;
  }
  role.value = 'public';
  pinVerified.value = false;
  clerkPin.value = '';
  await fetchRecords();
}

function openClerkLogin() {
  if (pinVerified.value || sessionUser.value) {
    role.value = 'clerk';
    fetchRecords();
  } else {
    pinError.value = '';
    showPinModal.value = true;
  }
}

async function submitPin() {
  role.value = 'clerk';
  await fetchRecords();
  syncCustomUiFrame();
}

async function applyFieldPatch(record, patch) {
  if (!isStaffUnlocked.value) return;
  if (effectivelyOffline.value) {
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = { ...records.value[idx], ...patch };
    offlineQueue.value.push({ id: record.id, patch, queuedAt: new Date().toISOString() });
    saveQueue();
    await persistCache();
    showToast(lang.value === 'ja' ? '端末に一時保存しました（復旧時に自動同期）' : 'Saved locally — will sync when online');
    return;
  }
  updatingId.value = record.id;
  try {
    const res = await fetch(`/api/apps/${props.slug}/records/${record.id}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: staffAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Update failed');
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = data.record;
    await persistCache();
    // Refresh live analytics silently in background so KPIs & quartier progress bars update immediately
    if (!effectivelyOffline.value) {
      const ep = role.value === 'clerk' ? `/api/apps/${props.slug}/clerk/records` : `/api/apps/${props.slug}/public/records`;
      fetch(ep, { credentials: 'same-origin', headers: role.value === 'clerk' ? staffAuthHeaders() : {} })
        .then((r) => r.json())
        .then((fresh) => { if (fresh?.analytics) analytics.value = fresh.analytics; })
        .catch(() => {});
    }
    if (data.conflictProtected) {
      showToast(lang.value === 'ja' ? 'より新しい優先ステータスを保護しました' : 'Protected higher-priority status');
    } else {
      showToast(lang.value === 'ja' ? '更新を保存しました' : 'Saved');
    }
  } catch {
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = { ...records.value[idx], ...patch };
    offlineQueue.value.push({ id: record.id, patch, queuedAt: new Date().toISOString() });
    saveQueue();
    await persistCache();
  } finally {
    updatingId.value = null;
  }
}

function quickUpdateStatus(record, newStatus) {
  if (!statusField.value) return;
  const patch = { [statusField.value.slug]: newStatus };
  // If setting completed status on a care-tracker app, automatically stamp today's care date too!
  if (appType.value === 'care-tracker' && dateTrackerField.value && /完了|済/.test(String(newStatus || ''))) {
    patch[dateTrackerField.value.slug] = todayIsoLocal();
  }
  return applyFieldPatch(record, patch);
}

function runHeroCareAction(record) {
  if (!statusField.value) return;
  const completed = appUi.value.completedStatus || statusField.value.options?.find((o) => !/受付済/.test(o) && /完了|安全確認|済/.test(o)) || statusField.value.options?.[0];
  const patch = { [statusField.value.slug]: completed };
  // For care-tracker (watering/delivery), stamp today's date; for wildlife-radar, preserve the historical sighting date!
  if (appType.value === 'care-tracker' && dateTrackerField.value) {
    patch[dateTrackerField.value.slug] = todayIsoLocal();
  }
  return applyFieldPatch(record, patch);
}

function toggleBookingStatus(record) {
  if (!statusField.value) return;
  const cur = String(record[statusField.value.slug] || '');
  const opts = statusField.value.options || ['予約可', '利用中'];
  const availOpt = opts.find((o) => /予約可|空/.test(o)) || opts[0];
  const busyOpt = opts.find((o) => /利用中|予約済/.test(o)) || opts[1] || opts[0];
  const next = cur === availOpt ? busyOpt : availOpt;
  return applyFieldPatch(record, { [statusField.value.slug]: next });
}

function filterByUrgent() {
  if (!statusField.value) return;
  const urgOpt = appUi.value.urgentStatus || (statusField.value.options || []).find((o) => /緊急|乾燥|枯れ|要警戒|要確認|不在/.test(o));
  if (!urgOpt) return;
  selectedStatusFilter.value = selectedStatusFilter.value === urgOpt ? '' : urgOpt;
}

function filterByCompleted() {
  if (!statusField.value) return;
  const compOpt = appUi.value.completedStatus || (statusField.value.options || []).find((o) => /完了|済|予約可/.test(o));
  if (!compOpt) return;
  selectedStatusFilter.value = selectedStatusFilter.value === compOpt ? '' : compOpt;
}

function updateCustomField(record, fieldSlug, value) {
  return applyFieldPatch(record, { [fieldSlug]: value });
}

function openEditRecord(rec) {
  editError.value = '';
  editingRecordId.value = rec.id;
  const draft = {};
  for (const f of spec.value?.fields || []) {
    draft[f.slug] = rec[f.slug] ?? '';
  }
  editForm.value = draft;
  showEditModal.value = true;
}

async function saveEditedRecord() {
  if (!editingRecordId.value) return;
  editError.value = '';
  updatingId.value = editingRecordId.value;
  try {
    const res = await fetch(`/api/apps/${props.slug}/records/${editingRecordId.value}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: staffAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(editForm.value),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update');
    const idx = records.value.findIndex((r) => r.id === editingRecordId.value);
    if (idx !== -1) records.value[idx] = data.record;
    showEditModal.value = false;
    await persistCache();
    syncCustomUiFrame();
    showToast(lang.value === 'ja' ? '記録を更新しました' : 'Record updated');
  } catch (err) {
    editError.value = err.message;
  } finally {
    updatingId.value = null;
  }
}

async function downloadCsv() {
  try {
    const res = await fetch(`/api/apps/${props.slug}/export.csv`, {
      credentials: 'same-origin',
      headers: staffAuthHeaders(),
    });
    if (!res.ok) throw new Error('CSV export failed');
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${props.slug}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast(lang.value === 'ja' ? 'Excel用CSVを保存しました' : 'Downloaded Excel CSV');
  } catch (err) {
    showToast(err.message);
  }
}

function printPage() {
  window.print();
}

function openAddRecord() {
  saveError.value = '';
  const blank = {};
  for (const f of spec.value?.fields || []) {
    blank[f.slug] = f.options?.[0] || '';
  }
  newRecord.value = blank;
  showAddModal.value = true;
}

async function createNewRecord() {
  saveError.value = '';
  try {
    const res = await fetch(`/api/apps/${props.slug}/records`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: staffAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newRecord.value),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save');
    records.value.unshift(data.record);
    showAddModal.value = false;
    await persistCache();
    syncCustomUiFrame();
    showToast(lang.value === 'ja' ? '新しく登録しました' : 'Record added');
  } catch (err) {
    saveError.value = err.message;
  }
}

function formatMaskedDisplay(val) {
  if (val === '🔒 職員専用') return lang.value === 'ja' ? '職員のみ表示' : 'Staff only';
  return val || '—';
}

function isPhoneField(f) {
  return f.type === 'tel' || f.pii === 'phone';
}

function statusTone(val) {
  const s = String(val || '');
  if (/完了|安全確認|予約可/.test(s)) return 'success';
  if (/緊急|枯れ|乾燥|要警戒|要確認/.test(s)) return 'danger';
  if (/向かい|中|パトロール|利用中/.test(s)) return 'warn';
  return '';
}

function onOnline() {
  isOffline.value = false;
  flushOfflineQueue().then(() => fetchRecords());
}
function onOffline() {
  isOffline.value = true;
}
function onBeforeInstallPrompt(ev) {
  ev.preventDefault();
  deferredInstallPrompt.value = ev;
}

async function triggerInstall() {
  if (deferredInstallPrompt.value) {
    deferredInstallPrompt.value.prompt();
    await deferredInstallPrompt.value.userChoice.catch(() => {});
    deferredInstallPrompt.value = null;
    showInstallModal.value = false;
    return;
  }
  showInstallModal.value = true;
}

function syncCustomUiFrame() {
  const win = customUiFrame.value?.contentWindow;
  if (!win) return;
  try {
    win.postMessage(
      {
        source: 'machibox-host',
        type: 'sync',
        role: role.value,
        pinVerified: pinVerified.value,
        clerkPin: clerkPin.value,
        sessionUser: sessionUser.value ? { ...sessionUser.value } : null,
        lang: lang.value,
      },
      window.location.origin
    );
  } catch {}
}

function onCustomUiMessage(ev) {
  if (ev.origin !== window.location.origin) return;
  const d = ev.data || {};
  if (d.source !== 'machibox-custom-ui' || d.slug !== props.slug) return;
  if (d.type === 'ready') {
    syncCustomUiFrame();
  } else if (d.type === 'open-add') {
    if (isStaffUnlocked.value) openAddRecord();
    else openClerkLogin();
  } else if (d.type === 'open-edit') {
    const rec = records.value.find((r) => String(r.id) === String(d.id));
    if (rec && isStaffUnlocked.value) openEditRecord(rec);
    else if (!isStaffUnlocked.value) openClerkLogin();
  } else if (d.type === 'request-clerk-auth') {
    openClerkLogin();
  } else if (d.type === 'export-csv') {
    downloadCsv();
  } else if (d.type === 'toggle-classic') {
    useClassicView.value = !useClassicView.value;
  } else if (d.type === 'role-changed' && (d.role === 'public' || d.role === 'clerk')) {
    role.value = d.role;
    fetchRecords();
  } else if (d.type === 'records-changed') {
    fetchRecords();
  }
}

onMounted(async () => {
  const link = document.getElementById('pwa-manifest-link');
  if (link) link.setAttribute('href', `/api/apps/${props.slug}/manifest.webmanifest`);
  try {
    offlineQueue.value = JSON.parse(localStorage.getItem(QUEUE_KEY.value) || '[]');
  } catch {
    offlineQueue.value = [];
  }
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  window.addEventListener('message', onCustomUiMessage);

  // Unified local cookie session check: signed-in town staff unlock Staff mode automatically!
  if (!effectivelyOffline.value) {
    try {
      const meRes = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (meRes.ok) {
        const me = await meRes.json();
        if (me.town) townInfo.value = me.town;
        if (me.user) {
          sessionUser.value = me.user;
          role.value = 'clerk';
          pinVerified.value = true;
        }
      }
    } catch {}
  }
  await fetchRecords();
});

onUnmounted(() => {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  window.removeEventListener('message', onCustomUiMessage);
});
</script>

<template>
  <div class="pwa-shell" :class="[themeClass, { 'bespoke-active': showBespokeUi }]" :style="appBrandStyle" :lang="lang">
    <!-- Full-Bleed AI-Generated Bespoke Standalone UI (backed by hardened MachiBox SQLite/Auth/PII APIs!) -->
    <iframe
      v-if="showBespokeUi"
      ref="customUiFrame"
      class="bespoke-app-frame"
      :src="customUiSrc"
      :title="spec?.titleJa || slug"
    ></iframe>

    <!-- Classic Deterministic Vue Fallback / Offline / Maintenance Shell -->
    <template v-else>
    <!-- Quiet Ikitai-inspired sticky header with bespoke per-app logo -->
    <header class="pwa-header">
      <div class="pwa-header-inner">
        <div class="header-left">
          <a href="/studio" class="crest-link" :title="lang === 'ja' ? 'アプリ一覧へ戻る' : 'Back to Town Apps'">
            <img :src="appLogoUrl" :alt="spec?.titleJa || slug" class="pwa-app-logo" />
          </a>
          <div class="header-titles">
            <div class="pwa-kicker">
              <a href="/studio" class="back-link">{{ lang === 'ja' ? townInfo.nameJa : townInfo.nameEn }}</a>
              <span class="sep">/</span>
              <span>{{ lang === 'ja' ? (spec?.departmentJa || '役場') : (spec?.departmentEn || 'Town Hall') }}</span>
            </div>
            <h1 class="pwa-title">
              {{ spec ? (lang === 'ja' ? spec.titleJa : spec.titleEn) : (lang === 'ja' ? '読み込み中…' : 'Loading…') }}
            </h1>
          </div>
        </div>

        <div class="pwa-actions no-print">
          <div class="role-toggle" role="tablist">
            <button
              type="button"
              class="role-pill"
              :class="{ active: role === 'public' }"
              @click="switchToPublic"
            >
              {{ isSensitiveRoster
                ? (lang === 'ja' ? '伏せ字' : 'Masked')
                : (lang === 'ja' ? '公開' : 'Public') }}
            </button>
            <button
              type="button"
              class="role-pill"
              :class="{ active: isStaffUnlocked }"
              @click="openClerkLogin"
            >
              {{ lang === 'ja' ? '職員' : 'Staff' }}
            </button>
          </div>
          <button
            v-if="isStaffUnlocked"
            type="button"
            class="lang-btn logout-pill"
            @click="logoutStaff"
          >
            {{ lang === 'ja' ? 'ログアウト' : 'Log out' }}
          </button>
          <button
            v-if="spec?.customUi?.enabled && useClassicView"
            type="button"
            class="lang-btn bespoke-return-btn"
            @click="useClassicView = false"
          >
            ✨ {{ lang === 'ja' ? 'AI専用UIへ' : 'Bespoke UI' }}
          </button>
          <button type="button" class="lang-btn" @click="lang = lang === 'ja' ? 'en' : 'ja'">
            {{ lang === 'ja' ? 'EN' : '日本語' }}
          </button>
        </div>
      </div>
    </header>

    <main class="pwa-main">
      <!-- Offline status strip (only when offline or queued) -->
      <div v-if="effectivelyOffline || usedOfflineCache || offlineQueue.length" class="offline-banner">
        <strong>{{ lang === 'ja' ? 'オフライン稼働中' : 'Working Offline' }}</strong>
        <span>
          {{ lang === 'ja'
            ? `手元のデータで閲覧・更新できます（未同期 ${offlineQueue.length}件）`
            : `Local cache active (${offlineQueue.length} pending sync)` }}
        </span>
      </div>

      <!-- Quiet compact Machibako whisper bar -->
      <div class="whisper-bar no-print">
        <img
          :src="effectivelyOffline ? '/mascots/machibako-working.png' : '/mascots/machibako-happy.png'"
          alt="Machibako"
          class="whisper-avatar"
        />
        <p class="whisper-text">{{ whisperNote }}</p>
        <span v-if="!loading || spec" class="quiet-pill tabular">{{ records.length }}{{ lang === 'ja' ? (appUi.primaryUnitJa || '件') : ' items' }}</span>
      </div>

      <!-- ACTIVE WILDLIFE / SCHOOL-ROUTE ALERT BANNER -->
      <div v-if="appType === 'wildlife-radar' && analytics && !loading && (analytics.urgentCount > 0 || analytics.dateStats?.recent48hCount > 0)" class="wildlife-alert-banner">
        <strong>{{ lang === 'ja' ? '⚠️ 通学路・出没警戒アラート' : '⚠️ Active Wildlife Alert' }}</strong>
        <span>
          {{ lang === 'ja'
            ? `直近48時間の目撃 ${analytics.dateStats?.recent48hCount || 0}件 · 要緊急警戒 ${analytics.urgentCount}件（登下校の見守り・複数人移動を推奨）`
            : `${analytics.dateStats?.recent48hCount || 0} sighting(s) in last 48h · ${analytics.urgentCount} high-alert area(s)` }}
        </span>
      </div>

      <!-- ========================================================= -->
      <!-- PURPOSE-BUILT DOMAIN COMMAND KPI BOARD (NOT A GENERIC TABLE!) -->
      <!-- ========================================================= -->
      <section v-if="analytics && !loading && !pausedState" class="domain-kpi-grid" :class="`kpi-${appType}`">
        <!-- Archetype 0: WILDLIFE & BEAR SCHOOL-ROUTE RADAR -->
        <template v-if="appType === 'wildlife-radar'">
          <div class="kpi-tile">
            <span class="kpi-label">{{ lang === 'ja' ? '目撃・通報件数' : 'Total Sightings' }}</span>
            <strong class="kpi-val tabular">{{ analytics.total }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ sortedDistrictBoard.length }}{{ lang === 'ja' ? '地区で記録' : ' districts' }}</span>
          </div>

          <button
            type="button"
            class="kpi-tile interactive urgent"
            :class="{ active: filterOverdueOnly, hasAlert: (analytics.dateStats?.recent48hCount || 0) > 0 }"
            @click="filterOverdueOnly = !filterOverdueOnly"
          >
            <span class="kpi-label">{{ lang === 'ja' ? '48時間以内の目撃' : 'Last 48h Sightings' }}</span>
            <strong class="kpi-val tabular">{{ analytics.dateStats?.recent48hCount || 0 }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ filterOverdueOnly ? (lang === 'ja' ? '直近のみ表示中' : 'Filtered to 48h') : (lang === 'ja' ? 'タップで直近絞込' : 'Tap to filter') }}</span>
          </button>

          <button type="button" class="kpi-tile interactive urgent" :class="{ hasAlert: analytics.urgentCount > 0 }" @click="filterByUrgent">
            <span class="kpi-label">{{ lang === 'ja' ? '要緊急警戒' : 'High Alert' }}</span>
            <strong class="kpi-val tabular">{{ analytics.urgentCount }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ lang === 'ja' ? '通学路・優先巡回' : 'Priority patrol' }}</span>
          </button>

          <button type="button" class="kpi-tile interactive success" @click="filterByCompleted">
            <span class="kpi-label">{{ lang === 'ja' ? 'パトロール安全確認' : 'Verified Safe' }}</span>
            <strong class="kpi-val tabular">{{ analytics.completedCount }}<small> / {{ analytics.total }}</small></strong>
            <div class="kpi-progress-track">
              <div class="kpi-progress-fill" :style="{ width: `${analytics.completionPct}%` }"></div>
            </div>
          </button>
        </template>

        <!-- Archetype 1: EVACUATION / WELFARE COMMAND (Total, 65+/75+/85+ Age Cohort, Urgent Triage, Completion %) -->
        <template v-else-if="appType === 'evacuation-command'">
          <div class="kpi-tile">
            <span class="kpi-label">{{ lang === 'ja' ? '要支援対象者' : 'Total Residents' }}</span>
            <strong class="kpi-val tabular">{{ analytics.total }}<small>{{ lang === 'ja' ? '名' : '' }}</small></strong>
            <span v-if="analytics.ageStats?.avgAge" class="kpi-sub tabular">
              {{ lang === 'ja' ? `平均 ${analytics.ageStats.avgAge}歳` : `Avg age ${analytics.ageStats.avgAge}` }}
            </span>
          </div>

          <div
            v-if="analytics.ageStats?.hasAgeData"
            class="kpi-tile interactive"
            :class="{ active: filterAgeOver }"
            @click="isStaffUnlocked && (filterAgeOver = !filterAgeOver)"
          >
            <div class="kpi-head-flex">
              <span class="kpi-label">{{ lang === 'ja' ? `${selectedAgeMin}歳以上` : `Age ${selectedAgeMin}+` }}</span>
              <div class="age-chip-bar" @click.stop>
                <button
                  v-for="th in [65, 75, 85]"
                  :key="th"
                  type="button"
                  class="age-mini-btn tabular"
                  :class="{ active: selectedAgeMin === th }"
                  @click="selectedAgeMin = th"
                >
                  {{ th }}+
                </button>
              </div>
            </div>
            <strong class="kpi-val tabular">{{ activeAgeCohortCount }}<small>{{ lang === 'ja' ? '名' : '' }}</small></strong>
            <span class="kpi-sub">
              {{ analytics.total ? `${Math.round((activeAgeCohortCount / analytics.total) * 100)}%` : '0%' }}
              {{ isStaffUnlocked ? (filterAgeOver ? (lang === 'ja' ? '· 絞り込み中' : '· Filtered') : (lang === 'ja' ? '· タップで絞込' : '· Tap to filter')) : (lang === 'ja' ? '· 集計のみ公開' : '· Aggregate only') }}
            </span>
          </div>

          <button type="button" class="kpi-tile interactive urgent" :class="{ hasAlert: analytics.urgentCount > 0 }" @click="filterByUrgent">
            <span class="kpi-label">{{ lang === 'ja' ? '要緊急支援' : 'Urgent Rescue' }}</span>
            <strong class="kpi-val tabular">{{ analytics.urgentCount }}<small>{{ lang === 'ja' ? '名' : '' }}</small></strong>
            <span class="kpi-sub">{{ lang === 'ja' ? 'タップで最優先表示' : 'Tap to triage' }}</span>
          </button>

          <button type="button" class="kpi-tile interactive success" @click="filterByCompleted">
            <span class="kpi-label">{{ lang === 'ja' ? '避難完了' : 'Evacuated' }}</span>
            <strong class="kpi-val tabular">{{ analytics.completedCount }}<small> / {{ analytics.total }}</small></strong>
            <div class="kpi-progress-track">
              <div class="kpi-progress-fill" :style="{ width: `${analytics.completionPct}%` }"></div>
            </div>
          </button>
        </template>

        <!-- Archetype 2: PARK WATERING / PERIODIC CARE TRACKER (Total Sites, Done Today, Overdue Days, Needs Care) -->
        <template v-else-if="appType === 'care-tracker'">
          <div class="kpi-tile">
            <span class="kpi-label">{{ lang === 'ja' ? '管理スポット' : 'Managed Sites' }}</span>
            <strong class="kpi-val tabular">{{ analytics.total }}<small>{{ lang === 'ja' ? (appUi.primaryUnitJa || '箇所') : '' }}</small></strong>
            <span class="kpi-sub">{{ sortedDistrictBoard.length }}{{ lang === 'ja' ? '地区をカバー' : ' areas' }}</span>
          </div>

          <button type="button" class="kpi-tile interactive success" @click="filterByCompleted">
            <span class="kpi-label">{{ lang === 'ja' ? '本日ケア済' : 'Done Today' }}</span>
            <strong class="kpi-val tabular">{{ analytics.dateStats?.hasDateTracker ? analytics.dateStats.todayCount : analytics.completedCount }}<small> / {{ analytics.total }}</small></strong>
            <div class="kpi-progress-track">
              <div class="kpi-progress-fill" :style="{ width: `${analytics.completionPct}%` }"></div>
            </div>
          </button>

          <button
            v-if="analytics.dateStats?.hasDateTracker"
            type="button"
            class="kpi-tile interactive warn"
            :class="{ active: filterOverdueOnly, hasAlert: analytics.dateStats.overdueCount > 0 }"
            @click="filterOverdueOnly = !filterOverdueOnly"
          >
            <span class="kpi-label">{{ lang === 'ja' ? `${analytics.dateStats.overdueDays}日以上経過` : `${analytics.dateStats.overdueDays}d+ Overdue` }}</span>
            <strong class="kpi-val tabular">{{ analytics.dateStats.overdueCount }}<small>{{ lang === 'ja' ? (appUi.primaryUnitJa || '箇所') : '' }}</small></strong>
            <span class="kpi-sub">
              {{ filterOverdueOnly ? (lang === 'ja' ? '要対応のみ表示中' : 'Showing overdue') : (lang === 'ja' ? `最長 ${analytics.dateStats.maxDaysAgo}日前` : `Max ${analytics.dateStats.maxDaysAgo}d ago`) }}
            </span>
          </button>

          <button type="button" class="kpi-tile interactive urgent" :class="{ hasAlert: analytics.urgentCount > 0 }" @click="filterByUrgent">
            <span class="kpi-label">{{ lang === 'ja' ? (appUi.urgentStatus || '要注意') : 'Needs Attention' }}</span>
            <strong class="kpi-val tabular">{{ analytics.urgentCount }}<small>{{ lang === 'ja' ? (appUi.primaryUnitJa || '件') : '' }}</small></strong>
            <span class="kpi-sub">{{ lang === 'ja' ? 'タップで絞り込み' : 'Tap to filter' }}</span>
          </button>
        </template>

        <!-- Archetype 3: FACILITY & FLEET BOOKING BOARD -->
        <template v-else-if="appType === 'booking-board'">
          <div class="kpi-tile">
            <span class="kpi-label">{{ lang === 'ja' ? '全施設・公用車' : 'Total Resources' }}</span>
            <strong class="kpi-val tabular">{{ analytics.total }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ sortedDistrictBoard.length }}{{ lang === 'ja' ? 'エリア' : ' areas' }}</span>
          </div>
          <button type="button" class="kpi-tile interactive success" @click="filterByCompleted">
            <span class="kpi-label">{{ lang === 'ja' ? 'いま予約可' : 'Available Now' }}</span>
            <strong class="kpi-val tabular">{{ analytics.completedCount }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <div class="kpi-progress-track">
              <div class="kpi-progress-fill" :style="{ width: `${analytics.completionPct}%` }"></div>
            </div>
          </button>
          <div class="kpi-tile warn">
            <span class="kpi-label">{{ lang === 'ja' ? '現在利用中' : 'In Use' }}</span>
            <strong class="kpi-val tabular">{{ analytics.inProgressCount }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ lang === 'ja' ? 'リアルタイム状況' : 'Live status' }}</span>
          </div>
          <div class="kpi-tile">
            <span class="kpi-label">{{ lang === 'ja' ? '空き率' : 'Availability' }}</span>
            <strong class="kpi-val tabular">{{ analytics.completionPct }}<small>%</small></strong>
            <span class="kpi-sub">{{ lang === 'ja' ? 'すぐ予約できます' : 'Ready to book' }}</span>
          </div>
        </template>

        <!-- Archetype 4: FIELD DISPATCH (Roads / Snow / Wildlife) -->
        <template v-else>
          <div class="kpi-tile">
            <span class="kpi-label">{{ lang === 'ja' ? '登録案件' : 'Total Reports' }}</span>
            <strong class="kpi-val tabular">{{ analytics.total }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ sortedDistrictBoard.length }}{{ lang === 'ja' ? '地区' : ' districts' }}</span>
          </div>
          <div class="kpi-tile warn">
            <span class="kpi-label">{{ lang === 'ja' ? '現場対応中' : 'In Progress' }}</span>
            <strong class="kpi-val tabular">{{ analytics.inProgressCount }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ lang === 'ja' ? '巡回・作業中' : 'Active crews' }}</span>
          </div>
          <div class="kpi-tile">
            <span class="kpi-label">{{ lang === 'ja' ? '未着手・受付済' : 'Pending' }}</span>
            <strong class="kpi-val tabular">{{ Math.max(0, analytics.total - analytics.completedCount - analytics.inProgressCount) }}<small>{{ lang === 'ja' ? '件' : '' }}</small></strong>
            <span class="kpi-sub">{{ lang === 'ja' ? '順番に対応中' : 'Queued' }}</span>
          </div>
          <button type="button" class="kpi-tile interactive success" @click="filterByCompleted">
            <span class="kpi-label">{{ lang === 'ja' ? '対応完了' : 'Resolved' }}</span>
            <strong class="kpi-val tabular">{{ analytics.completedCount }}<small> / {{ analytics.total }}</small></strong>
            <div class="kpi-progress-track">
              <div class="kpi-progress-fill" :style="{ width: `${analytics.completionPct}%` }"></div>
            </div>
          </button>
        </template>
      </section>

      <!-- ========================================================= -->
      <!-- INTERACTIVE QUARTIER / DISTRICT BREAKDOWN BOARD -->
      <!-- ========================================================= -->
      <section v-if="appUi.showDistrictBoard !== false && sortedDistrictBoard.length > 1 && !loading" class="quartier-board no-print">
        <div class="quartier-head">
          <h2 class="quartier-title">
            {{ lang === 'ja'
              ? (appType === 'evacuation-command'
                ? '地区別（カルティエ別）避難・年齢状況'
                : appType === 'wildlife-radar'
                ? '地区別 ヒグマ出没・通学路警戒状況'
                : appType === 'care-tracker'
                ? '地区別 ケア・水やり進捗'
                : '地区別ステータス一覧')
              : (appType === 'evacuation-command'
                ? 'Neighborhoods — Rescue & Senior Breakdown'
                : appType === 'wildlife-radar'
                ? 'Neighborhood Bear & School-Route Alerts'
                : 'Neighborhood Breakdown') }}
          </h2>
          <button v-if="selectedDistrict || filterAgeOver || filterOverdueOnly || selectedStatusFilter" type="button" class="clear-filters-btn" @click="selectedDistrict = ''; selectedStatusFilter = ''; filterAgeOver = false; filterOverdueOnly = false">
            {{ lang === 'ja' ? '絞り込みを解除' : 'Clear filters' }}
          </button>
        </div>

        <div class="quartier-grid">
          <button
            v-for="d in sortedDistrictBoard"
            :key="d.district"
            type="button"
            class="quartier-card"
            :class="{ active: selectedDistrict === d.district, urgent: d.urgent > 0 }"
            @click="selectedDistrict = selectedDistrict === d.district ? '' : d.district"
          >
            <div class="q-card-top">
              <span class="q-name">{{ d.district.replace(/（.*）/, '') }}</span>
              <strong class="q-total tabular">{{ d.total }}{{ lang === 'ja' ? (appUi.primaryUnitJa || '件') : '' }}</strong>
            </div>
            <div class="q-bar-track">
              <div class="q-bar-done" :style="{ width: `${d.total ? (d.completed / d.total) * 100 : 0}%` }"></div>
              <div class="q-bar-prog" :style="{ width: `${d.total ? (d.inProgress / d.total) * 100 : 0}%` }"></div>
              <div class="q-bar-urg" :style="{ width: `${d.total ? (d.urgent / d.total) * 100 : 0}%` }"></div>
            </div>
            <div class="q-card-meta tabular">
              <template v-if="appType === 'evacuation-command'">
                <span v-if="analytics.ageStats?.hasAgeData">{{ selectedAgeMin }}歳+ <strong>{{ districtAgeCount(d) }}</strong></span>
                <span v-if="d.urgent > 0" class="q-urg-txt">緊急 {{ d.urgent }}</span>
                <span v-else class="q-done-txt">完了 {{ d.completed }}/{{ d.total }}</span>
              </template>
              <template v-else-if="appType === 'wildlife-radar'">
                <span v-if="d.urgent > 0" class="q-urg-txt">厳重警戒 {{ d.urgent }}</span>
                <span v-else-if="d.recent48hCount > 0" class="q-warn-txt">48h目撃 {{ d.recent48hCount }}</span>
                <span v-else class="q-done-txt">確認済 {{ d.completed }}/{{ d.total }}</span>
                <span v-if="d.inProgress > 0">巡回中 {{ d.inProgress }}</span>
              </template>
              <template v-else-if="appType === 'care-tracker'">
                <span class="q-done-txt">完了 {{ d.completed }}/{{ d.total }}</span>
                <span v-if="d.overdueCount > 0" class="q-warn-txt">要対応 {{ d.overdueCount }}</span>
              </template>
              <template v-else-if="appType === 'booking-board'">
                <span class="q-done-txt">空き {{ d.completed }}/{{ d.total }}</span>
                <span v-if="d.inProgress > 0">利用中 {{ d.inProgress }}</span>
              </template>
              <template v-else>
                <span class="q-done-txt">完了 {{ d.completed }}</span>
                <span v-if="d.inProgress > 0">対応中 {{ d.inProgress }}</span>
              </template>
            </div>
          </button>
        </div>
      </section>

      <!-- Search + Add + Excel CSV -->
      <div v-if="!pausedState" class="toolbar no-print">
        <input
          v-model="search"
          type="search"
          class="field-input search-input"
          :placeholder="lang === 'ja' ? 'キーワードで絞り込み…' : 'Filter records…'"
        />
        <button v-if="isStaffUnlocked" type="button" class="btn btn-secondary btn-sm csv-btn" @click="downloadCsv">
          {{ lang === 'ja' ? 'CSV' : 'CSV' }}
        </button>
        <button v-if="isStaffUnlocked" type="button" class="btn btn-primary btn-sm" @click="openAddRecord">
          + {{ lang === 'ja' ? '追加' : 'Add' }}
        </button>
      </div>

      <!-- Horizontal District Chips -->
      <div v-if="!pausedState && districts.length" class="chip-scroll">
        <button
          type="button"
          class="filter-chip"
          :class="{ active: selectedDistrict === '' }"
          @click="selectedDistrict = ''"
        >
          {{ lang === 'ja' ? 'すべて' : 'All' }}
        </button>
        <button
          v-for="d in districts"
          :key="d"
          type="button"
          class="filter-chip"
          :class="{ active: selectedDistrict === d }"
          @click="selectedDistrict = selectedDistrict === d ? '' : d"
        >
          {{ d }}
        </button>
      </div>

      <!-- Clickable Status Filter Strip -->
      <div v-if="!pausedState && statusField" class="summary-strip">
        <button
          v-for="opt in statusField.options || []"
          :key="opt"
          type="button"
          class="stat-pill"
          :class="[{ active: selectedStatusFilter === opt }, statusTone(opt)]"
          @click="selectedStatusFilter = selectedStatusFilter === opt ? '' : opt"
        >
          <span class="stat-label">{{ opt }}</span>
          <strong class="stat-num tabular">{{ records.filter((r) => r[statusField.slug] === opt).length }}</strong>
        </button>
      </div>

      <div v-if="loading" class="surface-card empty-state">
        {{ lang === 'ja' ? '読み込み中…' : 'Loading…' }}
      </div>
      <div v-else-if="pausedState" class="surface-card paused-state">
        <span class="quiet-pill warn">{{ lang === 'ja' ? '一時停止中（メンテナンス）' : 'Paused (Maintenance)' }}</span>
        <h2 class="paused-title">{{ lang === 'ja' ? 'このアプリは現在、役場管理者により一時停止中です' : 'This app is temporarily paused by Town Hall' }}</h2>
        <p class="paused-desc">
          {{ pausedState.pausedReason || (lang === 'ja' ? '点検・棚卸し作業のため現場からの閲覧・更新を一時停止しています。' : 'Field reads and writes are paused during maintenance.') }}
        </p>
        <p v-if="pausedState.pausedBy" class="paused-meta">
          {{ lang === 'ja' ? `停止操作：${pausedState.pausedBy}` : `Paused by: ${pausedState.pausedBy}` }}
        </p>
        <a href="/studio" class="btn btn-secondary btn-sm" style="margin-top: 10px">
          {{ lang === 'ja' ? '管理画面（MachiBox）へ戻る' : 'Back to MachiBox Studio' }}
        </a>
      </div>
      <div v-else-if="loadError" class="surface-card error-state">
        {{ loadError }}
      </div>
      <div v-else-if="filteredRecords.length === 0" class="surface-card empty-state">
        {{ lang === 'ja' ? '条件に合う記録がありません。' : 'No matching records.' }}
      </div>

      <!-- Purpose-Built Domain Item Cards (Tailored by appType!) -->
      <div v-else class="records-grid" :class="`cards-${appType}`">
        <article
          v-for="rec in filteredRecords"
          :key="rec.id"
          class="surface-card record-card"
          :class="{
            'card-urgent': statusField && statusTone(rec[statusField.slug]) === 'danger',
            'card-booking-avail': appType === 'booking-board' && statusField && statusTone(rec[statusField.slug]) === 'success',
          }"
        >
          <!-- Top Field Photo Banner (for Field Dispatch & Park Watering cards with photos) -->
          <div v-if="photoField && isSafePhotoUrl(rec[photoField.slug])" class="record-photo-wrap">
            <img
              :src="rec[photoField.slug]"
              :alt="rec[spec?.primaryDisplayField || 'location'] || 'Field photo'"
              class="record-photo"
              loading="lazy"
            />
          </div>

          <div class="record-top">
            <div class="record-head-main">
              <div class="record-name-row">
                <span class="record-name">
                  {{ rec[spec?.primaryDisplayField || 'full_name'] || `#${rec.id}` }}
                </span>
                <!-- Calculated Live Age Pill on Evacuation / Welfare cards (Staff mode only) -->
                <span v-if="isStaffUnlocked && recordAge(rec) !== null" class="age-pill tabular" :class="{ senior: recordAge(rec) >= selectedAgeMin }">
                  {{ recordAge(rec) }}{{ lang === 'ja' ? '歳' : 'y' }}
                </span>
              </div>
              <div v-if="spec?.districtField && rec[spec.districtField]" class="record-district">
                {{ rec[spec.districtField] }}
              </div>
            </div>
            <div class="record-top-right">
              <a
                v-if="recordMapUrl(rec)"
                :href="recordMapUrl(rec)"
                target="_blank"
                rel="noopener"
                class="card-map-btn no-print"
                :title="lang === 'ja' ? 'Googleマップで場所を開く' : 'Open location in Google Maps'"
              >
                {{ lang === 'ja' ? '地図' : 'Map' }} ↗
              </a>
              <span v-if="statusField" class="quiet-pill" :class="statusTone(rec[statusField.slug])">
                {{ rec[statusField.slug] || statusField.options?.[0] || '—' }}
              </span>
              <button
                v-if="isStaffUnlocked"
                type="button"
                class="card-edit-btn no-print"
                @click="openEditRecord(rec)"
              >
                {{ lang === 'ja' ? '編集' : 'Edit' }}
              </button>
            </div>
          </div>

          <!-- CARE-TRACKER & WILDLIFE-RADAR FRESHNESS / RECENCY GAUGE -->
          <div v-if="(appType === 'care-tracker' || appType === 'wildlife-radar') && recordCareFreshness(rec)" class="care-freshness-box" :class="recordCareFreshness(rec).tone">
            <div class="care-fresh-top">
              <span class="care-fresh-label">{{ appUi.dateTrackerLabelJa || dateTrackerField?.label || '最終実施' }}</span>
              <strong class="care-fresh-val tabular">
                {{ lang === 'ja' ? recordCareFreshness(rec).labelJa : recordCareFreshness(rec).labelEn }}
              </strong>
            </div>
            <div class="care-meter-track">
              <div class="care-meter-fill" :class="recordCareFreshness(rec).tone" :style="{ width: `${recordCareFreshness(rec).pct}%` }"></div>
            </div>
          </div>

          <!-- DOMAIN HIGHLIGHT CALLOUT (Medical Triage / Plant Notes / Booking Slot / Field Issue) -->
          <div
            v-if="highlightFieldObj && rec[highlightFieldObj.slug] && rec[highlightFieldObj.slug] !== '🔒 職員専用'"
            class="domain-callout"
            :class="`callout-${appType}`"
          >
            <span class="callout-kicker">{{ highlightFieldObj.label }}</span>
            <p class="callout-body">{{ rec[highlightFieldObj.slug] }}</p>
          </div>

          <dl class="field-list">
            <template v-for="f in (spec?.fields || [])" :key="f.slug">
              <div
                v-if="
                  f.slug !== spec?.primaryDisplayField &&
                  f.slug !== spec?.districtField &&
                  f.slug !== statusField?.slug &&
                  !isPhotoField(f) &&
                  f.slug !== dateTrackerField?.slug &&
                  !(highlightFieldObj && f.slug === highlightFieldObj.slug && rec[f.slug] && rec[f.slug] !== '🔒 職員専用')
                "
                class="field-row"
              >
                <dt>{{ f.label }}</dt>
                <dd>
                  <select
                    v-if="isStaffUnlocked && f.type === 'select' && f.options?.length"
                    :value="rec[f.slug]"
                    class="inline-select"
                    :disabled="updatingId === rec.id"
                    @change="updateCustomField(rec, f.slug, $event.target.value)"
                  >
                    <option v-if="!f.options.includes(rec[f.slug])" :value="rec[f.slug]">{{ rec[f.slug] || '未設定' }}</option>
                    <option v-for="opt in f.options" :key="opt" :value="opt">{{ opt }}</option>
                  </select>
                  <a
                    v-else-if="isStaffUnlocked && isPhoneField(f) && rec[f.slug]"
                    :href="`tel:${rec[f.slug]}`"
                    class="phone-link tabular"
                  >
                    {{ rec[f.slug] }}
                  </a>
                  <span v-else :class="{ 'masked-text': role === 'public' && f.publicVisibility !== 'public' }">
                    {{ formatMaskedDisplay(rec[f.slug]) }}
                  </span>
                </dd>
              </div>
            </template>
          </dl>

          <!-- PRIMARY 1-TAP DOMAIN HERO ACTION (Park Watering / Wildlife Patrol Safe Check-in / Booking Toggle) -->
          <div v-if="isStaffUnlocked && (appType === 'care-tracker' || appType === 'wildlife-radar') && statusField" class="hero-action-wrap no-print">
            <button
              type="button"
              class="btn btn-primary hero-action-btn"
              :disabled="updatingId === rec.id"
              @click="runHeroCareAction(rec)"
            >
              {{ lang === 'ja'
                ? (appUi.quickActionLabelJa || (appType === 'wildlife-radar' ? '🛡️ パトロール済・安全確認を記録' : '✓ 本日の対応完了を記録'))
                : (appUi.quickActionLabelEn || (appType === 'wildlife-radar' ? '🛡️ Mark Patrol Verified Safe' : '✓ Log Completed Today')) }}
            </button>
          </div>
          <div v-else-if="isStaffUnlocked && appType === 'booking-board' && statusField" class="hero-action-wrap no-print">
            <button
              type="button"
              class="btn hero-action-btn"
              :class="statusTone(rec[statusField.slug]) === 'success' ? 'btn-primary' : 'btn-secondary'"
              :disabled="updatingId === rec.id"
              @click="toggleBookingStatus(rec)"
            >
              {{ statusTone(rec[statusField.slug]) === 'success'
                ? (lang === 'ja' ? '利用開始にする（予約確定）' : 'Check Out / Book Now')
                : (lang === 'ja' ? '返却・予約可に戻す' : 'Return / Mark Available') }}
            </button>
          </div>

          <!-- 1-Tap Tactile Status Buttons (Staff Mode) -->
          <div v-if="isStaffUnlocked && statusField" class="status-actions no-print">
            <button
              v-for="opt in statusField.options || []"
              :key="opt"
              type="button"
              class="status-tap-btn"
              :class="{ active: rec[statusField.slug] === opt }"
              :disabled="updatingId === rec.id"
              @click="quickUpdateStatus(rec, opt)"
            >
              {{ opt }}
            </button>
          </div>
        </article>
      </div>

      <!-- Quiet Footer with Home Install, Print & Offline Check -->
      <footer class="pwa-footer no-print">
        <span>
          {{ lang === 'ja'
            ? `${townInfo.nameJa} ${spec?.departmentJa || '役場'} · v${spec?.version || 1}`
            : `${townInfo.nameEn} ${spec?.departmentEn || 'Town Hall'} · v${spec?.version || 1}` }}
        </span>
        <div class="footer-btns">
          <button type="button" class="footer-link" @click="printPage">
            {{ lang === 'ja' ? '印刷' : 'Print' }}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" class="footer-link" @click="triggerInstall">
            {{ lang === 'ja' ? 'ホーム画面に追加' : 'Install to Home' }}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" class="footer-link" @click="toggleOfflineSim">
            {{ simulateOffline
              ? (lang === 'ja' ? 'オンラインに戻す' : 'Return Online')
              : (lang === 'ja' ? 'オフライン動作確認' : 'Test Offline') }}
          </button>
        </div>
      </footer>
    </main>
    </template>

    <!-- Home Screen Install Guide Modal -->
    <div v-if="showInstallModal" class="modal-backdrop" @click.self="showInstallModal = false">
      <div class="modal-card">
        <div class="install-head">
          <img :src="appLogoUrl" :alt="spec?.titleJa || slug" class="install-icon" />
          <div>
            <h2 class="modal-title">{{ lang === 'ja' ? 'ホーム画面に追加' : 'Install on Home Screen' }}</h2>
            <p class="install-sub">{{ lang === 'ja' ? spec?.titleJa : spec?.titleEn }}</p>
          </div>
        </div>
        <ol class="install-steps">
          <li>{{ lang === 'ja' ? 'iPhone (Safari)：下の「共有」ボタン →「ホーム画面に追加」をタップ。' : 'iPhone (Safari): Tap Share → Add to Home Screen.' }}</li>
          <li>{{ lang === 'ja' ? 'Android / PC (Chrome)：アドレスバー右端の「インストール」またはメニュー →「ホーム画面に追加」。' : 'Android / Desktop (Chrome): Click Install in the address bar or menu.' }}</li>
        </ol>
        <div class="modal-footer">
          <button type="button" class="btn btn-primary btn-sm" @click="showInstallModal = false">
            {{ lang === 'ja' ? 'わかりました' : 'Got it' }}
          </button>
        </div>
      </div>
    </div>

    <Transition name="fade">
      <div v-if="toast" class="toast-pill">{{ toast }}</div>
    </Transition>

    <!-- Staff PIN Modal -->
    <div v-if="showPinModal" class="modal-backdrop" @click.self="showPinModal = false">
      <div class="modal-card">
        <h2 class="modal-title">{{ lang === 'ja' ? '職員モードを開く' : 'Open Staff Mode' }}</h2>
        <p class="modal-sub">
          {{ lang === 'ja'
            ? '連絡先や詳細情報の閲覧・更新には、担当課で共有している職員PINを入力してください。'
            : 'Enter your division’s Staff PIN to view contact details and save updates.' }}
        </p>
        <input
          v-model="clerkPin"
          type="password"
          inputmode="numeric"
          maxlength="8"
          class="field-input pin-input tabular"
          placeholder="••••"
          @keyup.enter="submitPin"
        />
        <p v-if="pinError" class="err-msg">{{ pinError }}</p>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary btn-sm" @click="showPinModal = false; role = 'public'">
            {{ lang === 'ja' ? '戻る' : 'Cancel' }}
          </button>
          <button type="button" class="btn btn-primary btn-sm" @click="submitPin">
            {{ lang === 'ja' ? '開く' : 'Unlock' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Edit Record Modal (Inline Staff Edit) -->
    <div v-if="showEditModal" class="modal-backdrop no-print" @click.self="showEditModal = false">
      <div class="modal-card">
        <h2 class="modal-title">{{ lang === 'ja' ? `記録 #${editingRecordId} を編集` : `Edit Entry #${editingRecordId}` }}</h2>
        <div class="form-stack">
          <label v-for="f in spec?.fields || []" :key="f.slug" class="form-field">
            <span>{{ f.label }}</span>
            <select v-if="f.type === 'select' && f.options?.length" v-model="editForm[f.slug]" class="field-select">
              <option v-if="!f.options.includes(editForm[f.slug]) && editForm[f.slug]" :value="editForm[f.slug]">{{ editForm[f.slug] }}</option>
              <option v-for="opt in f.options" :key="opt" :value="opt">{{ opt }}</option>
            </select>
            <div v-else-if="isPhotoField(f)" class="photo-input-box">
              <img v-if="isSafePhotoUrl(editForm[f.slug])" :src="editForm[f.slug]" alt="Preview" class="photo-upload-preview" />
              <label class="btn btn-secondary btn-sm photo-upload-label">
                <input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" class="hidden-file" @change="(e) => handleFieldPhotoUpload(e, editForm, f.slug)" />
                {{ uploadingPhoto ? '…' : (lang === 'ja' ? 'カメラ / 写真を選ぶ' : 'Take / Choose Photo') }}
              </label>
            </div>
            <input v-else v-model="editForm[f.slug]" :type="f.type === 'date' ? 'date' : 'text'" class="field-input" />
          </label>
        </div>
        <p v-if="editError" class="err-msg">{{ editError }}</p>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary btn-sm" @click="showEditModal = false">
            {{ lang === 'ja' ? '閉じる' : 'Cancel' }}
          </button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="updatingId === editingRecordId" @click="saveEditedRecord">
            {{ lang === 'ja' ? '変更を保存' : 'Save Changes' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Add Record Modal -->
    <div v-if="showAddModal" class="modal-backdrop no-print" @click.self="showAddModal = false">
      <div class="modal-card">
        <h2 class="modal-title">{{ lang === 'ja' ? '新しく登録する' : 'Add New Entry' }}</h2>
        <div class="form-stack">
          <label v-for="f in spec?.fields || []" :key="f.slug" class="form-field">
            <span>{{ f.label }}</span>
            <select v-if="f.type === 'select' && f.options?.length" v-model="newRecord[f.slug]" class="field-select">
              <option v-for="opt in f.options" :key="opt" :value="opt">{{ opt }}</option>
            </select>
            <div v-else-if="isPhotoField(f)" class="photo-input-box">
              <img v-if="isSafePhotoUrl(newRecord[f.slug])" :src="newRecord[f.slug]" alt="Preview" class="photo-upload-preview" />
              <label class="btn btn-secondary btn-sm photo-upload-label">
                <input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" class="hidden-file" @change="(e) => handleFieldPhotoUpload(e, newRecord, f.slug)" />
                {{ uploadingPhoto ? '…' : (lang === 'ja' ? 'カメラ / 写真を選ぶ' : 'Take / Choose Photo') }}
              </label>
            </div>
            <input v-else v-model="newRecord[f.slug]" :type="f.type === 'date' ? 'date' : 'text'" class="field-input" />
          </label>
        </div>
        <p v-if="saveError" class="err-msg">{{ saveError }}</p>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary btn-sm" @click="showAddModal = false">
            {{ lang === 'ja' ? '閉じる' : 'Close' }}
          </button>
          <button type="button" class="btn btn-primary btn-sm" @click="createNewRecord">
            {{ lang === 'ja' ? '登録する' : 'Save' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pwa-shell {
  min-height: 100vh;
  background: var(--canvas);
  color: var(--text);
}

.pwa-shell.bespoke-active {
  min-height: 100dvh;
  overflow: hidden;
}

.bespoke-app-frame {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
  background: #ffffff;
  z-index: 10;
}

.bespoke-return-btn {
  border-color: var(--brand-border) !important;
  background: var(--brand-tint) !important;
  color: var(--brand) !important;
  font-weight: 700 !important;
}

.pwa-shell.theme-field-contrast {
  --canvas: #eef2f5;
  --brand: #13364f;
  --brand-pressed: #0c2638;
  --brand-tint: #e4edf5;
  --brand-border: #b8cde0;
}

.pwa-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: color-mix(in srgb, var(--canvas) 90%, transparent);
  backdrop-filter: saturate(1.2) blur(12px);
  border-bottom: 1px solid var(--border);
  padding: 10px 16px;
}

.pwa-header-inner {
  max-width: 780px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.crest-link {
  flex-shrink: 0;
}

.pwa-app-logo {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  object-fit: cover;
  border: 1px solid var(--border);
  box-shadow: 0 1px 3px rgb(20 35 28 / 10%);
}

.logout-pill {
  color: var(--hanko);
  border-color: var(--hanko-border);
  background: var(--hanko-tint);
}

.footer-btns {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.install-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.install-icon {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  border: 1px solid var(--border);
  object-fit: cover;
  flex-shrink: 0;
}

.install-sub {
  margin-top: 2px;
  font-size: 13px;
  color: var(--text-2);
}

.install-steps {
  margin: 14px 0 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13.5px;
  color: var(--text-2);
}

.header-titles {
  min-width: 0;
}

.pwa-kicker {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--text-muted);
}

.back-link {
  color: var(--brand);
  text-decoration: none;
  font-weight: 600;
}

.back-link:hover {
  text-decoration: underline;
}

.sep {
  opacity: 0.5;
}

.pwa-title {
  margin: 1px 0 0;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text);
}

.pwa-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.role-toggle {
  display: inline-flex;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  padding: 2px;
  border-radius: var(--r-pill);
}

.role-pill {
  border: none;
  background: transparent;
  color: var(--text-2);
  padding: 5px 12px;
  border-radius: var(--r-pill);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.role-pill.active {
  background: var(--surface);
  color: var(--brand);
  box-shadow: 0 1px 2px rgb(24 40 32 / 10%);
}

.lang-btn {
  background: transparent;
  color: var(--text-2);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 5px 9px;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.lang-btn:hover {
  background: var(--surface-muted);
  color: var(--text);
}

.pwa-main {
  max-width: 780px;
  margin: 0 auto;
  padding: 16px 16px 40px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.offline-banner {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  align-items: center;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--warning-tint);
  border: 1px solid var(--warning-border);
  color: var(--warning);
  font-size: 13px;
}

.whisper-bar {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--border);
}

.whisper-avatar {
  width: 38px;
  height: 38px;
  object-fit: contain;
  flex-shrink: 0;
}

.whisper-text {
  flex: 1;
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--text-2);
}

.toolbar {
  display: flex;
  gap: 7px;
  align-items: center;
}

.search-input {
  flex: 1;
  min-width: 0;
  padding: 9px 12px;
  font-size: 14px;
}

.csv-btn {
  flex-shrink: 0;
  padding-left: 11px;
  padding-right: 11px;
}

.chip-scroll {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
  padding-right: 18px;
  -webkit-mask-image: linear-gradient(to right, #000 88%, transparent 100%);
  mask-image: linear-gradient(to right, #000 88%, transparent 100%);
}

.filter-chip {
  flex-shrink: 0;
  padding: 5px 12px;
  border-radius: var(--r-pill);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
}

.filter-chip.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.summary-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-2);
  font-size: 13px;
}

.stat-pill.danger {
  border-color: var(--hanko-border);
  background: var(--hanko-tint);
  color: var(--hanko);
}

.stat-pill.danger .stat-num {
  color: var(--hanko);
}

.stat-pill.active {
  border-color: var(--brand);
  background: var(--brand-tint);
  color: var(--brand);
}

.stat-num {
  font-size: 14px;
  color: var(--text);
}

.empty-state,
.error-state {
  padding: 24px;
  text-align: center;
  color: var(--text-2);
  font-size: 14.5px;
}

.error-state {
  color: var(--hanko);
}

.records-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.record-card {
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.record-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.record-head-main {
  min-width: 0;
}

.record-top-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.card-edit-btn {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-2);
  border-radius: 8px;
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 600;
}

.card-edit-btn:hover {
  border-color: var(--brand);
  color: var(--brand);
  background: var(--brand-tint);
}

.record-name {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text);
}

.record-district {
  margin-top: 2px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.field-list {
  margin: 0;
  border-top: 1px solid var(--border);
  padding-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
  font-size: 13.5px;
}

.field-row dt {
  color: var(--text-muted);
  font-size: 12.5px;
}

.field-row dd {
  margin: 0;
  color: var(--text);
  font-weight: 500;
  overflow-wrap: anywhere;
  text-align: right;
}

.masked-text {
  color: var(--text-muted);
  font-weight: 400;
}

.phone-link {
  color: var(--brand);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.inline-select {
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 4px 8px;
  background: var(--surface);
  font-size: 13px;
  max-width: 100%;
}

.status-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.status-tap-btn {
  min-height: 40px;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
}

.status-tap-btn.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.pwa-footer {
  margin-top: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: var(--text-muted);
}

.footer-link {
  background: transparent;
  border: none;
  padding: 2px 4px;
  font-size: 12.5px;
  color: var(--text-2);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.toast-pill {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 60;
  padding: 9px 18px;
  border-radius: var(--r-pill);
  background: var(--text);
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 600;
  box-shadow: 0 10px 24px rgb(0 0 0 / 22%);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgb(20 32 26 / 45%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
}

.modal-card {
  width: 100%;
  max-width: 420px;
  max-height: 85vh;
  overflow-y: auto;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--r-sheet);
  padding: 22px;
  box-shadow: var(--sheet-shadow);
}

.modal-title {
  font-size: 18px;
  font-weight: 700;
}

.modal-sub {
  margin-top: 6px;
  font-size: 13.5px;
  color: var(--text-2);
}

.pin-input {
  margin-top: 14px;
  text-align: center;
  font-size: 22px;
  letter-spacing: 0.3em;
}

.form-stack {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.err-msg {
  margin-top: 8px;
  font-size: 13px;
  color: var(--hanko);
  font-weight: 600;
}

.modal-footer {
  margin-top: 18px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.card-map-btn {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 8px;
  border: 1px solid var(--brand-border);
  background: var(--brand-tint);
  color: var(--brand);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.card-map-btn:hover {
  background: var(--brand);
  color: #ffffff;
}
.record-photo-wrap {
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--surface-muted);
}
.record-photo {
  width: 100%;
  height: 156px;
  object-fit: cover;
  display: block;
}
.photo-input-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
}
.photo-upload-preview {
  width: 100%;
  max-height: 140px;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid var(--border);
}
.photo-upload-label {
  cursor: pointer;
}
.hidden-file {
  display: none;
}

/* === Purpose-Built Domain KPI Strip, Quartier Board & Tailored Cards === */
.wildlife-alert-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 11px 14px;
  border-radius: 12px;
  background: var(--hanko-tint);
  border: 1.5px solid var(--hanko-border);
  color: var(--hanko);
  font-size: 13px;
}
.domain-callout.callout-wildlife-radar {
  background: var(--hanko-tint);
  border-color: var(--hanko-border);
}
.domain-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.kpi-tile {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 13px;
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  text-align: left;
  transition: border-color 0.15s ease, transform 0.15s ease;
}
.kpi-tile.interactive {
  cursor: pointer;
}
.kpi-tile.interactive:hover {
  border-color: var(--brand);
  transform: translateY(-1px);
}
.kpi-tile.active {
  border-color: var(--brand);
  background: var(--brand-tint);
}
.kpi-tile.urgent.hasAlert {
  border-color: var(--hanko-border);
  background: var(--hanko-tint);
}
.kpi-tile.urgent.hasAlert .kpi-val {
  color: var(--hanko);
}
.kpi-tile.warn.hasAlert {
  border-color: var(--warning-border);
  background: var(--warning-tint);
}
.kpi-tile.warn.hasAlert .kpi-val {
  color: var(--warning);
}
.kpi-head-flex {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.kpi-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}
.kpi-val {
  font-size: 22px;
  font-weight: 800;
  line-height: 1.15;
  color: var(--text);
}
.kpi-val small {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
  margin-left: 2px;
}
.kpi-sub {
  font-size: 11px;
  color: var(--text-2);
}
.kpi-progress-track {
  margin-top: 4px;
  height: 6px;
  border-radius: 99px;
  background: var(--surface-muted);
  overflow: hidden;
}
.kpi-progress-fill {
  height: 100%;
  border-radius: 99px;
  background: var(--success);
  transition: width 0.3s ease;
}
.age-chip-bar {
  display: inline-flex;
  gap: 2px;
}
.age-mini-btn {
  border: 1px solid var(--border);
  background: var(--canvas);
  color: var(--text-2);
  border-radius: 6px;
  padding: 1px 5px;
  font-size: 10px;
  font-weight: 700;
}
.age-mini-btn.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.quartier-board {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.quartier-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.quartier-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}
.clear-filters-btn {
  border: none;
  background: transparent;
  color: var(--brand);
  font-size: 12px;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}
.quartier-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.quartier-card {
  border: 1px solid var(--border);
  background: var(--canvas);
  border-radius: 11px;
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.quartier-card:hover {
  border-color: var(--brand-border);
}
.quartier-card.active {
  border-color: var(--brand);
  background: var(--brand-tint);
  box-shadow: 0 0 0 1.5px var(--brand);
}
.quartier-card.urgent {
  border-color: var(--hanko-border);
}
.q-card-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.q-name {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.q-total {
  font-size: 12.5px;
  color: var(--text-2);
  flex-shrink: 0;
}
.q-bar-track {
  height: 5px;
  border-radius: 99px;
  background: var(--surface-muted);
  display: flex;
  overflow: hidden;
}
.q-bar-done { background: var(--success); }
.q-bar-prog { background: #d97706; }
.q-bar-urg { background: var(--hanko); }
.q-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  color: var(--text-2);
}
.q-urg-txt { color: var(--hanko); font-weight: 700; }
.q-warn-txt { color: var(--warning); font-weight: 700; }
.q-done-txt { color: var(--success); font-weight: 600; }

.record-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.age-pill {
  padding: 1px 7px;
  border-radius: 99px;
  font-size: 11.5px;
  font-weight: 700;
  background: var(--surface-muted);
  color: var(--text-2);
}
.age-pill.senior {
  background: var(--warning-tint);
  color: var(--warning);
  border: 1px solid var(--warning-border);
}
.record-card.card-urgent {
  border-color: var(--hanko-border);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--hanko) 20%, transparent);
}
.record-card.card-booking-avail {
  border-top: 3px solid var(--success);
}
.care-freshness-box {
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.care-freshness-box.success {
  background: var(--success-tint);
  border-color: var(--success-border);
}
.care-freshness-box.warn {
  background: var(--warning-tint);
  border-color: var(--warning-border);
}
.care-freshness-box.danger {
  background: var(--hanko-tint);
  border-color: var(--hanko-border);
}
.care-fresh-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}
.care-fresh-label { color: var(--text-2); font-weight: 600; }
.care-fresh-val { color: var(--text); font-size: 12px; }
.care-freshness-box.danger .care-fresh-val { color: var(--hanko); }
.care-freshness-box.success .care-fresh-val { color: var(--success); }
.care-meter-track {
  height: 6px;
  border-radius: 99px;
  background: rgb(0 0 0 / 8%);
  overflow: hidden;
}
.care-meter-fill {
  height: 100%;
  border-radius: 99px;
  transition: width 0.3s ease;
}
.care-meter-fill.success { background: var(--success); }
.care-meter-fill.ok { background: #1f6448; }
.care-meter-fill.warn { background: #d97706; }
.care-meter-fill.danger { background: var(--hanko); }

.domain-callout {
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--canvas);
  border: 1px solid var(--border);
}
.domain-callout.callout-evacuation-command {
  background: var(--warning-tint);
  border-color: var(--warning-border);
}
.domain-callout.callout-booking-board {
  background: var(--brand-tint);
  border-color: var(--brand-border);
}
.callout-kicker {
  display: block;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}
.callout-body {
  margin: 2px 0 0;
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--text);
}
.hero-action-wrap {
  padding-top: 4px;
}
.hero-action-btn {
  width: 100%;
  justify-content: center;
  font-size: 13.5px;
  padding: 9px 12px;
}

.paused-state {
  padding: 28px 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
}
.paused-title {
  margin: 4px 0 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--text);
}
.paused-desc {
  margin: 0;
  font-size: 13.5px;
  color: var(--text-2);
  max-width: 440px;
}
.paused-meta {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

@media (max-width: 640px) {
  .domain-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .quartier-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .records-grid {
    grid-template-columns: 1fr;
  }
}
</style>
