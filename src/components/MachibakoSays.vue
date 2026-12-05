<script setup>
import { computed } from 'vue';

/**
 * Konpe-inspired talkative companion for Machibako (まちばこ).
 * Reacts to every stage with a warm 50+-friendly speech bubble, spring entrance,
 * gentle floating bob, and pose switching (happy / working / alert).
 */
const props = defineProps({
  pose: { type: String, default: 'happy' }, // 'happy' | 'working' | 'alert'
  say: { type: String, default: '' },
  subsay: { type: String, default: '' },
  size: { type: Number, default: 96 },
  side: { type: String, default: 'right' }, // 'right' | 'top'
  clickable: { type: Boolean, default: true },
});

const emit = defineEmits(['tap']);

const src = computed(() => {
  if (props.pose === 'working') return '/mascots/machibako-working.png';
  if (props.pose === 'alert') return '/mascots/machibako-alert.png';
  return '/mascots/machibako-happy.png';
});

const moodClass = computed(() => `mood-${props.pose}`);
</script>

<template>
  <div class="machibako-says" :class="[`says-${side}`, moodClass]">
    <button
      type="button"
      class="mascot-btn"
      :class="{ clickable }"
      :title="clickable ? 'まちばこに話しかける / Tap Machibako for a tip' : ''"
      @click="clickable && emit('tap')"
    >
      <img
        :src="src"
        alt="Machibako mascot"
        class="mascot-img"
        :style="{ width: `${size}px`, height: `${size}px` }"
      />
    </button>

    <Transition name="say" mode="out-in">
      <div v-if="say" :key="say" class="bubble" role="status" aria-live="polite">
        <div class="bubble-main">{{ say }}</div>
        <div v-if="subsay" class="bubble-sub">{{ subsay }}</div>
      </div>
    </Transition>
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
  background: transparent;
  border: none;
  padding: 0;
  flex-shrink: 0;
  border-radius: 20px;
}

.mascot-btn.clickable:hover .mascot-img {
  transform: scale(1.06) rotate(-2deg);
}

.mascot-img {
  display: block;
  object-fit: contain;
  filter: drop-shadow(0 8px 14px rgba(27, 42, 74, 0.16));
  transition: transform 0.2s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.bubble {
  position: relative;
  flex: 1;
  padding: 14px 18px;
  border-radius: 18px;
  background: #ffffff;
  border: 2px solid #d7cfc2;
  color: var(--ink);
  box-shadow: 0 4px 16px -8px rgba(27, 42, 74, 0.22);
}

.mood-alert .bubble {
  background: #fff7f5;
  border-color: #e89b90;
}

.mood-working .bubble {
  background: #f5f9ff;
  border-color: #b7cbe6;
}

.bubble-main {
  font-size: 17px;
  font-weight: 800;
  line-height: 1.45;
  text-wrap: balance;
}

.bubble-sub {
  margin-top: 4px;
  font-size: 14px;
  color: var(--ink-muted);
  font-weight: 500;
}

/* Speech bubble tail pointing to Machibako */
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

.says-top .bubble::before {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -9px;
  width: 14px;
  height: 14px;
  background: inherit;
  border-right: 2px solid;
  border-bottom: 2px solid;
  border-color: inherit;
  transform: translateX(-50%) rotate(45deg);
  border-radius: 0 0 3px 0;
}

@media (prefers-reduced-motion: no-preference) {
  .mascot-img {
    animation: machibako-bob 3.2s ease-in-out infinite;
  }
  .say-enter-active {
    transition: opacity 0.22s ease, transform 0.32s cubic-bezier(0.3, 1.5, 0.5, 1);
  }
  .say-leave-active {
    transition: opacity 0.12s ease;
  }
  .say-enter-from {
    opacity: 0;
    transform: scale(0.92) translateY(4px);
  }
  .say-leave-to {
    opacity: 0;
  }
}

@keyframes machibako-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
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
}
</style>
