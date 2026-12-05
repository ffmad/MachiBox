<script setup>
import { computed, nextTick, ref } from 'vue';
import CivicIcon from './CivicIcon.vue';

const props = defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
  id: { type: String, required: true },
  tone: { type: String, default: 'page' }, // 'page' | 'band'
  verifiedEmail: { type: String, default: '' },
});

const emit = defineEmits(['verified', 'jumpInstall']);

const email = ref('');
const code = ref('');
const step = ref('email'); // 'email' | 'code'
const errorMsg = ref('');
const codeFocus = ref(null);
const doneFocus = ref(null);

const DEMO_EMAIL = 'sato@niseko.machibox.jp';
const DEMO_CODE = '641205';
const connecting = ref(false);

const isVerified = computed(() => Boolean(props.verifiedEmail));

function validateEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val.trim());
}

async function submitEmail() {
  errorMsg.value = '';
  const trimmed = email.value.trim();
  if (!validateEmail(trimmed)) {
    errorMsg.value =
      props.lang === 'ja'
        ? '有効な自治体または業務メールアドレスを入力してください。'
        : 'Please enter a valid municipal or work email address.';
    return;
  }
  email.value = trimmed;
  step.value = 'code';
  await nextTick();
  codeFocus.value?.focus();
}

async function fillDemoEmail() {
  errorMsg.value = '';
  email.value = DEMO_EMAIL;
  step.value = 'code';
  await nextTick();
  codeFocus.value?.focus();
}

async function confirmCode() {
  errorMsg.value = '';
  const clean = code.value.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) {
    errorMsg.value =
      props.lang === 'ja'
        ? '6桁の確認コードを入力してください（体験コード: 641205）。'
        : 'Enter the 6-digit verification code (demo code: 641205).';
    return;
  }
  const targetEmail = email.value || DEMO_EMAIL;
  connecting.value = true;
  try {
    // Establish real Niseko Town Hall demo session cookie when connecting with Niseko demo account
    await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sato@niseko.machibox.jp', pin: '8888' }),
    }).catch(() => {});
  } finally {
    connecting.value = false;
  }
  emit('verified', targetEmail);
  try { localStorage.setItem('machibox_lang', props.lang); } catch {}
  window.location.href = `/studio?lang=${props.lang}`;
}

function autoFillCode() {
  code.value = DEMO_CODE;
  confirmCode();
}
</script>

<template>
  <div class="verify-wrap" :class="`tone-${tone}`">
    <div v-if="isVerified" ref="doneFocus" class="verify-done" role="status" tabindex="-1">
      <div class="done-badge">
        <CivicIcon name="check-circle" :size="20" />
        <div>
          <p class="done-title">{{ copy.verifiedTitle }}</p>
          <p class="done-email">{{ verifiedEmail }}</p>
        </div>
      </div>
      <a :href="`/studio?lang=${lang}`" class="done-cta">
        <span>{{ lang === 'ja' ? 'ニセコ町役場を開く' : 'Open Niseko Town Hall' }}</span>
        <CivicIcon name="arrow-right" :size="16" />
      </a>
    </div>

    <form v-else-if="step === 'email'" class="verify-form" novalidate @submit.prevent="submitEmail">
      <label :for="id" class="sr-only">{{ copy.formTitle }}</label>
      <div class="pill-row">
        <input
          :id="id"
          v-model="email"
          type="email"
          inputmode="email"
          autocomplete="email"
          autocapitalize="off"
          spellcheck="false"
          maxlength="254"
          :placeholder="copy.formPlaceholder"
          :aria-invalid="Boolean(errorMsg) || undefined"
          @input="errorMsg = ''"
        />
        <button type="submit" class="pill-submit">
          <CivicIcon name="mail" :size="17" />
          <span>{{ copy.formSubmit }}</span>
        </button>
      </div>
      <p v-if="errorMsg" class="verify-error" role="alert">
        <CivicIcon name="alert" :size="15" />
        <span>{{ errorMsg }}</span>
      </p>
      <div class="verify-note">
        <button type="button" class="demo-fill-btn" @click="fillDemoEmail">{{ copy.demoEmailBtn }}</button>
        <span class="note-sep" aria-hidden="true">·</span>
        <span>{{ copy.privacyNote }}</span>
      </div>
    </form>

    <form v-else class="verify-form" novalidate @submit.prevent="confirmCode">
      <p class="code-prompt">
        <span>{{ copy.codePrompt }}</span>
        <strong class="mono demo-code-pill">{{ DEMO_CODE }}</strong>
        <span class="sent-to mono">({{ email }})</span>
      </p>
      <div class="pill-row">
        <input
          :id="`${id}-code`"
          ref="codeFocus"
          v-model="code"
          type="text"
          inputmode="numeric"
          maxlength="6"
          class="mono code-input"
          :placeholder="copy.codePlaceholder"
          @input="errorMsg = ''"
        />
        <button type="submit" class="pill-submit">
          <CivicIcon name="check" :size="17" />
          <span>{{ copy.codeVerify }}</span>
        </button>
      </div>
      <div class="sub-actions">
        <button type="button" class="demo-fill-btn" @click="autoFillCode">
          {{ copy.codeAutoFill }} ({{ DEMO_CODE }})
        </button>
        <button type="button" class="demo-fill-btn muted" @click="step = 'email'">
          {{ lang === 'ja' ? 'メールアドレスを変更' : 'Change email' }}
        </button>
      </div>
      <p v-if="errorMsg" class="verify-error" role="alert">
        <CivicIcon name="alert" :size="15" />
        <span>{{ errorMsg }}</span>
      </p>
    </form>
  </div>
</template>

<style scoped>
.verify-wrap {
  --field: var(--surface);
  --field-ink: var(--text);
  --field-border: color-mix(in srgb, var(--border-strong) 85%, transparent);
  --field-muted: var(--text-muted);
  --field-shadow:
    0 1px 2px rgb(16 32 24 / 6%),
    0 20px 42px -26px rgb(16 32 24 / 36%);
  --ring: color-mix(in srgb, var(--brand) 20%, transparent);
  --action: var(--brand);
  --action-pressed: var(--brand-pressed);
  --action-ink: var(--on-brand);
  --note: var(--text-2);
  width: 100%;
  max-width: 560px;
}

.tone-band {
  --field: rgb(255 255 255 / 13%);
  --field-ink: #ffffff;
  --field-border: rgb(255 255 255 / 32%);
  --field-muted: rgb(255 255 255 / 78%);
  --field-shadow: inset 0 1px 0 rgb(255 255 255 / 14%), 0 24px 48px -32px rgb(0 0 0 / 50%);
  --ring: rgb(255 255 255 / 28%);
  --action: #ffffff;
  --action-pressed: #eaf4ee;
  --action-ink: #174f38;
  --note: rgb(255 255 255 / 86%);
  max-width: 580px;
  margin-inline: auto;
}

.pill-row {
  display: flex;
  gap: 6px;
  padding: 6px;
  border: 1px solid var(--field-border);
  border-radius: 999px;
  background: var(--field);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  box-shadow: var(--field-shadow);
  transition: border-color 180ms, box-shadow 180ms;
}

.pill-row:focus-within {
  border-color: color-mix(in srgb, var(--field-ink) 26%, var(--brand));
  box-shadow: 0 0 0 4px var(--ring), var(--field-shadow);
}

.tone-band .pill-row:focus-within {
  border-color: rgb(255 255 255 / 72%);
}

.pill-row input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 48px;
  padding: 0 12px 0 18px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--field-ink);
  font-size: 15.5px;
  outline: none;
}

.pill-row input::placeholder {
  color: var(--field-muted);
  opacity: 1;
}

.pill-submit {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 48px;
  padding: 0 20px;
  border: 0;
  border-radius: 999px;
  background: var(--action);
  color: var(--action-ink);
  font-size: 14.5px;
  font-weight: 700;
  white-space: nowrap;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 22%),
    0 8px 18px -10px color-mix(in srgb, var(--action) 75%, transparent);
  transition: background 180ms, transform 120ms;
}

.pill-submit:hover {
  background: var(--action-pressed);
}

.pill-submit:active {
  transform: scale(0.985);
}

.sub-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin-top: 10px;
}

.tone-band .sub-actions {
  justify-content: center;
}

.demo-fill-btn {
  padding: 4px 2px;
  border: 0;
  background: none;
  color: var(--brand);
  font-size: 13px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.tone-band .demo-fill-btn {
  color: #ffffff;
}

.demo-fill-btn.muted {
  color: var(--text-2);
}

.tone-band .demo-fill-btn.muted {
  color: rgb(255 255 255 / 80%);
}

.code-prompt {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--field-ink);
}

.tone-band .code-prompt {
  justify-content: center;
}

.demo-code-pill {
  padding: 2px 8px;
  border-radius: 8px;
  background: var(--brand-tint);
  color: var(--brand);
  border: 1px solid var(--brand-border);
}

.tone-band .demo-code-pill {
  background: rgb(255 255 255 / 20%);
  border-color: rgb(255 255 255 / 36%);
  color: #ffffff;
}

.sent-to {
  font-size: 12px;
  color: var(--note);
}

.code-input {
  letter-spacing: 0.16em;
  font-weight: 700;
}

.verify-error {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--hanko);
}

.tone-band .verify-error {
  justify-content: center;
  color: #ffe3df;
}

.verify-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--note);
}

.tone-band .verify-note {
  justify-content: center;
}

@media (max-width: 540px) {
  .note-sep {
    display: none;
  }
  .verify-note {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }
  .tone-band .verify-note {
    align-items: center;
  }
}

.verify-done {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  padding: 14px 16px;
  border: 1px solid var(--brand-border);
  border-radius: 20px;
  background: var(--brand-tint);
  color: var(--ink-strong);
}

.tone-band .verify-done {
  border-color: rgb(255 255 255 / 32%);
  background: rgb(255 255 255 / 16%);
  color: #ffffff;
  text-align: left;
  justify-content: space-between;
}

.done-badge {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--brand);
}

.tone-band .done-badge {
  color: #ffffff;
}

.done-title {
  font-size: 14.5px;
  font-weight: 800;
  color: var(--ink-strong);
}

.tone-band .done-title {
  color: #ffffff;
}

.done-email {
  font-size: 12.5px;
  color: var(--text-2);
}

.tone-band .done-email {
  color: rgb(255 255 255 / 88%);
}

.done-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 999px;
  background: var(--action);
  color: var(--action-ink);
  font-size: 14px;
  font-weight: 700;
}

.done-cta:hover {
  background: var(--action-pressed);
}

@media (max-width: 540px) {
  .pill-row {
    flex-direction: column;
    gap: 10px;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .pill-row:focus-within {
    box-shadow: none;
  }
  .pill-row input {
    min-height: 52px;
    border: 1px solid var(--field-border);
    background: var(--field);
    box-shadow: var(--field-shadow);
  }
  .pill-row input:focus {
    box-shadow: 0 0 0 4px var(--ring), var(--field-shadow);
  }
  .pill-submit {
    width: 100%;
    min-height: 52px;
  }
  .done-cta {
    width: 100%;
    justify-content: center;
  }
}
</style>
