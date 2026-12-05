<script setup>
import { computed, ref, watch } from 'vue';
import { vReveal } from '../utils/motion';
import CivicIcon from './CivicIcon.vue';
import Phrases from './Phrases.vue';

const props = defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
});

const inputText = ref('');
const selectedPresetId = ref('watering');
const customPrompt = ref('');
const thinking = ref(false);

const activePreset = computed(() => {
  const presets = props.copy.presets;
  const found = presets.find((p) => p.id === selectedPresetId.value);
  return found || presets[0];
});

function matchPreset(text) {
  const s = text.toLowerCase();
  if (/避難|要支援|防災|安否|evac|shelter|elder/.test(s)) return 'evacuation';
  if (/道路|街灯|穴|修繕|舗装|road|pothole|light/.test(s)) return 'roads';
  if (/公民館|施設|公用車|予約|hall|car|van|book/.test(s)) return 'facilities';
  if (/除雪|雪|snow|plow|winter/.test(s)) return 'snow';
  if (/クマ|熊|イノシシ|鳥獣|鹿|bear|wild|boar/.test(s)) return 'wildlife';
  if (/水やり|花壇|公園|植物|water|park|plant/.test(s)) return 'watering';
  return null;
}

const resolvedPresetId = computed(() => {
  if (!customPrompt.value) return selectedPresetId.value;
  return matchPreset(customPrompt.value) || 'facilities';
});

const presetScreens = computed(() =>
  props.copy.presets.map((p) => ({
    id: p.id,
    alt: p.title,
    src:
      props.lang === 'en' && (p.id === 'watering' || p.id === 'evacuation')
        ? `/app-screens/${p.id}-en.jpg`
        : `/app-screens/${p.id}-ja.jpg`,
  }))
);

const displayTitle = computed(() => {
  if (!customPrompt.value) return activePreset.value.title;
  const matched = matchPreset(customPrompt.value);
  if (matched) {
    const m = props.copy.presets.find((p) => p.id === matched);
    if (m) return m.title;
  }
  return customPrompt.value.replace(/[「」"'。\.]/g, '').slice(0, 22);
});

let timer;
function choosePreset(preset) {
  clearTimeout(timer);
  thinking.value = false;
  inputText.value = preset.prompt;
  selectedPresetId.value = preset.id;
  customPrompt.value = '';
}

function submitPrompt() {
  const trimmed = inputText.value.trim();
  if (!trimmed) {
    choosePreset(props.copy.presets[0]);
    return;
  }
  clearTimeout(timer);
  thinking.value = true;
  timer = setTimeout(() => {
    customPrompt.value = trimmed;
    thinking.value = false;
  }, 220);
}

watch(
  () => props.lang,
  () => {
    if (!customPrompt.value) {
      inputText.value = activePreset.value.prompt;
    }
  },
  { immediate: true }
);
</script>

<template>
  <section id="try" class="try-sec wrap" aria-labelledby="try-title">
    <div v-reveal class="try-panel">
      <div class="try-left">
        <p class="eyebrow">{{ copy.eyebrow }}</p>
        <h2 id="try-title"><Phrases :parts="copy.title" :lang="lang" /></h2>
        <p class="section-lead">{{ copy.lead }}</p>

        <form class="try-form" @submit.prevent="submitPrompt">
          <label for="try-prompt-input" class="sr-only">{{ copy.placeholder }}</label>
          <div class="try-row">
            <input
              id="try-prompt-input"
              v-model="inputText"
              type="text"
              maxlength="120"
              :placeholder="copy.placeholder"
            />
            <button type="submit" class="try-btn" :disabled="thinking">
              <span>{{ thinking ? copy.building : copy.submit }}</span>
            </button>
          </div>
        </form>

        <div class="presets-block">
          <div class="presets-grid">
            <button
              v-for="p in copy.presets"
              :key="p.id"
              type="button"
              class="preset-chip"
              :class="{ active: !customPrompt && selectedPresetId === p.id }"
              @click="choosePreset(p)"
            >
              <img :src="p.icon" alt="" class="preset-icon" />
              <span>{{ p.chip }}</span>
            </button>
          </div>
        </div>

        <div class="try-mascot-inline">
          <img
            :src="thinking ? '/mascots/machibako-thinking.png' : '/mascots/machibako-ready.png'"
            alt="Machibako"
            class="try-mascot"
          />
          <span class="try-speech">{{ thinking ? copy.building : copy.readySpeech }}</span>
        </div>
      </div>

      <!-- True Generated App Screen Showcase -->
      <div class="try-right">
        <div class="mini-phone-shell" :class="{ loading: thinking }">
          <div class="mini-phone-notch" aria-hidden="true" />
          <div class="mini-phone-screen">
            <div class="screen-stack">
              <img
                v-for="s in presetScreens"
                :key="s.src"
                :src="s.src"
                :alt="s.id === resolvedPresetId ? displayTitle : s.alt"
                class="try-screen-img"
                :class="{ active: resolvedPresetId === s.id }"
              />
            </div>
          </div>
        </div>
        <p class="try-qr-caption">
          <CivicIcon name="qr" :size="15" />
          <span>{{ copy.qrCaption }}</span>
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.try-sec {
  padding-top: var(--section-space);
}

.try-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  align-items: center;
  gap: 40px;
  padding: 40px;
  border: 1px solid var(--border);
  border-radius: var(--r-sheet);
  background:
    radial-gradient(50% 80% at 96% 12%, color-mix(in srgb, var(--brand) 9%, transparent), transparent 70%),
    radial-gradient(40% 60% at 4% 96%, color-mix(in srgb, var(--hinoki) 8%, transparent), transparent 70%),
    var(--surface);
  box-shadow: var(--card-shadow);
}

.try-left h2 {
  font-size: clamp(28px, 3.6vw, 42px);
  line-height: 1.24;
  font-weight: 800;
  color: var(--ink-strong);
  text-wrap: balance;
}

.try-form {
  margin-top: 22px;
}

.try-row {
  display: flex;
  gap: 6px;
  padding: 5px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--canvas);
  transition: border-color 160ms, box-shadow 160ms;
}

.try-row:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--brand) 16%, transparent);
  background: var(--surface);
}

.try-row input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 46px;
  padding: 0 10px 0 16px;
  border: 0;
  background: transparent;
  font-size: 14.5px;
  color: var(--ink-strong);
  outline: none;
}

.try-btn {
  flex: none;
  min-height: 46px;
  padding: 0 20px;
  border: 0;
  border-radius: 999px;
  background: var(--brand);
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
}

.try-btn:hover:not(:disabled) {
  background: var(--brand-pressed);
}

.presets-block {
  margin-top: 16px;
}

.presets-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.preset-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 4px 13px 4px 6px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--canvas);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  transition: border-color 150ms, background 150ms, color 150ms;
}

.preset-chip:hover {
  border-color: var(--brand-border);
  color: var(--brand);
}

.preset-chip.active {
  border-color: var(--brand);
  background: var(--brand-tint);
  color: var(--brand);
}

.preset-icon {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  object-fit: cover;
}

.try-mascot-inline {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 22px;
}

.try-mascot {
  width: 64px;
  height: 64px;
  object-fit: contain;
  filter: drop-shadow(0 8px 12px rgb(20 50 36 / 16%));
}

.try-speech {
  padding: 9px 15px;
  border: 1px solid var(--brand-border);
  border-radius: 16px;
  background: var(--brand-tint);
  color: var(--brand);
  font-size: 13.5px;
  font-weight: 800;
}

.try-right {
  display: grid;
  justify-items: center;
  gap: 12px;
}

.mini-phone-shell {
  position: relative;
  width: min(306px, 100%);
  aspect-ratio: 9 / 17;
  padding: 9px;
  border-radius: 40px;
  background: linear-gradient(155deg, #2b3831, #131c18 48%, #202c26);
  box-shadow:
    inset 0 0 0 1.5px rgb(255 255 255 / 15%),
    0 24px 50px -20px rgb(20 50 36 / 38%);
  transition: opacity 180ms, transform 180ms;
}

.mini-phone-shell.loading {
  opacity: 0.78;
  transform: scale(0.99);
}

.mini-phone-notch {
  position: absolute;
  z-index: 4;
  top: 15px;
  left: 50%;
  width: 64px;
  height: 14px;
  border-radius: 999px;
  background: #101714;
  transform: translateX(-50%);
}

.mini-phone-screen {
  position: relative;
  width: 100%;
  height: 100%;
  padding-top: 22px;
  overflow: hidden;
  border-radius: 32px;
  background: #f5f4ef;
}

.screen-stack {
  position: relative;
  width: 100%;
  height: 100%;
}

.try-screen-img {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: auto;
  display: block;
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease;
}

.try-screen-img.active {
  opacity: 1;
  z-index: 2;
}

.try-qr-caption {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-2);
}

.try-qr-caption :deep(svg) {
  color: var(--brand);
}

@media (max-width: 1023px) {
  .try-panel {
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
    padding: 26px;
  }
}

@media (max-width: 640px) {
  .try-panel {
    padding: 18px;
    border-radius: 22px;
  }
  .try-row {
    flex-direction: column;
    border: 0;
    background: none;
    padding: 0;
    gap: 8px;
  }
  .try-row:focus-within {
    box-shadow: none;
    background: none;
  }
  .try-row input {
    border: 1px solid var(--border-strong);
    border-radius: 999px;
    background: var(--canvas);
  }
  .try-btn {
    width: 100%;
  }
  .mini-phone-shell {
    width: min(276px, 100%);
  }
}
</style>
