<script setup>
import { computed } from 'vue';

/**
 * Authentic 3-slot Japanese Municipal Ringi / Kairan Approval Seal Grid (回覧・決裁欄):
 *   1. 担当 (Drafter): Machibako AI (pre-stamped indigo)
 *   2. 検証 (Security QA): 4/4 GREEN probes (pre-stamped matcha green)
 *   3. 決裁 (Manager): Empty until the 50+ clerk slams the vermilion 承認 Hanko!
 */
const nowDateStr = (() => {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
})();

const props = defineProps({
  stamped: { type: Boolean, default: false },
  dateText: { type: String, default: '' },
  approver: { type: String, default: '佐藤 課長' },
  qaLabel: { type: String, default: '6/6合格' },
  compact: { type: Boolean, default: false },
});

const displayDate = computed(() => props.dateText || nowDateStr);

const shortApprover = computed(() =>
  String(props.approver || '課長')
    .replace(/[（(].*$/, '')
    .trim()
    .slice(0, 6)
);
</script>

<template>
  <div class="ringi-seal-grid" :class="{ compact }">
    <!-- Slot 1: Drafter (Machibako) -->
    <div class="seal-col">
      <div class="seal-head">起案 / Draft</div>
      <div class="seal-cell">
        <div class="mini-seal indigo">
          <span>起案</span>
          <small>まちばこ</small>
        </div>
      </div>
    </div>

    <!-- Slot 2: Automated Security / Shadow QA -->
    <div class="seal-col">
      <div class="seal-head">検証 / QA</div>
      <div class="seal-cell">
        <div class="mini-seal matcha">
          <span>検証済</span>
          <small>{{ qaLabel }}</small>
        </div>
      </div>
    </div>

    <!-- Slot 3: Human Manager Final Approval (承認) -->
    <div class="seal-col final">
      <div class="seal-head final-head">決裁 / Approve</div>
      <div class="seal-cell">
        <Transition name="stamp-drop">
          <div v-if="stamped" class="hanko-seal" aria-label="承認 Approved">
            <span class="seal-top">承認</span>
            <span class="seal-date">{{ displayDate }}</span>
            <span class="seal-name">{{ shortApprover }}</span>
          </div>
          <div v-else class="hanko-empty">未押印</div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ringi-seal-grid {
  display: inline-grid;
  grid-template-columns: repeat(3, 94px);
  border: 2px solid #7d7263;
  border-radius: 8px;
  background: #fffdf9;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(27, 42, 74, 0.08);
}

.ringi-seal-grid.compact {
  grid-template-columns: repeat(3, 90px);
}

.seal-col {
  display: flex;
  flex-direction: column;
  border-right: 1.5px solid #9d9282;
}

.seal-col:last-child {
  border-right: none;
}

.seal-head {
  text-align: center;
  font-size: 10.5px;
  font-weight: 800;
  padding: 4px 2px;
  background: #f2ece1;
  border-bottom: 1.5px solid #9d9282;
  color: #4b4338;
  white-space: nowrap;
}

.final-head {
  background: #fdece9;
  color: #8f2214;
}

.seal-cell {
  height: 88px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.mini-seal {
  width: 62px;
  height: 62px;
  border-radius: 50%;
  border: 2px solid;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.15;
  transform: rotate(-4deg);
  font-weight: 800;
}

.mini-seal span {
  font-size: 13px;
}

.mini-seal small {
  font-size: 9.5px;
  margin-top: 2px;
}

.mini-seal.indigo {
  border-color: #2b4578;
  color: #2b4578;
  background: rgba(43, 69, 120, 0.05);
}

.mini-seal.matcha {
  border-color: #1d6f42;
  color: #1d6f42;
  background: rgba(29, 111, 66, 0.06);
}

.hanko-empty {
  font-size: 12.5px;
  color: #a99f91;
  font-weight: 800;
  border: 1.5px dashed #cfc5b6;
  width: 66px;
  height: 66px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hanko-seal {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  border: 3.5px solid #c83e2b;
  color: #c83e2b;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.08;
  transform: rotate(-8deg);
  background: radial-gradient(circle, rgba(200, 62, 43, 0.1) 0%, rgba(200, 62, 43, 0.02) 70%);
  box-shadow: inset 0 0 0 1.5px rgba(200, 62, 43, 0.35);
}

.seal-top {
  font-size: 19px;
  font-weight: 900;
  letter-spacing: 2px;
}

.seal-date {
  font-size: 9.5px;
  font-weight: 800;
  border-top: 1px solid #c83e2b;
  border-bottom: 1px solid #c83e2b;
  padding: 1px 3px;
  margin: 2px 0;
}

.seal-name {
  font-size: 9.5px;
  font-weight: 800;
}

.stamp-drop-enter-active {
  animation: stamp-slam 0.46s cubic-bezier(0.22, 1.45, 0.36, 1) forwards;
}

@keyframes stamp-slam {
  0% {
    opacity: 0;
    transform: scale(2.35) rotate(-20deg);
  }
  60% {
    opacity: 1;
    transform: scale(0.9) rotate(-5deg);
    box-shadow: 0 0 0 10px rgba(200, 62, 43, 0.18), inset 0 0 0 1.5px rgba(200, 62, 43, 0.35);
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(-8deg);
    box-shadow: 0 0 0 0 rgba(200, 62, 43, 0), inset 0 0 0 1.5px rgba(200, 62, 43, 0.35);
  }
}
</style>
