<script setup>
import { computed } from 'vue';

/**
 * Konpe-inspired talkative companion for Machibako (まちばこ).
 * Features:
 * - Short, rhythmic, affectionate 1-line exclamation (KonpeSays style)
 * - Calm factual subtitle for 50+ town hall staff
 * - Optional interactive quick-ask chips so clerks can talk to Machibako anytime
 * - Reactive pose switching (happy / working / alert) + spring entrance + gentle bob
 */
const props = defineProps({
  pose: { type: String, default: 'happy' }, // 'happy' | 'working' | 'alert'
  headline: { type: String, default: '' },
  say: { type: String, default: '' },
  subsay: { type: String, default: '' },
  size: { type: Number, default: 100 },
  side: { type: String, default: 'right' }, // 'right' | 'top'
  clickable: { type: Boolean, default: true },
  chips: { type: Array, default: () => [] }, // [{ id, label }]
});

const emit = defineEmits(['tap', 'chip']);

const src = computed(() => {
  if (props.pose === 'working') return '/mascots/machibako-working.png';
  if (props.pose === 'alert') return '/mascots/machibako-alert.png';
  return '/mascots/machibako-happy.png';
});

const moodClass = computed(() => `mood-${props.pose}`);
const bubbleKey = computed(() => `${props.headline}|${props.say}`);
</script>

<template>
  <div class="machibako-says" :class="[`says-${side}`, moodClass]">
    <button
      type="button"
      class="mascot-btn"
      :class="{ clickable }"
      :title="clickable ? 'まちばこに話しかける / Tap Machibako' : ''"
      @click="clickable && emit('tap')"
    >
      <img
        :src="src"
        alt="Machibako mascot"
        class="mascot-img"
        :style="{ width: `${size}px`, height: `${size}px` }"
      />
      <span v-if="clickable" class="tap-hint">💬</span>
    </button>

    <div class="bubble-col">
      <Transition name="say" mode="out-in">
        <div v-if="headline || say" :key="bubbleKey" class="bubble" role="status" aria-live="polite">
          <div v-if="headline" class="bubble-headline">{{ headline }}</div>
          <div v-if="say" class="bubble-main">{{ say }}</div>
          <div v-if="subsay" class="bubble-sub">{{ subsay }}</div>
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
.machibako-says {
  display: flex;
  align-items: center;
  gap: 16px;
}

.says-top {
  flex-direction: column-reverse;
  align-items: center;
  gap: 10px;
}

.mascot-btn {
  position: relative;
  background: transparent;
  border: none;
  padding: 0;
  flex-shrink: 0;
  border-radius: 20px;
}

.mascot-btn.clickable:hover .mascot-img {
  transform: scale(1.07) rotate(-3deg);
}

.tap-hint {
  position: absolute;
  right: -2px;
  bottom: 2px;
  font-size: 16px;
  background: #fff;
  border: 1.5px solid #d7cfc2;
  border-radius: 999px;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(27, 42, 74, 0.14);
}

.mascot-img {
  display: block;
  object-fit: contain;
  filter: drop-shadow(0 8px 14px rgba(27, 42, 74, 0.18));
  transition: transform 0.2s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.bubble-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bubble {
  position: relative;
  padding: 14px 18px;
  border-radius: 20px;
  background: #ffffff;
  border: 2px solid #d7cfc2;
  color: var(--ink);
  box-shadow: 0 2px 4px rgba(27, 42, 74, 0.06), 0 12px 24px -14px rgba(27, 42, 74, 0.28);
}

.mood-alert .bubble {
  background: #fff6f4;
  border-color: #e8958a;
}

.mood-working .bubble {
  background: #f5f9ff;
  border-color: #b4cae8;
}

.bubble-headline {
  font-size: 19px;
  font-weight: 900;
  line-height: 1.3;
  color: var(--indigo);
  margin-bottom: 3px;
}

.mood-alert .bubble-headline {
  color: var(--shuniku);
}

.bubble-main {
  font-size: 15.5px;
  font-weight: 700;
  line-height: 1.45;
  text-wrap: balance;
}

.bubble-sub {
  margin-top: 4px;
  font-size: 13.5px;
  color: var(--ink-muted);
  font-weight: 500;
}

.quick-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.talk-chip {
  background: #fff;
  border: 1.5px solid #d5cab9;
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 13px;
  font-weight: 700;
  color: var(--indigo);
  transition: background 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
}

.talk-chip:hover {
  background: #eef4fc;
  border-color: var(--indigo);
  transform: translateY(-1px);
}

/* Speech bubble tail pointing at Machibako */
.says-right .bubble::before {
  content: '';
  position: absolute;
  left: -9px;
  top: 50%;
  width: 14px;
  height: 14px;
  background: inherit;
  border-left: 2px solid;
  border-bottom: 2px solid;
  border-color: inherit;
  transform: translateY(-50%) rotate(45deg);
  border-radius: 0 0 0 3px;
}

@media (prefers-reduced-motion: no-preference) {
  .mascot-img {
    animation: machibako-bob 3.2s ease-in-out infinite;
  }
  .mood-alert .mascot-img {
    animation: machibako-alert-wiggle 1.6s ease-in-out infinite;
  }
  .say-enter-active {
    transition: opacity 0.22s ease, transform 0.34s cubic-bezier(0.3, 1.5, 0.5, 1);
  }
  .say-leave-active {
    transition: opacity 0.11s ease;
  }
  .say-enter-from {
    opacity: 0;
    transform: scale(0.92) translateY(5px);
  }
  .say-leave-to {
    opacity: 0;
  }
}

@keyframes machibako-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
}

@keyframes machibako-alert-wiggle {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(-3deg) translateY(-2px); }
  75% { transform: rotate(3deg) translateY(-2px); }
}

@media (max-width: 640px) {
  .machibako-says.says-right {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .says-right .bubble::before {
    display: none;
  }
  .quick-chips {
    justify-content: center;
  }
}
</style>
