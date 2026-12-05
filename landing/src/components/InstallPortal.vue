<script setup>
import { computed, onMounted, ref } from 'vue';
import { vReveal } from '../utils/motion';
import CivicIcon from './CivicIcon.vue';
import Phrases from './Phrases.vue';

const props = defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
  verifiedEmail: { type: String, default: '' },
});

const emit = defineEmits(['quickVerify']);

const selectedOs = ref('windows');
const showGuide = ref(false);
const copiedKey = ref('');

onMounted(() => {
  const ua = `${navigator.platform || ''} ${navigator.userAgent || ''}`.toLowerCase();
  if (ua.includes('mac')) selectedOs.value = 'mac';
  else if (ua.includes('linux')) selectedOs.value = 'linux';
  else selectedOs.value = 'windows';
});

const currentPlatform = computed(
  () => props.copy.platforms.find((p) => p.id === selectedOs.value) || props.copy.platforms[0]
);

const statusBanner = computed(() => {
  if (!props.verifiedEmail) return props.copy.gateLocked;
  return props.copy.gateVerified
    .replace('{email}', props.verifiedEmail)
    .replace('{os}', currentPlatform.value.label);
});

const primaryBtnLabel = computed(() => {
  if (!props.verifiedEmail) return props.copy.downloadLockedBtn;
  return props.copy.downloadBtn.replace('{os}', currentPlatform.value.short);
});

const guideLeadText = computed(() =>
  props.copy.modalLead.replace('{email}', props.verifiedEmail || 'tanaka@town.sakuragawa.lg.jp')
);

function handlePrimaryDownload() {
  if (!props.verifiedEmail) {
    emit('quickVerify');
  }
  showGuide.value = true;
}

async function copyText(key, value) {
  try {
    await navigator.clipboard.writeText(value);
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 2000);
  } catch {
    copiedKey.value = '';
  }
}
</script>

<template>
  <section id="install" class="install-sec wrap" aria-labelledby="install-title">
    <div v-reveal class="section-intro">
      <p class="eyebrow">{{ copy.eyebrow }}</p>
      <h2 id="install-title"><Phrases :parts="copy.title" :lang="lang" /></h2>
      <p class="section-lead">{{ copy.lead }}</p>
    </div>

    <div v-reveal class="portal-card">
      <!-- Compact verified badge only once verified -->
      <div v-if="verifiedEmail" class="gate-banner verified">
        <div class="gate-msg">
          <CivicIcon name="check-circle" :size="17" />
          <span>{{ copy.gateVerified.replace('{email}', verifiedEmail) }}</span>
        </div>
      </div>

      <!-- Everyday OS Tabs: Windows / Mac / Linux -->
      <div class="os-tabs" role="tablist" :aria-label="copy.eyebrow">
        <button
          v-for="plat in copy.platforms"
          :key="plat.id"
          type="button"
          role="tab"
          :aria-selected="selectedOs === plat.id"
          class="os-tab"
          :class="{ active: selectedOs === plat.id }"
          @click="selectedOs = plat.id"
        >
          <CivicIcon name="laptop" :size="18" />
          <span class="os-tab-text">
            <b>{{ plat.label }}</b>
            <small>{{ plat.sub }}</small>
          </span>
        </button>
      </div>

      <!-- Friendly Desktop App Installer Card (Zero developer filenames or CLI!) -->
      <div class="installer-hero">
        <div class="installer-left">
          <div class="installer-icon-box">
            <img src="/mascots/machibako-ready.png" alt="MachiBox Installer" />
          </div>
          <div class="installer-meta">
            <h3>{{ currentPlatform.packTitle }}</h3>
            <p>{{ currentPlatform.packMeta }}</p>
          </div>
        </div>

        <button type="button" class="download-btn" @click="handlePrimaryDownload">
          <CivicIcon name="download" :size="18" />
          <span>{{ primaryBtnLabel }}</span>
        </button>
      </div>

      <!-- 100% Human Zero-Code Guided Onboarding Panel -->
      <div v-if="showGuide" class="guide-box" role="region" :aria-label="copy.modalTitle.replace('{os}', currentPlatform.short)">
        <div class="guide-head">
          <h4>{{ copy.modalTitle.replace('{os}', currentPlatform.short) }}</h4>
          <button type="button" class="guide-close" @click="showGuide = false">{{ copy.modalClose }}</button>
        </div>
        <p class="guide-lead">{{ guideLeadText }}</p>
        <ol class="guide-steps">
          <li v-for="(step, i) in copy.modalSteps" :key="i">
            <span class="guide-num tabular">{{ i + 1 }}</span>
            <span>{{ step }}</span>
          </li>
        </ol>
        <p class="guide-note">{{ copy.modalNote }}</p>
      </div>

      <!-- Friendly 3-Step Visual "After Download" Strip -->
      <div class="after-grid">
        <div v-for="(step, idx) in copy.afterInstallSteps" :key="idx" class="after-card">
          <span class="after-num tabular">{{ idx + 1 }}</span>
          <div>
            <b>{{ step.title }}</b>
            <p>{{ step.body }}</p>
          </div>
        </div>
      </div>

      <!-- Discreet optional drawer strictly for IT staff / developers -->
      <details class="it-drawer">
        <summary>
          <CivicIcon name="terminal" :size="15" />
          <span>{{ copy.itSummary }}</span>
        </summary>
        <div class="it-body">
          <div class="it-cmd-list">
            <div class="it-cmd-item">
              <small>{{ currentPlatform.cliLabel }}</small>
              <div class="it-cmd-row">
                <code class="mono">{{ currentPlatform.cliCmd }}</code>
                <button type="button" class="mini-copy" @click="copyText('cli', currentPlatform.cliCmd)">
                  <CivicIcon :name="copiedKey === 'cli' ? 'check' : 'copy'" :size="14" />
                  <span>{{ copiedKey === 'cli' ? copy.copiedBtn : copy.copyBtn }}</span>
                </button>
              </div>
            </div>
            <div class="it-cmd-item">
              <small>{{ lang === 'ja' ? 'ローカルプロジェクトから起動' : 'Run from local project folder' }}</small>
              <div class="it-cmd-row">
                <code class="mono">{{ copy.sourceCmd }}</code>
                <button type="button" class="mini-copy" @click="copyText('src', copy.sourceCmd)">
                  <CivicIcon :name="copiedKey === 'src' ? 'check' : 'copy'" :size="14" />
                  <span>{{ copiedKey === 'src' ? copy.copiedBtn : copy.copyBtn }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </details>
    </div>
  </section>
</template>

<style scoped>
.install-sec {
  padding-top: var(--section-space);
}

.portal-card {
  margin-top: 36px;
  padding: 28px;
  border: 1px solid var(--border);
  border-radius: var(--r-sheet);
  background: var(--surface);
  box-shadow: var(--card-shadow);
  display: grid;
  gap: 20px;
}

.gate-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--canvas);
  font-size: 14px;
  font-weight: 600;
  color: var(--text-2);
}

.gate-banner.verified {
  background: var(--brand-tint);
  border-color: var(--brand-border);
  color: var(--brand);
}

.gate-msg {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  flex: 1 1 320px;
}

.gate-msg :deep(svg) {
  margin-top: 2px;
}

.gate-preview-btn {
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid var(--brand-border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--brand);
  font-size: 13px;
  font-weight: 700;
}

.gate-preview-btn:hover {
  background: var(--brand-tint);
}

.os-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.os-tab {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 62px;
  padding: 10px 15px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--canvas);
  color: var(--text);
  text-align: left;
  transition: border-color 160ms, background 160ms;
}

.os-tab:hover {
  border-color: var(--brand-border);
}

.os-tab.active {
  border-color: var(--brand);
  background: var(--brand-tint);
  color: var(--ink-strong);
  box-shadow: inset 0 0 0 1px var(--brand);
}

.os-tab.active :deep(svg) {
  color: var(--brand);
}

.os-tab-text {
  min-width: 0;
  display: grid;
}

.os-tab-text b {
  font-size: 14px;
  font-weight: 800;
  line-height: 1.3;
}

.os-tab-text small {
  font-size: 12px;
  color: var(--text-2);
}

.installer-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 22px;
  border: 1px solid var(--brand-border);
  border-radius: 22px;
  background: linear-gradient(155deg, var(--brand-tint) 0%, var(--canvas) 75%);
}

.installer-left {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.installer-icon-box {
  width: 68px;
  height: 68px;
  flex: none;
  border-radius: 18px;
  background: var(--surface);
  border: 1px solid var(--brand-border);
  padding: 6px;
  box-shadow: var(--card-shadow);
}

.installer-icon-box img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.installer-meta {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.rec-badge {
  width: fit-content;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--brand-border);
  color: var(--brand);
  font-size: 11.5px;
  font-weight: 800;
}

.installer-meta h3 {
  font-size: 18px;
  font-weight: 800;
  color: var(--ink-strong);
}

.installer-meta p {
  font-size: 13.5px;
  color: var(--text-2);
}

.download-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 52px;
  padding: 0 24px;
  border: 0;
  border-radius: 999px;
  background: var(--brand);
  color: #ffffff;
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
  box-shadow: 0 12px 24px -12px rgb(31 100 72 / 65%);
  transition: background 160ms, transform 120ms;
}

.download-btn:hover {
  background: var(--brand-pressed);
}

.download-btn:active {
  transform: scale(0.985);
}

.guide-box {
  display: grid;
  gap: 12px;
  padding: 20px;
  border: 1.5px solid var(--brand-border);
  border-radius: 20px;
  background: var(--canvas);
}

.guide-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.guide-head h4 {
  font-size: 16px;
  font-weight: 800;
  color: var(--ink-strong);
}

.guide-close {
  flex: none;
  white-space: nowrap;
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--surface);
  font-size: 13px;
  font-weight: 700;
  color: var(--text-2);
}

.guide-lead {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-strong);
}

.guide-steps {
  display: grid;
  gap: 8px;
  padding: 0;
  list-style: none;
}

.guide-steps li {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  font-size: 14px;
  color: var(--text);
}

.guide-num {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--brand);
  color: #ffffff;
  display: grid;
  place-items: center;
  flex: none;
  font-size: 11.5px;
  font-weight: 800;
  margin-top: 2px;
}

.guide-note {
  font-size: 12.5px;
  color: var(--text-2);
  padding-top: 8px;
  border-top: 1px dashed var(--border-strong);
}

.it-cmd-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  font-size: 12.5px;
  color: var(--ink-strong);
}

.it-cmd-row code {
  word-break: break-all;
  flex: 1 1 240px;
}

.mini-copy {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--canvas);
  color: var(--ink-strong);
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
}

.mini-copy:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.after-block {
  display: grid;
  gap: 12px;
}

.after-title {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--ink-strong);
}

.after-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.after-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--canvas);
}

.after-num {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--brand-tint);
  border: 1px solid var(--brand-border);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex: none;
  font-size: 12px;
  font-weight: 800;
}

.after-card b {
  display: block;
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-strong);
}

.after-card p {
  margin-top: 3px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-2);
}

.specs-note {
  font-size: 13px;
  color: var(--text-2);
}

.it-drawer {
  border-top: 1px solid var(--border);
  padding-top: 14px;
}

.it-drawer summary {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  list-style: none;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-muted);
}

.it-drawer summary::-webkit-details-marker {
  display: none;
}

.it-drawer summary:hover {
  color: var(--brand);
}

.it-body {
  margin-top: 12px;
  display: grid;
  gap: 10px;
}

.it-lead {
  font-size: 13px;
  color: var(--text-2);
}

.it-cmd-list {
  display: grid;
  gap: 10px;
}

.it-cmd-item {
  display: grid;
  gap: 5px;
}

.it-cmd-item small {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-2);
}

@media (max-width: 900px) {
  .os-tabs,
  .after-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .portal-card {
    padding: 16px;
    border-radius: 22px;
  }
  .installer-hero {
    padding: 16px;
  }
  .download-btn {
    width: 100%;
    white-space: normal;
  }
}
</style>
