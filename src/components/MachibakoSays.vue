<script setup>
import { computed } from 'vue';

/**
 * Konpe-inspired Machibako companion (まちばこ).
 * Stands directly on the warm paper canvas with a quiet white speech bubble,
 * subtle breathing bob, spring bubble transitions, and 6 context-reactive poses:
 * 'desk' | 'thinking' | 'working' | 'alert' | 'ready' | 'happy'
 */
const props = defineProps({
  pose: { type: String, default: 'desk' },
  lang: { type: String, default: 'ja' },
  say: { type: String, default: '' },
  subsay: { type: String, default: '' },
  size: { type: Number, default: 88 },
  side: { type: String, default: 'right' }, // 'right' | 'top'
  clickable: { type: Boolean, default: true },
  compact: { type: Boolean, default: false },
  chips: { type: Array, default: () => [] },
});

const emit = defineEmits(['tap', 'chip']);

const POSE_SRC = {
  desk: '/mascots/machibako-desk.png',
  thinking: '/mascots/machibako-thinking.png',
  working: '/mascots/machibako-working.png',
  alert: '/mascots/machibako-alert.png',
  ready: '/mascots/machibako-ready.png',
  happy: '/mascots/machibako-happy.png',
};

const src = computed(() => POSE_SRC[props.pose] || POSE_SRC.happy);
const moodClass = computed(() => `mood-${props.pose}`);
const bubbleKey = computed(() => `${props.pose}|${props.say}|${props.subsay}`);
</script>

<template>
  <div class="machibako-companion" :class="[`says-${side}`, moodClass, { compact }]">
    <button
      type="button"
      class="mascot-btn"
      :class="{ clickable }"
      :aria-label="clickable ? (lang === 'ja' ? 'まちばこにひとこと聞く' : 'Ask Machibako for a tip') : 'Machibako'"
      @click="clickable && emit('tap')"
    >
      <img
        :src="src"
        alt="Machibako"
        class="mascot-img"
        :style="{ width: `${size}px`, height: `${size}px` }"
      />
    </button>

    <div class="bubble-col">
      <Transition name="say" mode="out-in">
        <div v-if="say" :key="bubbleKey" class="bubble" role="status" aria-live="polite">
          <p class="bubble-say">{{ say }}</p>
          <p v-if="subsay" class="bubble-sub">{{ subsay }}</p>
        </div>
      </Transition>

      <div v-if="chips.length" class="quick-chips">
        <button
          v-for="ch in chips"
          :key="ch.id"
          type="button"
          class="talk-chip"
          @click="emit('chip', ch)"
        >
          {{ ch.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.machibako-companion {
  display: flex;
  align-items: center;
  gap: 16px;
}

.machibako-companion.compact {
  gap: 12px;
}

.says-top {
  flex-direction: column-reverse;
  align-items: center;
  gap: 10px;
}

.mascot-btn {
  background: transparent;
  border: none;
  padding: 0;
  flex-shrink: 0;
  border-radius: 18px;
}

.mascot-btn.clickable:hover .mascot-img {
  transform: scale(1.05) translateY(-2px);
}

.mascot-img {
  display: block;
  object-fit: contain;
  filter: drop-shadow(0 8px 14px rgb(24 44 34 / 14%));
  transition: transform 0.22s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.bubble-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.bubble {
  position: relative;
  display: inline-block;
  max-width: 560px;
  padding: 12px 16px;
  border-radius: 18px;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text);
  box-shadow: 0 1px 2px rgb(24 40 32 / 5%), 0 10px 22px -14px rgb(24 44 34 / 22%);
}

.compact .bubble {
  padding: 9px 14px;
  border-radius: 15px;
}

.mood-alert .bubble {
  background: var(--hanko-tint);
  border-color: var(--hanko-border);
}

.mood-ready .bubble {
  background: var(--brand-tint);
  border-color: var(--brand-border);
}

.bubble-say {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--text);
  text-wrap: balance;
}

.compact .bubble-say {
  font-size: 14px;
}

.mood-alert .bubble-say {
  color: var(--hanko);
}

.bubble-sub {
  margin-top: 3px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-2);
}

/* Tail pointing cleanly at Machibako (KonpeSays style) */
.says-right .bubble::before {
  content: '';
  position: absolute;
  left: -6px;
  top: 50%;
  width: 11px;
  height: 11px;
  background: inherit;
  border-left: 1px solid;
  border-bottom: 1px solid;
  border-color: inherit;
  transform: translateY(-50%) rotate(45deg);
  border-radius: 0 0 0 2px;
}

.says-top .bubble::before {
  content: '';
  position: absolute;
  left: calc(50% - 6px);
  bottom: -6px;
  width: 11px;
  height: 11px;
  background: inherit;
  border-right: 1px solid;
  border-bottom: 1px solid;
  border-color: inherit;
  transform: rotate(45deg);
  border-radius: 0 0 2px 0;
}

.quick-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.talk-chip {
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--r-pill);
  padding: 5px 12px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-2);
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.talk-chip:hover {
  background: var(--brand-tint);
  border-color: var(--brand-border);
  color: var(--brand);
}

@media (prefers-reduced-motion: no-preference) {
  .mascot-img {
    animation: machibako-bob 3.4s ease-in-out infinite;
  }
  .mood-alert .mascot-img {
    animation: machibako-nudge 2s ease-in-out infinite;
  }
  .say-enter-active {
    transition: opacity 0.2s ease, transform 0.32s cubic-bezier(0.3, 1.45, 0.5, 1);
  }
  .say-leave-active {
    transition: opacity 0.1s ease;
  }
  .say-enter-from {
    opacity: 0;
    transform: scale(0.94) translateY(4px);
  }
  .say-leave-to {
    opacity: 0;
  }
}

@keyframes machibako-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}

@keyframes machibako-nudge {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(-2deg) translateY(-2px); }
  75% { transform: rotate(2deg) translateY(-2px); }
}

@media (max-width: 600px) {
  .machibako-companion.says-right:not(.compact) {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .machibako-companion.says-right:not(.compact) .bubble-col {
    align-items: center;
  }
  .says-right:not(.compact) .bubble::before {
    display: none;
  }
  .quick-chips {
    justify-content: center;
  }
}
</style>
