<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import MachibakoSays from '../components/MachibakoSays.vue';

const props = defineProps({
  slug: { type: String, required: true },
});

const lang = ref('ja');
const role = ref('public'); // 'public' | 'clerk'
const clerkPin = ref('');
const pinError = ref('');
const pinVerified = ref(false);
const showPinModal = ref(false);

const spec = ref(null);
const records = ref([]);
const loading = ref(true);
const loadError = ref('');
const isOffline = ref(!navigator.onLine);
const simulateOffline = ref(false);
const effectivelyOffline = computed(() => isOffline.value || simulateOffline.value);
const usedOfflineCache = ref(false);
const offlineQueue = ref([]);
const QUEUE_KEY = computed(() => `machibox_queue_${props.slug}`);

const search = ref('');
const selectedDistrict = ref('');
const showAddModal = ref(false);
const newRecord = ref({});
const saveMsg = ref('');
const saveError = ref('');
const updatingId = ref(null);

const CACHE_KEY = computed(() => `machibox_cache_${props.slug}_${role.value}`);

const themeClass = computed(() => `theme-${spec.value?.theme || 'civic-paper'}`);

const districts = computed(() => {
  const df = spec.value?.districtField;
  if (!df) return [];
  const set = new Set(records.value.map((r) => r[df]).filter(Boolean));
  return [...set];
});

const filteredRecords = computed(() => {
  return records.value.filter((r) => {
    if (selectedDistrict.value && spec.value?.districtField && r[spec.value.districtField] !== selectedDistrict.value) {
      return false;
    }
    if (search.value.trim()) {
      const q = search.value.trim().toLowerCase();
      return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
    }
    return true;
  });
});

const statusField = computed(() => spec.value?.fields?.find((f) => f.slug === 'evacuation_status' || f.slug === 'status'));

const mascotLine = computed(() => {
  if (effectivelyOffline.value) {
    return lang.value === 'ja'
      ? {
          headline: 'ネットなしでも動きますばこ！',
          say: offlineQueue.value.length
            ? `ローカルキャッシュで稼働中ですばこ。未送信の更新 ${offlineQueue.value.length}件は通信が戻りしだい自動で同期しますばこ！`
            : '地震などで通信が切れても、現場のスマホだけで名簿の確認と安否更新ができますばこ。',
        }
      : {
          headline: 'Zero internet? Still running!',
          say: offlineQueue.value.length
            ? `Running from local PWA cache. ${offlineQueue.value.length} queued field update(s) will auto-sync when network returns.`
            : 'Even after a quake knocks out the web, cached records & field updates keep working locally.',
        };
  }
  if (role.value === 'clerk' && pinVerified.value) {
    return lang.value === 'ja'
      ? {
          headline: 'おつかれさまです！職員モードですばこ！',
          say: 'この名簿はPINを知っている職員さんだけが見られますばこ。1タップで安否状況を更新できますよ。',
        }
      : {
          headline: 'Clerk mode verified!',
          say: 'Only staff with the Clerk PIN can view full resident details. Tap any status to save locally.',
        };
  }
  return lang.value === 'ja'
    ? {
        headline: '個人情報はしっかり隠していますばこ！',
        say: '公開画面ではお名前・お電話・医療情報を自動で隠していますばこ。担当職員さんは右上からPINで開いてください。',
      }
    : {
        headline: 'Citizen PII auto-masked!',
        say: 'Public view masks names, phones & sensitive care details. Authorized staff can unlock with Clerk PIN.',
      };
});

async function hashPinLocal(pin) {
  const text = `machibox_offline_v1:${props.slug}:${String(pin || '')}`;
  if (window.crypto?.subtle) {
    const buf = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash for non-HTTPS LAN testing
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

async function fetchRecords() {
  loading.value = true;
  loadError.value = '';
  usedOfflineCache.value = false;

  // When offline (real or simulated), strictly verify Clerk PIN against stored hash before unlocking cache!
  if (effectivelyOffline.value) {
    const cachedRaw = localStorage.getItem(CACHE_KEY.value);
    if (!cachedRaw) {
      loadError.value = lang.value === 'ja' ? 'オフライン用キャッシュがまだありません。' : 'No offline cache available yet.';
      loading.value = false;
      return;
    }
    const cached = JSON.parse(cachedRaw);
    if (role.value === 'clerk') {
      const candidateHash = await hashPinLocal(clerkPin.value);
      if (!cached.pinHash || candidateHash !== cached.pinHash) {
        pinVerified.value = false;
        pinError.value = lang.value === 'ja' ? 'PINが一致しません（オフライン認証拒否）' : 'Invalid Clerk PIN (offline verification rejected)';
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
    usedOfflineCache.value = true;
    loading.value = false;
    return;
  }

  const endpoint =
    role.value === 'clerk'
      ? `/api/apps/${props.slug}/clerk/records`
      : `/api/apps/${props.slug}/public/records`;

  try {
    const headers = {};
    if (role.value === 'clerk') headers['X-Clerk-Pin'] = clerkPin.value;
    const res = await fetch(endpoint, { headers });
    const data = await res.json();

    if (res.status === 401 || res.status === 429) {
      pinVerified.value = false;
      pinError.value =
        res.status === 429
          ? (lang.value === 'ja' ? 'PIN入力ミスの回数上限に達しました。少し待ってから再度お試しください。' : data.error)
          : (lang.value === 'ja' ? '職員PINが正しくありません。' : 'Invalid Clerk PIN.');
      showPinModal.value = true;
      loading.value = false;
      return;
    }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    spec.value = data.spec;
    records.value = data.records || [];
    if (role.value === 'clerk') {
      pinVerified.value = true;
      showPinModal.value = false;
      pinError.value = '';
    }
    await persistCache();
  } catch (err) {
    // Real network outage fallback — STILL enforces offline PIN hash check for clerk role!
    const cachedRaw = localStorage.getItem(CACHE_KEY.value);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (role.value === 'clerk') {
        const candidateHash = await hashPinLocal(clerkPin.value);
        if (!cached.pinHash || candidateHash !== cached.pinHash) {
          pinVerified.value = false;
          pinError.value = lang.value === 'ja' ? 'PINが一致しません（オフライン認証拒否）' : 'Invalid Clerk PIN (offline check failed)';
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

function switchToPublic() {
  role.value = 'public';
  pinVerified.value = false;
  clerkPin.value = '';
  fetchRecords();
}

function openClerkLogin() {
  if (pinVerified.value) {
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
}

async function persistCache() {
  try {
    const pinHash = role.value === 'clerk' && pinVerified.value ? await hashPinLocal(clerkPin.value) : null;
    localStorage.setItem(
      CACHE_KEY.value,
      JSON.stringify({ spec: spec.value, records: records.value, pinHash, cachedAt: new Date().toISOString() })
    );
  } catch {}
}

function saveQueue() {
  try {
    localStorage.setItem(QUEUE_KEY.value, JSON.stringify(offlineQueue.value));
  } catch {}
}

async function flushOfflineQueue() {
  if (effectivelyOffline.value || offlineQueue.value.length === 0 || !pinVerified.value) return;
  const remaining = [];
  for (const item of offlineQueue.value) {
    try {
      const res = await fetch(`/api/apps/${props.slug}/records/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-Clerk-Pin': clerkPin.value },
        body: JSON.stringify(item.patch),
      });
      if (!res.ok) remaining.push(item);
    } catch {
      remaining.push(item);
    }
  }
  offlineQueue.value = remaining;
  saveQueue();
  if (remaining.length === 0) await fetchRecords();
}

async function toggleOfflineSim() {
  simulateOffline.value = !simulateOffline.value;
  if (!simulateOffline.value) {
    await flushOfflineQueue();
  }
}

async function quickUpdateStatus(record, newStatus) {
  if (role.value !== 'clerk' || !pinVerified.value || !statusField.value) return;
  const patch = { [statusField.value.slug]: newStatus };
  if (effectivelyOffline.value) {
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = { ...records.value[idx], ...patch };
    offlineQueue.value.push({ id: record.id, patch, queuedAt: new Date().toISOString() });
    saveQueue();
    await persistCache();
    return;
  }
  updatingId.value = record.id;
  try {
    const res = await fetch(`/api/apps/${props.slug}/records/${record.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Clerk-Pin': clerkPin.value,
      },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Update failed');
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = data.record;
    await persistCache();
  } catch (err) {
    // Graceful network-drop fallback into offline queue!
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = { ...records.value[idx], ...patch };
    offlineQueue.value.push({ id: record.id, patch, queuedAt: new Date().toISOString() });
    saveQueue();
    await persistCache();
  } finally {
    updatingId.value = null;
  }
}

async function updateCustomField(record, fieldSlug, value) {
  if (role.value !== 'clerk' || !pinVerified.value) return;
  const patch = { [fieldSlug]: value };
  if (effectivelyOffline.value) {
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = { ...records.value[idx], ...patch };
    offlineQueue.value.push({ id: record.id, patch, queuedAt: new Date().toISOString() });
    saveQueue();
    await persistCache();
    return;
  }
  updatingId.value = record.id;
  try {
    const res = await fetch(`/api/apps/${props.slug}/records/${record.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Clerk-Pin': clerkPin.value,
      },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Update failed');
    const idx = records.value.findIndex((r) => r.id === record.id);
    if (idx !== -1) records.value[idx] = data.record;
    await persistCache();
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

function openAddRecord() {
  saveError.value = '';
  saveMsg.value = '';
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
      headers: {
        'Content-Type': 'application/json',
        'X-Clerk-Pin': clerkPin.value,
      },
      body: JSON.stringify(newRecord.value),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save');
    records.value.unshift(data.record);
    showAddModal.value = false;
  } catch (err) {
    saveError.value = err.message;
  }
}

function onOnline() {
  isOffline.value = false;
  flushOfflineQueue().then(() => fetchRecords());
}
function onOffline() {
  isOffline.value = true;
}

onMounted(() => {
  // Bind dedicated PWA manifest for this generated municipal app!
  const link = document.getElementById('pwa-manifest-link');
  if (link) link.setAttribute('href', `/api/apps/${props.slug}/manifest.webmanifest`);
  try {
    offlineQueue.value = JSON.parse(localStorage.getItem(QUEUE_KEY.value) || '[]');
  } catch {
    offlineQueue.value = [];
  }
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  fetchRecords();
});

onUnmounted(() => {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
});
</script>

<template>
  <div class="pwa-shell" :class="themeClass">
    <header class="pwa-header">
      <div class="pwa-header-inner">
        <div>
          <div class="pwa-kicker">
            <a href="/" class="back-link">← MachiBox</a>
            <span>·</span>
            <span>v{{ spec?.version || 1 }}</span>
            <span>·</span>
            <span>{{ spec?.departmentJa || '町役場' }}</span>
          </div>
          <h1 class="pwa-title">
            {{ lang === 'ja' ? (spec?.titleJa || slug) : (spec?.titleEn || slug) }}
          </h1>
        </div>

        <div class="pwa-actions">
          <button
            class="lang-btn"
            :class="{ 'offline-sim-on': simulateOffline }"
            @click="toggleOfflineSim"
          >
            {{ effectivelyOffline ? '📡 Offline ON' : '🟢 Online' }}
          </button>
          <button class="lang-btn" @click="lang = lang === 'ja' ? 'en' : 'ja'">
            {{ lang === 'ja' ? 'EN' : '日本語' }}
          </button>
          <div class="role-toggle">
            <button
              class="role-pill"
              :class="{ active: role === 'public' }"
              @click="switchToPublic"
            >
              {{ lang === 'ja' ? '公開ビュー' : 'Public' }}
            </button>
            <button
              class="role-pill"
              :class="{ active: role === 'clerk' && pinVerified }"
              @click="openClerkLogin"
            >
              🔒 {{ lang === 'ja' ? '職員モード' : 'Clerk PIN' }}
            </button>
          </div>
        </div>
      </div>
    </header>

    <main class="pwa-main">
      <!-- Offline Survival Banner -->
      <div v-if="effectivelyOffline || usedOfflineCache || offlineQueue.length" class="offline-banner">
        <strong>📡 {{ lang === 'ja' ? '災害時オフライン稼働中（ローカルPWAキャッシュ）' : 'EARTHQUAKE / OFFLINE MODE — Local PWA Cache Active' }}</strong>
        <span>
          {{ lang === 'ja'
            ? `通信が切れても閲覧・安否更新できます。未同期キュー：${offlineQueue.length}件`
            : `Internet not required. Queued updates awaiting sync: ${offlineQueue.length}` }}
        </span>
      </div>

      <!-- Talkative Machibako Header Strip -->
      <div class="card companion-strip">
        <MachibakoSays
          :pose="effectivelyOffline ? 'working' : role === 'clerk' && pinVerified ? 'happy' : 'working'"
          :headline="mascotLine.headline"
          :say="mascotLine.say"
          :subsay="lang === 'ja' ? `保存先: 役場Mac Mini (data/apps/${slug}/prod.sqlite) · 全${records.length}件` : `Storage: City Hall Mac Mini (data/apps/${slug}/prod.sqlite) · ${records.length} records`"
          :size="80"
          :clickable="false"
        />
      </div>

      <!-- Search + District Filter + Add Record -->
      <div class="toolbar">
        <input
          v-model="search"
          type="search"
          class="search-input"
          :placeholder="lang === 'ja' ? '氏名・地区・区分で検索...' : 'Search by name, district, support need...'"
        />
        <select v-if="districts.length" v-model="selectedDistrict" class="district-select">
          <option value="">{{ lang === 'ja' ? 'すべての地区' : 'All Districts' }}</option>
          <option v-for="d in districts" :key="d" :value="d">{{ d }}</option>
        </select>
        <button v-if="role === 'clerk' && pinVerified" class="btn btn-primary" @click="openAddRecord">
          ＋ {{ lang === 'ja' ? '新規登録' : 'Add Record' }}
        </button>
      </div>

      <!-- Status Summary Badges -->
      <div v-if="statusField" class="summary-strip">
        <div class="stat-pill">
          <span class="stat-label">{{ lang === 'ja' ? '表示件数' : 'Shown' }}</span>
          <strong class="stat-num">{{ filteredRecords.length }}</strong>
        </div>
        <div
          v-for="opt in statusField.options || []"
          :key="opt"
          class="stat-pill"
        >
          <span class="stat-label">{{ opt }}</span>
          <strong class="stat-num">{{ filteredRecords.filter((r) => r[statusField.slug] === opt).length }}</strong>
        </div>
      </div>

      <div v-if="loading" class="card empty-state">
        {{ lang === 'ja' ? 'ローカルSQLiteから読み込み中...' : 'Loading from local SQLite...' }}
      </div>
      <div v-else-if="loadError" class="card error-state">
        {{ loadError }}
      </div>

      <!-- 50+ Readable Mobile-First Record Cards -->
      <div v-else class="records-grid">
        <article v-for="rec in filteredRecords" :key="rec.id" class="card record-card">
          <div class="record-top">
            <div>
              <div class="record-name">
                {{ rec[spec?.primaryDisplayField || 'full_name'] || `#${rec.id}` }}
              </div>
              <div v-if="spec?.districtField && rec[spec.districtField]" class="record-district">
                📍 {{ rec[spec.districtField] }}
              </div>
            </div>
            <span
              v-if="statusField"
              class="badge"
              :class="{
                'badge-green': /完了/.test(rec[statusField.slug] || ''),
                'badge-red': /緊急/.test(rec[statusField.slug] || ''),
                'badge-amber': /向かい|確認中/.test(rec[statusField.slug] || ''),
                'badge-indigo': !/完了|緊急|向かい|確認中/.test(rec[statusField.slug] || ''),
              }"
            >
              {{ rec[statusField.slug] || '未確認' }}
            </span>
          </div>

          <dl class="field-list">
            <template v-for="f in (spec?.fields || [])" :key="f.slug">
              <div
                v-if="f.slug !== spec?.primaryDisplayField && f.slug !== spec?.districtField && f.slug !== statusField?.slug"
                class="field-row"
              >
                <dt>
                  {{ f.label }}
                  <span v-if="f.pii !== 'none'" class="pii-mini">{{ f.pii }}</span>
                </dt>
                <dd>
                  <!-- Allow clerk to edit newly migrated Day-2 select fields inline! -->
                  <select
                    v-if="role === 'clerk' && pinVerified && f.type === 'select' && f.options?.length"
                    :value="rec[f.slug]"
                    class="inline-select"
                    :disabled="updatingId === rec.id"
                    @change="updateCustomField(rec, f.slug, $event.target.value)"
                  >
                    <option v-if="!f.options.includes(rec[f.slug])" :value="rec[f.slug]">{{ rec[f.slug] || '未設定' }}</option>
                    <option v-for="opt in f.options" :key="opt" :value="opt">{{ opt }}</option>
                  </select>
                  <span v-else :class="{ 'masked-text': role === 'public' && f.publicVisibility !== 'public' }">
                    {{ rec[f.slug] || '—' }}
                  </span>
                </dd>
              </div>
            </template>
          </dl>

          <!-- 1-Tap Field Status Controls for Clerks -->
          <div v-if="role === 'clerk' && pinVerified && statusField" class="status-actions">
            <button
              v-for="opt in statusField.options || []"
              :key="opt"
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
    </main>

    <!-- Clerk PIN Modal -->
    <div v-if="showPinModal" class="modal-backdrop" @click.self="showPinModal = false">
      <div class="card modal-card">
        <h2>🔒 {{ lang === 'ja' ? '職員PIN認証' : 'Clerk PIN Verification' }}</h2>
        <p class="modal-sub">
          {{ lang === 'ja' ? '氏名・電話番号・要配慮情報を閲覧・更新するには、担当課で設定した職員PINを入力してください。' : 'Enter your municipal Clerk PIN to unlock unmasked citizen PII and field updates.' }}
        </p>
        <input
          v-model="clerkPin"
          type="password"
          inputmode="numeric"
          maxlength="8"
          class="pin-input"
          placeholder="••••"
          @keyup.enter="submitPin"
        />
        <p v-if="pinError" class="err-msg">{{ pinError }}</p>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="showPinModal = false; role = 'public'">
            {{ lang === 'ja' ? 'キャンセル' : 'Cancel' }}
          </button>
          <button class="btn btn-primary" @click="submitPin">
            {{ lang === 'ja' ? '認証して開く' : 'Unlock Roster' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Add Record Modal -->
    <div v-if="showAddModal" class="modal-backdrop" @click.self="showAddModal = false">
      <div class="card modal-card">
        <h2>＋ {{ lang === 'ja' ? '新規住民レコード登録' : 'Add Municipal Record' }}</h2>
        <div class="form-stack">
          <label v-for="f in spec?.fields || []" :key="f.slug" class="form-field">
            <span>{{ f.label }}</span>
            <select v-if="f.type === 'select' && f.options?.length" v-model="newRecord[f.slug]" class="text-input">
              <option v-for="opt in f.options" :key="opt" :value="opt">{{ opt }}</option>
            </select>
            <input v-else v-model="newRecord[f.slug]" :type="f.type === 'date' ? 'date' : 'text'" class="text-input" />
          </label>
        </div>
        <p v-if="saveError" class="err-msg">{{ saveError }}</p>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="showAddModal = false">{{ lang === 'ja' ? '閉じる' : 'Close' }}</button>
          <button class="btn btn-primary" @click="createNewRecord">{{ lang === 'ja' ? 'SQLiteに保存' : 'Save to Local SQLite' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pwa-shell {
  min-height: 100vh;
  background: var(--app-bg, var(--bg-washi));
}

.pwa-header {
  background: var(--app-header, var(--indigo));
  color: #fff;
  padding: 16px 20px;
  position: sticky;
  top: 0;
  z-index: 20;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.14);
}

.pwa-header-inner {
  max-width: 1040px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pwa-kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  opacity: 0.85;
}

.back-link {
  color: #fff;
  text-decoration: underline;
  font-weight: 700;
}

.pwa-title {
  margin: 2px 0 0;
  font-size: 21px;
  font-weight: 800;
}

.pwa-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.lang-btn {
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
}

.lang-btn.offline-sim-on {
  background: #d97706;
  border-color: #fde68a;
  color: #fff;
}

.role-toggle {
  display: inline-flex;
  background: rgba(0, 0, 0, 0.22);
  padding: 3px;
  border-radius: 10px;
}

.role-pill {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.85);
  padding: 6px 11px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
}

.role-pill.active {
  background: #fff;
  color: var(--indigo);
}

.pwa-main {
  max-width: 1040px;
  margin: 0 auto;
  padding: 18px 16px 48px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.offline-banner {
  background: #fef3c7;
  border: 2px solid #d97706;
  color: #78350f;
  padding: 12px 16px;
  border-radius: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 15px;
}

.companion-strip {
  padding: 14px 18px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.search-input,
.district-select,
.text-input {
  min-height: 48px;
  padding: 10px 14px;
  border: 1.5px solid var(--border-strong);
  border-radius: 12px;
  background: #fff;
  color: var(--ink);
}

.search-input {
  flex: 1;
  min-width: 220px;
}

.summary-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.stat-pill {
  background: #fff;
  border: 1.5px solid var(--border);
  border-radius: 12px;
  padding: 8px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.stat-label {
  font-size: 13px;
  color: var(--ink-muted);
  font-weight: 700;
}

.stat-num {
  font-size: 19px;
  color: var(--indigo);
}

.records-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 14px;
}

.record-card {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
  min-width: 0;
}

.record-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.record-name {
  font-size: 20px;
  font-weight: 800;
  color: var(--indigo);
}

.record-district {
  font-size: 14px;
  color: var(--ink-muted);
  font-weight: 600;
}

.field-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
  border-top: 1px solid var(--border);
  padding-top: 10px;
}

.field-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
  font-size: 15px;
  min-width: 0;
}

.field-row dt {
  color: var(--ink-muted);
  font-weight: 700;
  min-width: 0;
  overflow-wrap: anywhere;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.field-row dd {
  margin: 0;
  margin-left: auto;
  text-align: right;
  font-weight: 600;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.pii-mini {
  font-size: 11px;
  background: #f1ece2;
  color: #6b5e4e;
  padding: 1px 6px;
  border-radius: 6px;
  white-space: nowrap;
}

.masked-text {
  color: #8b7e6d;
  font-family: var(--font-mono);
  font-size: 13.5px;
  white-space: nowrap;
}

.inline-select {
  padding: 6px 10px;
  border: 1.5px solid var(--indigo);
  border-radius: 8px;
  background: #f8fafc;
  font-size: 14px;
  font-weight: 700;
  max-width: 100%;
}

@media (max-width: 520px) {
  .pwa-title {
    font-size: 18px;
    line-height: 1.35;
  }
  .records-grid {
    grid-template-columns: 1fr;
  }
}

.status-actions {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  border-top: 1px solid var(--border);
  padding-top: 12px;
}

.status-tap-btn {
  min-height: 40px;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1.5px solid var(--border-strong);
  background: #fff;
  color: var(--ink);
  font-size: 13.5px;
  font-weight: 700;
}

.status-tap-btn.active {
  background: var(--app-accent, var(--indigo));
  border-color: var(--app-accent, var(--indigo));
  color: #fff;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 50;
}

.modal-card {
  width: 100%;
  max-width: 460px;
  max-height: 90vh;
  overflow-y: auto;
}

.modal-card h2 {
  margin: 0 0 8px;
  font-size: 20px;
}

.modal-sub {
  margin: 0 0 14px;
  font-size: 15px;
  color: var(--ink-muted);
}

.pin-input {
  width: 100%;
  min-height: 54px;
  font-size: 26px;
  letter-spacing: 8px;
  text-align: center;
  border: 2px solid var(--indigo);
  border-radius: 12px;
  margin-bottom: 10px;
}

.form-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 14px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 14px;
  font-weight: 700;
}

.err-msg {
  color: var(--shuniku);
  font-weight: 700;
  font-size: 14px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 12px;
}
</style>
