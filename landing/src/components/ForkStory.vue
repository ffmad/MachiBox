<script setup>
import { ref } from 'vue';
import { vReveal } from '../utils/motion';
import CivicIcon from './CivicIcon.vue';
import Phrases from './Phrases.vue';

defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
});

const stamped = ref(true);
</script>

<template>
  <section id="how" class="fork wrap" aria-labelledby="fork-title">
    <div v-reveal class="section-intro fork-intro">
      <div>
        <p class="eyebrow">{{ copy.eyebrow }}</p>
        <h2 id="fork-title"><Phrases :parts="copy.title" :lang="lang" /></h2>
      </div>
      <p class="section-lead">{{ copy.lead }}</p>
    </div>

    <div v-reveal class="fork-panel">
      <ul class="fork-sources">
        <li v-for="(src, index) in copy.sources" :key="index" :style="{ '--i': index }">
          <span class="source-icon">
            <CivicIcon :name="src.icon" :size="16" />
          </span>
          <span>{{ src.label }}</span>
        </li>
      </ul>

      <div class="fork-flow" aria-hidden="true">
        <svg class="fork-lines" viewBox="0 0 180 400" preserveAspectRatio="none">
          <path v-for="y in [65, 200, 335]" :key="y" :d="`M0 ${y} C 65 ${y}, 55 200, 90 200`" />
          <path
            v-for="(y, i) in [65, 200, 335]"
            :key="`pulse-${y}`"
            class="pulse"
            pathLength="100"
            :style="{ '--i': i }"
            :d="`M0 ${y} C 65 ${y}, 55 200, 90 200`"
          />
          <path class="out" d="M90 200 C 125 200, 118 100, 180 100" />
          <path class="out" d="M90 200 C 125 200, 118 300, 180 300" />
        </svg>

        <div class="fork-node">
          <img src="/mascots/machibako-working.png" alt="Machibako safety check" class="fork-mascot" />
          <span class="node-badge">
            <span>{{ copy.centerLine1 }}</span>
            <span>{{ copy.centerLine2 }}</span>
          </span>
        </div>
        <span class="fork-arrow"><CivicIcon name="chevron-down" :size="20" /></span>
      </div>

      <div class="fork-outcomes">
        <!-- Outcome 1: Staff Phone App -->
        <div class="outcome">
          <p class="outcome-label">
            <span>{{ copy.outcomes.pwa.tag }}</span>
            <CivicIcon name="chevron-right" :size="14" />
            <b>{{ copy.outcomes.pwa.title }}</b>
          </p>
          <p class="outcome-body">{{ copy.outcomes.pwa.body }}</p>
          <div class="mini-pwa-card">
            <img src="/app-icons/watering.png" alt="" class="mini-pwa-icon" />
            <div class="mini-pwa-copy">
              <small>{{ copy.outcomes.pwa.cardMeta }}</small>
              <b>{{ copy.outcomes.pwa.cardTitle }}</b>
            </div>
            <span class="offline-pill">
              <CivicIcon name="wifi-off" :size="12" />
              {{ copy.outcomes.pwa.offlineBadge }}
            </span>
          </div>
        </div>

        <!-- Outcome 2: Interactive 3-Slot Ringi & Kairan Gate -->
        <div class="outcome">
          <p class="outcome-label">
            <span>{{ copy.outcomes.ringi.tag }}</span>
            <CivicIcon name="chevron-right" :size="14" />
            <b>{{ copy.outcomes.ringi.title }}</b>
          </p>
          <p class="outcome-body">{{ copy.outcomes.ringi.body }}</p>
          <div class="ringi-row">
            <div class="ringi-grid">
              <div class="seal-col">
                <div class="seal-head">{{ copy.outcomes.ringi.draftLabel }}</div>
                <div class="seal-cell">
                  <div class="mini-seal aizome">
                    <span>{{ copy.outcomes.ringi.draftLabel }}</span>
                    <small>{{ copy.outcomes.ringi.draftBy }}</small>
                  </div>
                </div>
              </div>
              <div class="seal-col">
                <div class="seal-head">{{ copy.outcomes.ringi.qaLabel }}</div>
                <div class="seal-cell">
                  <div class="mini-seal cedar">
                    <span>{{ copy.outcomes.ringi.qaLabel }}</span>
                    <small>{{ copy.outcomes.ringi.qaBy }}</small>
                  </div>
                </div>
              </div>
              <div class="seal-col final">
                <div class="seal-head final-head">{{ copy.outcomes.ringi.approveLabel }}</div>
                <div class="seal-cell">
                  <Transition name="stamp-drop" mode="out-in">
                    <div v-if="stamped" key="stamped" class="hanko-seal">
                      <span class="seal-top">承認</span>
                      <span class="seal-date">2026.12</span>
                      <span class="seal-name">{{ copy.outcomes.ringi.approverName }}</span>
                    </div>
                    <div v-else key="empty" class="hanko-empty">
                      {{ copy.outcomes.ringi.pendingText }}
                    </div>
                  </Transition>
                </div>
              </div>
            </div>

            <div class="stamp-ctrl">
              <button type="button" class="stamp-toggle-btn" @click="stamped = !stamped">
                <CivicIcon name="stamp" :size="15" />
                <span>{{ stamped ? copy.outcomes.ringi.stampedBtn : copy.outcomes.ringi.stampBtn }}</span>
              </button>
              <small v-if="stamped" class="stamp-toast">
                <CivicIcon name="check" :size="13" />
                <span>{{ copy.outcomes.ringi.stampedToast }}</span>
              </small>
            </div>
          </div>
        </div>
      </div>
    </div>

    <p v-reveal class="fork-privacy">
      <CivicIcon name="shield" :size="17" />
      <span>{{ copy.privacyBar }}</span>
    </p>
  </section>
</template>

<style scoped>
.fork {
  padding-top: var(--section-space);
}

@media (min-width: 1024px) {
  .fork-intro {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.8fr);
    align-items: end;
    gap: 48px;
    max-width: none;
  }
  .fork-intro .section-lead {
    margin-top: 0;
    padding-bottom: 6px;
  }
  .fork-sources {
    align-self: stretch;
    grid-template-rows: repeat(3, minmax(0, 1fr));
    align-items: center;
    gap: 0;
  }
}

.fork-panel {
  display: grid;
  grid-template-columns: 270px 180px minmax(0, 1fr);
  align-items: center;
  margin-top: 40px;
  padding: 40px;
  border: 1px solid var(--border);
  border-radius: var(--r-sheet);
  background:
    radial-gradient(60% 80% at 62% 50%, color-mix(in srgb, var(--brand) 7%, transparent), transparent 70%),
    radial-gradient(40% 60% at 96% 4%, color-mix(in srgb, var(--hinoki) 7%, transparent), transparent 70%),
    var(--surface);
  box-shadow: var(--card-shadow);
}

.fork-sources {
  display: grid;
  gap: 12px;
  padding: 0;
  list-style: none;
}

.fork-sources li {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 6px 12px 6px 7px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--canvas);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink-strong);
}

.source-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: var(--brand-tint);
  color: var(--brand);
}

.fork-flow {
  position: relative;
  align-self: stretch;
  display: grid;
  place-items: center;
}

.fork-lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.fork-lines path {
  fill: none;
  stroke: var(--brand-border);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.fork-lines .pulse {
  stroke: var(--brand);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 14 100;
  stroke-dashoffset: 14;
  opacity: 0;
}

.fork-lines .out {
  stroke: var(--brand);
  stroke-dasharray: 5 6;
}

.fork-node {
  position: relative;
  z-index: 2;
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 10px 6px;
  border-radius: 22px;
  background: radial-gradient(closest-side, var(--surface) 78%, transparent 100%);
}

.fork-mascot {
  width: 92px;
  height: 92px;
  object-fit: contain;
  filter: drop-shadow(0 10px 14px rgb(20 50 36 / 16%));
}

.node-badge {
  display: grid;
  padding: 5px 12px;
  border-radius: 14px;
  background: var(--surface);
  border: 1.5px solid var(--brand-border);
  color: var(--brand);
  font-size: 10.5px;
  line-height: 1.3;
  text-align: center;
  font-weight: 800;
  white-space: nowrap;
  box-shadow: 0 0 0 4px var(--surface), 0 6px 14px -6px rgb(20 50 36 / 28%);
}

.fork-arrow {
  display: none;
}

.fork-outcomes {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.outcome {
  display: grid;
  gap: 8px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 22px;
  background: var(--canvas);
}

.outcome-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-size: 12.5px;
  color: var(--brand);
}

.outcome-label span {
  font-weight: 700;
}

.outcome-label b {
  font-size: 17px;
  color: var(--ink-strong);
}

.outcome-body {
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text-2);
}

.mini-pwa-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 4px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  box-shadow: var(--card-shadow);
}

.mini-pwa-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid rgb(0 0 0 / 6%);
  flex: none;
}

.mini-pwa-copy {
  flex: 1;
  min-width: 150px;
  display: grid;
}

.mini-pwa-copy small {
  font-size: 11px;
  font-weight: 600;
  color: var(--brand);
}

.mini-pwa-copy b {
  font-size: 14.5px;
  color: var(--ink-strong);
}

.offline-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--hinoki-tint);
  border: 1px solid var(--hinoki-border);
  color: #824b08;
  font-size: 11.5px;
  font-weight: 700;
}

.ringi-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  margin-top: 4px;
}

.ringi-grid {
  display: inline-grid;
  grid-template-columns: repeat(3, 84px);
  border: 1.5px solid #8a7f70;
  border-radius: 8px;
  background: #fffdf9;
  overflow: hidden;
}

.seal-col {
  display: flex;
  flex-direction: column;
  border-right: 1px solid #aba092;
}

.seal-col:last-child {
  border-right: none;
}

.seal-head {
  text-align: center;
  font-size: 10px;
  font-weight: 800;
  padding: 3px 2px;
  background: #f2ece1;
  border-bottom: 1px solid #aba092;
  color: #4b4338;
}

.final-head {
  background: var(--hanko-tint);
  color: var(--hanko);
}

.seal-cell {
  height: 76px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.mini-seal {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  border: 1.8px solid;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.1;
  transform: rotate(-4deg);
  font-weight: 800;
}

.mini-seal span {
  font-size: 10.5px;
}

.mini-seal small {
  font-size: 8.5px;
  margin-top: 1px;
}

.mini-seal.aizome {
  border-color: var(--aizome);
  color: var(--aizome);
  background: var(--aizome-tint);
}

.mini-seal.cedar {
  border-color: var(--brand);
  color: var(--brand);
  background: var(--brand-tint);
}

.hanko-empty {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  border: 1.5px dashed #c8beb0;
  display: grid;
  place-items: center;
  font-size: 10.5px;
  font-weight: 700;
  color: #968c7d;
}

.hanko-seal {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  border: 3px solid var(--hanko);
  color: var(--hanko);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.05;
  transform: rotate(-8deg);
  background: radial-gradient(circle, rgb(184 50 39 / 10%), rgb(184 50 39 / 2%) 70%);
  box-shadow: inset 0 0 0 1px rgb(184 50 39 / 30%);
}

.seal-top {
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 1.5px;
}

.seal-date {
  font-size: 8px;
  font-weight: 800;
  border-top: 1px solid var(--hanko);
  border-bottom: 1px solid var(--hanko);
  padding: 1px 2px;
  margin: 1px 0;
}

.seal-name {
  font-size: 8px;
  font-weight: 800;
}

.stamp-drop-enter-active {
  animation: stamp-slam 420ms cubic-bezier(0.22, 1.45, 0.36, 1) forwards;
}

@keyframes stamp-slam {
  0% {
    opacity: 0;
    transform: scale(2.1) rotate(-18deg);
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(-8deg);
  }
}

.stamp-ctrl {
  display: grid;
  gap: 6px;
  justify-items: start;
}

.stamp-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid var(--hanko-border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--hanko);
  font-size: 13px;
  font-weight: 700;
  transition: background 160ms, border-color 160ms;
}

.stamp-toggle-btn:hover {
  background: var(--hanko-tint);
  border-color: var(--hanko);
}

.stamp-toast {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--brand);
}

.fork-privacy {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 20px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-2);
}

.fork-privacy :deep(svg) {
  color: var(--brand);
}

@media (prefers-reduced-motion: no-preference) {
  .fork-panel.is-revealed .fork-lines .out {
    animation: flow 1.2s linear 400ms infinite;
  }
  .fork-panel.is-revealed .fork-lines .pulse {
    animation: pulse 3.4s cubic-bezier(0.45, 0, 0.25, 1) calc(0.8s + var(--i) * 0.68s) infinite;
  }
}

@keyframes pulse {
  0% {
    stroke-dashoffset: 14;
    opacity: 0;
  }
  8% {
    opacity: 1;
  }
  55% {
    stroke-dashoffset: -100;
    opacity: 1;
  }
  56%,
  100% {
    stroke-dashoffset: -100;
    opacity: 0;
  }
}

@keyframes flow {
  to {
    stroke-dashoffset: -22;
  }
}

@media (max-width: 1023px) {
  .fork-panel {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
    padding: 24px;
  }
  .fork-sources {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .fork-sources li {
    min-height: 40px;
    font-size: 13px;
  }
  .fork-lines {
    display: none;
  }
  .fork-flow {
    gap: 6px;
    padding: 4px 0;
  }
  .fork-arrow {
    display: block;
    color: var(--brand);
  }
}

@media (max-width: 640px) {
  .fork-panel {
    margin-top: 28px;
    padding: 16px;
    border-radius: 22px;
  }
  .outcome {
    padding: 14px;
  }
  .ringi-grid {
    grid-template-columns: repeat(3, 76px);
  }
  .fork-privacy {
    justify-content: flex-start;
    align-items: flex-start;
    font-size: 13px;
  }
}
</style>
