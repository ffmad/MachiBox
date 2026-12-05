<script setup>
import { computed, ref } from 'vue';
import { vReveal } from '../utils/motion';
import CivicIcon from './CivicIcon.vue';
import Phrases from './Phrases.vue';

const props = defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
});

const selectedTownIdx = ref(0);
const activeStep = ref(1);
const currentTown = computed(() => props.copy.towns[selectedTownIdx.value] || props.copy.towns[0]);
</script>

<template>
  <section id="steps" class="steps-band" aria-labelledby="steps-title">
    <div class="wrap steps-grid">
      <div v-reveal class="steps-copy">
        <p class="eyebrow">{{ copy.eyebrow }}</p>
        <h2 id="steps-title"><Phrases :parts="copy.title" :lang="lang" /></h2>

        <ol class="steps-list">
          <li
            v-for="(item, index) in copy.items"
            :key="item.num"
            :class="{ active: activeStep === index }"
            @mouseenter="activeStep = index"
            @click="activeStep = index"
          >
            <span class="step-dot tabular">{{ item.num }}</span>
            <div>
              <h3>{{ item.title }}</h3>
              <p>{{ item.body }}</p>
            </div>
          </li>
        </ol>
      </div>

      <div v-reveal class="setup-stage">
        <div class="town-card">
          <div class="town-card-head">
            <span class="setup-badge">
              <CivicIcon name="building" :size="14" />
              {{ copy.stepHeaders[activeStep] || copy.stepHeaders[1] }}
            </span>
            <img src="/mascots/machibako-happy.png" alt="Machibako" class="setup-mascot" />
          </div>

          <div class="town-tabs" role="tablist">
            <button
              v-for="(town, idx) in copy.towns"
              :key="town.id"
              type="button"
              role="tab"
              :aria-selected="selectedTownIdx === idx"
              class="town-tab"
              :class="{ active: selectedTownIdx === idx }"
              @click="selectedTownIdx = idx"
            >
              {{ town.name }}
            </button>
          </div>

          <div class="town-profile">
            <div class="town-crest-wrap" :style="{ '--crest-accent': currentTown.color }">
              <img v-if="currentTown.useSakuraImg" src="/mascots/sakuragawa-crest.png" :alt="currentTown.name" class="town-crest-img" />
              <!-- Bespoke minimal emblem for Aoba Village -->
              <svg v-else-if="currentTown.id === 'aoba'" viewBox="0 0 64 64" class="town-crest-svg" aria-hidden="true">
                <circle cx="32" cy="32" r="28" fill="none" stroke="#2B5B44" stroke-width="3" />
                <path d="M32 48V28M32 34C22 33 17 25 18 17c8 0 14 5 14 14M32 38c10-1 15-9 14-17-8 0-14 5-14 14" fill="#2B5B44" />
              </svg>
              <!-- Bespoke minimal emblem for Umikaze City -->
              <svg v-else viewBox="0 0 64 64" class="town-crest-svg" aria-hidden="true">
                <circle cx="32" cy="32" r="28" fill="none" stroke="#2B4578" stroke-width="3" />
                <path d="M12 37c6-6 14-6 20 0s14 6 20 0M14 45c5-4 13-4 18 0s13 4 18 0" fill="none" stroke="#2B4578" stroke-width="3.5" stroke-linecap="round" />
                <circle cx="32" cy="22" r="6" fill="#C48320" />
              </svg>
            </div>
            <div class="town-info">
              <div class="town-title-row">
                <strong>{{ currentTown.name }}</strong>
                <span class="sample-pill">{{ currentTown.badge }}</span>
              </div>
              <p>{{ currentTown.dept }}</p>
            </div>
          </div>

          <div class="folder-box">
            <span class="folder-label">
              <CivicIcon name="lock" :size="13" />
              {{
                activeStep === 0
                  ? (lang === 'ja' ? 'ステップ 01 · 対応パソコン' : 'Step 01 · Office Computers')
                  : activeStep === 2
                    ? (lang === 'ja' ? 'ステップ 03 · 公開前の安心チェック' : 'Step 03 · Safe Launch Gate')
                    : (lang === 'ja' ? 'ステップ 02 · データの保存場所' : 'Step 02 · Where Data Lives')
              }}
            </span>
            <p class="folder-text">
              {{
                activeStep === 0
                  ? (lang === 'ja' ? 'Windows・Mac・Linux どの事務用パソコンにも導入できます' : 'Installs on your everyday Windows, Mac, or Linux computer')
                  : activeStep === 2
                    ? (lang === 'ja' ? '6つの安全チェック合格 → 課長の「承認」ハンコでスマホへ配布' : '6 automatic safety checks passed → Manager 承認 stamp → Ready on phones')
                    : currentTown.folder
              }}
            </p>
          </div>

          <div class="metrics-row">
            <div v-for="(m, idx) in copy.metrics" :key="idx" class="metric-cell">
              <small>{{ m.label }}</small>
              <b class="tabular">{{ m.value }}</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.steps-band {
  position: relative;
  margin-top: var(--section-space);
  padding: var(--section-space) 0;
  border-block: 1px solid color-mix(in srgb, var(--brand) 14%, var(--border));
  background:
    radial-gradient(40% 60% at 92% 10%, color-mix(in srgb, var(--brand) 8%, transparent), transparent 70%),
    radial-gradient(36% 60% at 6% 94%, color-mix(in srgb, var(--hinoki) 7%, transparent), transparent 70%),
    linear-gradient(180deg, color-mix(in srgb, var(--brand) 5%, var(--page)), color-mix(in srgb, var(--brand) 2%, var(--page)));
}

.steps-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  align-items: center;
  gap: 56px;
}

.steps-list {
  display: grid;
  gap: 14px;
  margin-top: 30px;
  padding: 0;
  list-style: none;
}

.steps-list li {
  display: flex;
  gap: 14px;
  padding: 14px 16px;
  border: 1px solid transparent;
  border-radius: 18px;
  transition: background 180ms, border-color 180ms, box-shadow 180ms;
  cursor: pointer;
}

.steps-list li.active,
.steps-list li:hover {
  background: var(--surface);
  border-color: var(--brand-border);
  box-shadow: var(--card-shadow);
}

.step-dot {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  margin-top: 2px;
}

.steps-list h3 {
  font-size: 17.5px;
  line-height: 1.45;
  font-weight: 800;
  color: var(--ink-strong);
}

.steps-list p {
  margin-top: 4px;
  font-size: 14.5px;
  line-height: 1.7;
  color: var(--text-2);
}

.setup-stage {
  width: 100%;
  max-width: 500px;
  justify-self: end;
}

.town-card {
  position: relative;
  display: grid;
  gap: 16px;
  padding: 22px;
  border: 1px solid var(--border);
  border-radius: 26px;
  background: var(--surface);
  box-shadow: var(--float-shadow);
}

.town-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.setup-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--brand-tint);
  color: var(--brand);
  font-size: 12px;
  font-weight: 700;
}

.setup-mascot {
  width: 58px;
  height: 58px;
  object-fit: contain;
  margin: -10px -4px -8px 0;
  filter: drop-shadow(0 8px 12px rgb(20 50 36 / 14%));
}

.town-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.town-tab {
  min-height: 38px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--canvas);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 700;
}

.town-tab.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}

.town-profile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--canvas);
}

.town-crest-wrap {
  width: 58px;
  height: 58px;
  flex: none;
  border-radius: 50%;
  background: #ffffff;
  border: 1px solid var(--border);
  padding: 4px;
  display: grid;
  place-items: center;
}

.town-crest-img,
.town-crest-svg {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.town-info {
  min-width: 0;
}

.town-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.town-info strong {
  font-size: 18px;
  font-weight: 800;
  color: var(--ink-strong);
}

.sample-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--border);
  font-size: 10.5px;
  font-weight: 700;
  color: var(--text-2);
}

.town-info p {
  font-size: 13px;
  color: var(--text-2);
  margin-top: 2px;
}

.town-info small {
  display: inline-block;
  margin-top: 4px;
  font-size: 12px;
  font-weight: 700;
  color: var(--brand);
}

.folder-box {
  display: grid;
  gap: 5px;
  padding: 12px 14px;
  border: 1px solid var(--brand-border);
  border-radius: 14px;
  background: var(--brand-tint);
}

.folder-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--brand);
}

.folder-text {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--ink-strong);
}

.metrics-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.metric-cell {
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--canvas);
  display: grid;
  gap: 2px;
}

.metric-cell small {
  font-size: 11px;
  color: var(--text-2);
}

.metric-cell b {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-strong);
}

@media (max-width: 1023px) {
  .steps-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }
  .setup-stage {
    justify-self: start;
    max-width: 560px;
  }
}

@media (max-width: 640px) {
  .town-card {
    padding: 16px;
    border-radius: 22px;
  }
  .metrics-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
