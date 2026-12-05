<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';

/**
 * Quiet, contextual floating Machibako companion (bottom-right).
 * Appears automatically once the clerk scrolls down or works inside
 * creation steps / Your Apps / Town & Staff so Machibako stays beside you
 * instead of staying stuck at the top of the page.
 */
const props = defineProps({
  pose: { type: String, default: 'happy' },
  say: { type: String, default: '' },
  lang: { type: String, default: 'ja' },
  alwaysShow: { type: Boolean, default: false },
});

const emit = defineEmits(['tap']);

const scrolledPastTop = ref(false);
const minimized = ref(false);

const POSE_SRC = {
  desk: '/mascots/machibako-desk.png',
  thinking: '/mascots/machibako-thinking.png',
  working: '/mascots/machibako-working.png',
  alert: '/mascots/machibako-alert.png',
  ready: '/mascots/machibako-ready.png',
  happy: '/mascots/machibako-happy.png',
};

const visible = computed(() => props.alwaysShow || scrolledPastTop.value);
const src = computed(() => POSE_SRC[props.pose] || POSE_SRC.happy);

function onScroll() {
  scrolledPastTop.value = window.scrollY > 190;
}

onMounted(() => {
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
});

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll);
});
</script>

<template>
  <Transition name="dock">
    <aside v-if="visible" class="floating-dock no-print" :class="{ minimized }">
      <Transition name="pop">
        <div v-if="!minimized && say" :key="say" class="dock-bubble" role="status" aria-live="polite">
          <p class="dock-text">{{ say }}</p>
          <button
            type="button"
            class="dock-close"
            :aria-label="lang === 'ja' ? '吹き出しをたたむ' : 'Collapse companion'"
            @click="minimized = true"
          >
            ×
          </button>
        </div>
      </Transition>

      <button
        type="button"
        class="dock-avatar-btn"
        :title="minimized
          ? (lang === 'ja' ? 'まちばこを開く' : 'Show Machibako')
          : (lang === 'ja' ? 'まちばこにひとこと聞く' : 'Ask Machibako')"
        @click="minimized ? (minimized = false) : emit('tap')"
      >
        <img :src="src" alt="Machibako companion" class="dock-avatar" />
      </button>
    </aside>
  </Transition>
</template>

<style scoped>
.floating-dock {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 35;
  display: flex;
  align-items: flex-end;
  gap: 10px;
  pointer-events: none;
}

.dock-bubble {
  pointer-events: auto;
  position: relative;
  max-width: 270px;
  padding: 10px 28px 10px 13px;
  border-radius: 16px;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  box-shadow: 0 4px 20px -6px rgb(20 35 28 / 22%);
}

.dock-bubble::after {
  content: '';
  position: absolute;
  right: -6px;
  bottom: 16px;
  width: 10px;
  height: 10px;
  background: var(--surface);
  border-right: 1px solid var(--border-strong);
  border-bottom: 1px solid var(--border-strong);
  transform: rotate(-45deg);
}

.dock-text {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.48;
  color: var(--text);
}

.dock-close {
  position: absolute;
  top: 4px;
  right: 6px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 16px;
  line-height: 1;
  padding: 2px 4px;
}

.dock-close:hover {
  color: var(--text);
}

.dock-avatar-btn {
  pointer-events: auto;
  width: 58px;
  height: 58px;
  padding: 4px;
  border-radius: 18px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  box-shadow: 0 6px 20px -8px rgb(20 35 28 / 28%);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s cubic-bezier(0.3, 1.5, 0.5, 1), border-color 0.16s ease;
}

.dock-avatar-btn:hover {
  transform: translateY(-2px) scale(1.04);
  border-color: var(--brand);
}

.dock-avatar {
  width: 48px;
  height: 48px;
  object-fit: contain;
}

.dock-enter-active,
.dock-leave-active {
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 0.8, 0.25, 1);
}

.dock-enter-from,
.dock-leave-to {
  opacity: 0;
  transform: translateY(14px);
}

.pop-enter-active,
.pop-leave-active {
  transition: opacity 0.18s ease, transform 0.22s ease;
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(4px) scale(0.96);
}

@media (max-width: 640px) {
  .floating-dock {
    right: 12px;
    bottom: 12px;
  }
  .dock-bubble {
    max-width: 215px;
  }
  .dock-avatar-btn {
    width: 50px;
    height: 50px;
  }
  .dock-avatar {
    width: 40px;
    height: 40px;
  }
}
</style>
