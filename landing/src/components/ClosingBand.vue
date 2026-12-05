<script setup>
import { vReveal } from '../utils/motion';
import CivicIcon from './CivicIcon.vue';
import EmailVerifyForm from './EmailVerifyForm.vue';
import Phrases from './Phrases.vue';

defineProps({
  copy: { type: Object, required: true },
  heroCopy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
  verifiedEmail: { type: String, default: '' },
});

const emit = defineEmits(['verified', 'jumpInstall']);
</script>

<template>
  <section class="closing" aria-labelledby="closing-title">
    <div class="wrap">
      <div v-reveal class="closing-card">
        <div class="closing-float closing-float-left" aria-hidden="true">
          <div class="float-chip">
            <img src="/app-icons/watering.png" alt="" class="float-icon" />
            <div>
              <b>{{ copy.floatLeftTitle }}</b>
              <small>{{ copy.floatLeftMeta }}</small>
            </div>
          </div>
        </div>

        <div class="closing-float closing-float-right" aria-hidden="true">
          <div class="float-chip">
            <img src="/app-icons/evacuation.png" alt="" class="float-icon" />
            <div>
              <b>{{ copy.floatRightTitle }}</b>
              <small>{{ copy.floatRightMeta }}</small>
            </div>
          </div>
        </div>

        <div class="closing-mascot-wrap">
          <span class="closing-say">{{ copy.machibakoSay }}</span>
          <img src="/mascots/machibako-ready.png" alt="Machibako ready" class="closing-mascot" />
        </div>

        <p class="eyebrow eyebrow-light">{{ copy.eyebrow }}</p>
        <h2 id="closing-title"><Phrases :parts="copy.title" :lang="lang" /></h2>

        <div class="closing-form">
          <EmailVerifyForm
            id="verify-closing"
            :copy="heroCopy"
            :lang="lang"
            tone="band"
            :verified-email="verifiedEmail"
            @verified="emit('verified', $event)"
            @jump-install="emit('jumpInstall')"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.closing {
  padding: var(--section-space) 0 clamp(56px, 7vw, 96px);
}

.closing-card {
  position: relative;
  overflow: hidden;
  display: grid;
  justify-items: center;
  padding: clamp(48px, 6.5vw, 84px) clamp(20px, 5vw, 60px);
  border-radius: 32px;
  background:
    radial-gradient(45% 60% at 88% 0%, rgb(174 228 197 / 18%), transparent 70%),
    radial-gradient(44% 70% at 6% 100%, rgb(247 212 146 / 14%), transparent 70%),
    linear-gradient(165deg, #257353 0%, #1f6448 48%, #134431 100%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 22%),
    0 40px 80px -46px rgb(19 68 49 / 65%);
  color: #ffffff;
  text-align: center;
  isolation: isolate;
}

.closing-card::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background-image:
    linear-gradient(rgb(255 255 255 / 7%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(255 255 255 / 7%) 1px, transparent 1px);
  background-size: 52px 52px;
  background-position: center;
  -webkit-mask-image: radial-gradient(60% 70% at 50% 45%, #000, transparent);
  mask-image: radial-gradient(60% 70% at 50% 45%, #000, transparent);
  pointer-events: none;
}

.closing-float {
  position: absolute;
  display: none;
  width: 246px;
  pointer-events: none;
}

.closing-float-left {
  top: 32px;
  left: 28px;
  transform: rotate(-5deg);
}

.closing-float-right {
  right: 28px;
  top: 32px;
  transform: rotate(5deg);
}

@media (min-width: 1200px) {
  .closing-float {
    display: block;
  }
}

.float-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 18px;
  background: var(--surface);
  color: var(--ink-strong);
  text-align: left;
  box-shadow: 0 28px 54px -22px rgb(9 29 20 / 60%);
}

.float-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  flex: none;
  object-fit: cover;
  border: 1px solid rgb(0 0 0 / 6%);
}

.float-chip b {
  display: block;
  font-size: 13px;
  font-weight: 800;
}

.float-chip small {
  font-size: 11.5px;
  color: var(--text-2);
}

.closing-mascot-wrap {
  display: grid;
  justify-items: center;
  gap: 8px;
}

.closing-say {
  padding: 7px 14px;
  border-radius: 999px;
  background: rgb(255 255 255 / 94%);
  color: var(--ink-strong);
  font-size: 13px;
  font-weight: 800;
  box-shadow: 0 10px 24px -10px rgb(9 29 20 / 45%);
}

.closing-mascot {
  width: 104px;
  height: 104px;
  object-fit: contain;
  filter: drop-shadow(0 16px 24px rgb(9 29 20 / 42%));
}

.eyebrow-light {
  margin-top: 20px;
  color: rgb(255 255 255 / 92%);
}

.eyebrow-light::after {
  content: '';
  width: 20px;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
}

.closing-card h2 {
  font-size: clamp(28px, 4vw, 46px);
  line-height: 1.24;
  font-weight: 800;
  color: #ffffff;
  max-width: 720px;
  text-wrap: balance;
}

.closing-lead {
  margin-top: 16px;
  max-width: 580px;
  font-size: 17px;
  line-height: 1.72;
  color: rgb(255 255 255 / 92%);
}

.closing-form {
  width: 100%;
  margin-top: 28px;
}

.closing-jump {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 44px;
  margin-top: 16px;
  color: rgb(255 255 255 / 92%);
  font-size: 13.5px;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.closing-card :focus-visible {
  outline-color: #ffffff;
}
</style>
