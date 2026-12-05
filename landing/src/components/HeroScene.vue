<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useActive, useReducedMotion } from '../utils/motion';
import PhoneFrame from './PhoneFrame.vue';

const props = defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
});

const emit = defineEmits(['modeChange']);

const stageRef = ref(null);
const active = useActive(stageRef);
const reduced = useReducedMotion();

const activeModeIdx = ref(0);
const paused = ref(false);

const currentMode = computed(() => props.copy.modes[activeModeIdx.value] || props.copy.modes[0]);

const screenSources = computed(() =>
  props.copy.modes.map((m) => ({
    id: m.id,
    alt: m.appName,
    src:
      m.id === 'watering'
        ? props.lang === 'en'
          ? '/app-screens/watering-en.jpg'
          : '/app-screens/watering-ja.jpg'
        : props.lang === 'en'
          ? '/app-screens/evacuation-en.jpg'
          : '/app-screens/evacuation-ja.jpg',
  }))
);

function selectMode(idx) {
  activeModeIdx.value = idx;
}

let switchTimer;
function scheduleLoop() {
  clearTimeout(switchTimer);
  if (paused.value || reduced.value || !active.value) return;
  switchTimer = setTimeout(() => {
    activeModeIdx.value = (activeModeIdx.value + 1) % props.copy.modes.length;
    scheduleLoop();
  }, 6000);
}

watch(
  activeModeIdx,
  () => {
    emit('modeChange', currentMode.value.tipIndex ?? 0);
  },
  { immediate: true }
);

watch([active, paused, reduced, activeModeIdx], scheduleLoop, { immediate: true });

onBeforeUnmount(() => clearTimeout(switchTimer));
</script>

<template>
  <div ref="stageRef" class="hero-scene">
    <div class="mode-switcher" role="tablist" :aria-label="copy.caption">
      <button
        v-for="(m, idx) in copy.modes"
        :key="m.id"
        type="button"
        role="tab"
        :aria-selected="activeModeIdx === idx"
        class="mode-pill"
        :class="{ active: activeModeIdx === idx }"
        @click="selectMode(idx)"
      >
        <img :src="m.icon" alt="" class="mode-thumb" />
        <span>{{ m.chip }}</span>
      </button>
    </div>

    <div class="stage">
      <div class="halo" aria-hidden="true" />

      <div class="phone-clip">
        <PhoneFrame class="phone">
          <div class="screen-viewport">
            <img
              v-for="(s, idx) in screenSources"
              :key="s.src"
              :src="s.src"
              :alt="s.alt"
              class="app-screen-img"
              :class="{ active: activeModeIdx === idx }"
            />
          </div>
        </PhoneFrame>
      </div>

      <!-- Floating Ringi / Guard Notification Card -->
      <div class="notice" aria-hidden="true">
        <img
          :src="currentMode.noticeIcon"
          alt=""
          class="notice-icon"
          :class="{ rounded: currentMode.id === 'watering' }"
        />
        <span class="notice-text">
          <b>{{ currentMode.noticeTitle }}</b>
          <small>{{ currentMode.noticeSub }}</small>
        </span>
        <span class="notice-stamp">{{ currentMode.noticeStamp }}</span>
      </div>
    </div>

    <p class="caption">
      <span>{{ copy.caption }}</span>
      <button
        v-if="!reduced"
        type="button"
        class="motion-toggle"
        :aria-pressed="paused"
        :aria-label="paused ? copy.play : copy.pause"
        :title="paused ? copy.play : copy.pause"
        @click="paused = !paused"
      >
        <svg v-if="paused" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 1.8v8.4c0 .5.6.8 1 .5l6.3-4.2a.6.6 0 0 0 0-1L4 1.3c-.4-.3-1 0-1 .5Z" fill="currentColor" />
        </svg>
        <svg v-else width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <rect x="2.2" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
          <rect x="7.2" y="1.5" width="2.6" height="9" rx="1" fill="currentColor" />
        </svg>
      </button>
    </p>
  </div>
</template>

<style scoped>
.hero-scene {
  min-width: 0;
  display: grid;
  justify-items: center;
}

.mode-switcher {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  box-shadow: var(--card-shadow);
  margin-bottom: 10px;
  position: relative;
  z-index: 4;
}

.mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 38px;
  padding: 0 15px 0 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--text-2);
  font-size: 13.5px;
  font-weight: 700;
  transition: background 180ms, color 180ms;
}

.mode-thumb {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  object-fit: cover;
  border: 1px solid rgb(0 0 0 / 6%);
}

.mode-pill:hover {
  color: var(--brand);
}

.mode-pill.active {
  background: var(--brand);
  color: var(--on-brand);
}

.stage {
  --phone-zoom: 1.06;
  position: relative;
  display: grid;
  justify-items: center;
  align-items: start;
  width: 100%;
  padding-top: 6px;
}

.halo {
  position: absolute;
  inset: 4% 4% 12%;
  border-radius: 50%;
  background:
    radial-gradient(closest-side, color-mix(in srgb, var(--brand) 22%, transparent), transparent),
    radial-gradient(40% 40% at 18% 82%, color-mix(in srgb, var(--hinoki) 16%, transparent), transparent),
    radial-gradient(36% 36% at 86% 16%, color-mix(in srgb, var(--hanko) 11%, transparent), transparent);
  filter: blur(20px);
  pointer-events: none;
}

.phone-clip {
  position: relative;
  height: 504px;
  overflow: hidden;
  padding: 0 36px;
  -webkit-mask-image: linear-gradient(#000 84%, transparent 100%);
  mask-image: linear-gradient(#000 84%, transparent 100%);
}

.phone {
  zoom: var(--phone-zoom);
}

.screen-viewport {
  position: absolute;
  inset: 34px 0 0;
  background: #f5f4ef;
  overflow: hidden;
}

.app-screen-img {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: auto;
  display: block;
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease;
}

.app-screen-img.active {
  opacity: 1;
  z-index: 2;
}

/* Docked Ringi / Guard Notice (clear below phone fade, zero text overlap) */
.notice {
  position: relative;
  z-index: 4;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  width: min(358px, 100%);
  margin-top: 8px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--border-strong) 80%, transparent);
  border-radius: 20px;
  background: color-mix(in srgb, var(--surface) 96%, transparent);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  box-shadow: var(--float-shadow);
}

.notice-icon {
  width: 34px;
  height: 34px;
  object-fit: contain;
}

.notice-icon.rounded {
  border-radius: 10px;
  border: 1px solid rgb(0 0 0 / 6%);
}

.notice-text {
  min-width: 0;
  display: grid;
}

.notice-text b,
.notice-text small {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.notice-text b {
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-strong);
}

.notice-text small {
  font-size: 12px;
  color: var(--text-2);
}

.notice-stamp {
  padding: 4px 9px;
  border: 2px solid var(--hanko);
  border-radius: 999px;
  color: var(--hanko);
  background: var(--hanko-tint);
  font-size: 11px;
  font-weight: 900;
  transform: rotate(-6deg);
}

@media (prefers-reduced-motion: no-preference) {
  .phone-clip {
    animation: rise 800ms cubic-bezier(0.2, 0.8, 0.2, 1) 100ms both;
  }
  .notice {
    animation: drop 650ms cubic-bezier(0.2, 0.9, 0.3, 1.2) 450ms both;
  }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(22px);
  }
}

@keyframes drop {
  from {
    opacity: 0;
    transform: translateY(-12px) scale(0.96);
  }
}

@keyframes float {
  50% {
    transform: translateY(-6px);
  }
}

.caption {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 13px;
  color: var(--text-2);
  text-align: center;
}

.motion-toggle {
  position: relative;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface);
  color: var(--text-2);
}

.motion-toggle:hover {
  color: var(--brand);
  border-color: var(--brand-border);
}

@media (max-width: 640px) {
  .stage {
    --phone-zoom: 0.86;
    height: auto;
    padding-top: 6px;
  }
  .phone-clip {
    height: 410px;
    -webkit-mask-image: linear-gradient(#000 90%, transparent);
    mask-image: linear-gradient(#000 90%, transparent);
    padding: 0 10px;
  }
  .notice {
    position: static;
    transform: none;
    width: 100%;
    max-width: 340px;
    margin-top: 10px;
    padding: 10px 13px;
    animation: none;
  }
}
</style>
