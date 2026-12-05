<script setup>
import { computed } from 'vue';
/**
 * Authentic Japanese Vermilion Hanko Stamp (承認印) with spring-drop stamp animation!
 * Used on the Kairan / Ringi deploy gate ("We made bureaucracy's stamp the deploy gate").
 */
const props = defineProps({
  stamped: { type: Boolean, default: false },
  dateText: { type: String, default: '2026.12.05' },
  approver: { type: String, default: '町役場 課長' },
});

const shortApprover = computed(() =>
  String(props.approver || '課長')
    .replace(/[（(].*$/, '')
    .trim()
    .slice(0, 6)
);
</script>

<template>
  <div class="hanko-box" :class="{ stamped }">
    <div class="hanko-slot-label">決裁印 / Approval</div>
    <div class="hanko-circle-frame">
      <Transition name="stamp-drop">
        <div v-if="stamped" class="hanko-seal" aria-label="承認 Approved">
          <span class="seal-top">承認</span>
          <span class="seal-date">{{ dateText }}</span>
          <span class="seal-name">{{ shortApprover }}</span>
        </div>
        <div v-else class="hanko-empty">未押印</div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.hanko-box {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  border: 1.5px solid #8a7f70;
  border-radius: 8px;
  background: #fffdf9;
  width: 112px;
  overflow: hidden;
}

.hanko-slot-label {
  width: 100%;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 4px;
  background: #f2ece1;
  border-bottom: 1.5px solid #8a7f70;
  color: #4b4338;
}

.hanko-circle-frame {
  width: 96px;
  height: 96px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hanko-empty {
  font-size: 13px;
  color: #a99f91;
  font-weight: 700;
}

.hanko-seal {
  width: 82px;
  height: 82px;
  border-radius: 50%;
  border: 3.5px solid #c83e2b;
  color: #c83e2b;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.1;
  transform: rotate(-7deg);
  background: radial-gradient(circle, rgba(200, 62, 43, 0.08) 0%, rgba(200, 62, 43, 0.02) 70%);
  box-shadow: inset 0 0 0 1.5px rgba(200, 62, 43, 0.35);
}

.seal-top {
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 2px;
}

.seal-date {
  font-size: 10px;
  font-weight: 800;
  border-top: 1px solid #c83e2b;
  border-bottom: 1px solid #c83e2b;
  padding: 1px 4px;
  margin: 2px 0;
}

.seal-name {
  font-size: 10px;
  font-weight: 800;
}

.stamp-drop-enter-active {
  animation: stamp-slam 0.42s cubic-bezier(0.22, 1.4, 0.36, 1) forwards;
}

@keyframes stamp-slam {
  0% {
    opacity: 0;
    transform: scale(2.2) rotate(-18deg);
  }
  65% {
    opacity: 1;
    transform: scale(0.92) rotate(-5deg);
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(-7deg);
  }
}
</style>
