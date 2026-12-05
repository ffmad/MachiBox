<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BrandMark from './components/BrandMark.vue';
import CivicIcon from './components/CivicIcon.vue';
import ClosingBand from './components/ClosingBand.vue';
import EmailVerifyForm from './components/EmailVerifyForm.vue';
import EssentialsRow from './components/EssentialsRow.vue';
import FaqSection from './components/FaqSection.vue';
import ForkStory from './components/ForkStory.vue';
import HeroScene from './components/HeroScene.vue';
import InstallPortal from './components/InstallPortal.vue';
import Phrases from './components/Phrases.vue';
import ThreeStepsStory from './components/ThreeStepsStory.vue';
import TryMachibako from './components/TryMachibako.vue';
import { copy as ALL_COPY } from './data/copy';

const LANG_KEY = 'machibox_landing_lang';
const savedLang = (() => {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === 'en' || v === 'ja' ? v : 'ja';
  } catch {
    return 'ja';
  }
})();

const lang = ref(savedLang);
const t = computed(() => ALL_COPY[lang.value]);

const verifiedEmail = ref('');
const tipIdx = ref(0);
const motionReady = ref(false);
const scrolled = ref(false);
const activeSection = ref('');

const currentTip = computed(() => {
  const lines = t.value.hero.machibakoLines;
  return lines[tipIdx.value % lines.length];
});

const machibakoSrc = computed(() => `/mascots/machibako-${currentTip.value.pose}.png`);

function toggleLang() {
  lang.value = lang.value === 'ja' ? 'en' : 'ja';
  try {
    localStorage.setItem(LANG_KEY, lang.value);
    localStorage.setItem('machibox_lang', lang.value);
  } catch {
    // ignore storage restriction
  }
}

function cycleMachibako() {
  tipIdx.value = (tipIdx.value + 1) % t.value.hero.machibakoLines.length;
}

function syncHeroTip(idx) {
  tipIdx.value = idx;
}

function handleVerified(email) {
  verifiedEmail.value = email;
}

function quickVerifyDemo() {
  verifiedEmail.value = 'sato@niseko.machibox.jp';
}

async function connectToNisekoStudio() {
  try {
    localStorage.setItem('machibox_lang', lang.value);
    await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sato@niseko.machibox.jp', pin: '8888' }),
    });
  } catch {}
  window.location.href = `/studio?lang=${lang.value}`;
}

function jumpToInstall() {
  const el = document.getElementById('install');
  if (!el) return;
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
}

watch(
  lang,
  (val) => {
    document.documentElement.lang = val;
    document.title = ALL_COPY[val].metaTitle;
  },
  { immediate: true }
);

const NAV_IDS = ['how', 'try', 'steps', 'install', 'faq'];
const onScroll = () => {
  scrolled.value = window.scrollY > 8;
  if (window.scrollY < 260) {
    activeSection.value = '';
    return;
  }
  const closingEl = document.querySelector('.closing');
  if (closingEl && closingEl.getBoundingClientRect().top < window.innerHeight * 0.48) {
    activeSection.value = '';
    return;
  }
  const anchorY = window.innerHeight * 0.36;
  let current = '';
  for (const id of NAV_IDS) {
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top <= anchorY) {
      current = id;
    }
  }
  activeSection.value = current;
};

onMounted(() => {
  requestAnimationFrame(() => {
    motionReady.value = true;
  });
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
});
</script>

<template>
  <div class="landing" :class="{ 'motion-ready': motionReady }" :data-lang="lang" :lang="lang">
    <a href="#main" class="skip-link">{{ t.skip }}</a>

    <header class="site-header" :class="{ 'is-scrolled': scrolled }">
      <div class="wrap header-row">
        <a href="#main" class="brand-link" :aria-label="t.home">
          <BrandMark :size="36" />
        </a>

        <nav class="header-nav" aria-label="Main navigation">
          <a
            v-for="id in NAV_IDS"
            :key="id"
            :href="`#${id}`"
            :class="{ on: activeSection === id }"
            :aria-current="activeSection === id ? 'location' : undefined"
          >
            {{ t.nav[id] }}
          </a>
        </nav>

        <div class="header-actions">
          <button type="button" class="lang-toggle" @click="toggleLang">
            <CivicIcon name="globe" :size="15" />
            <span class="lang-full">{{ t.langSwitch }}</span>
            <span class="lang-short">{{ lang === 'ja' ? 'EN' : 'JP' }}</span>
          </button>
          <button type="button" class="header-cta" @click="connectToNisekoStudio">
            <CivicIcon name="arrow-right" :size="15" />
            <span>{{ lang === 'ja' ? 'ニセコ町へ接続' : 'Connect to Niseko' }}</span>
          </button>
        </div>
      </div>
    </header>

    <main id="main" tabindex="-1">
      <section class="hero" aria-labelledby="hero-title">
        <div class="wrap hero-grid">
          <div class="hero-copy">
            <h1 id="hero-title"><Phrases :parts="t.hero.title" :lang="lang" accent /></h1>
            <p class="hero-lead">{{ t.hero.lead }}</p>

            <!-- Compact playful Machibako speech companion -->
            <div class="hero-machibako">
              <button
                type="button"
                class="machibako-btn"
                :aria-label="t.hero.machibakoLabel"
                :title="t.hero.machibakoLabel"
                @click="cycleMachibako"
              >
                <img :src="machibakoSrc" alt="Machibako" class="machibako-img" />
              </button>
              <button type="button" class="machibako-bubble" @click="cycleMachibako">
                <Transition name="say" mode="out-in">
                  <span :key="`${lang}-${tipIdx}`" class="bubble-text">{{ currentTip.text }}</span>
                </Transition>
              </button>
            </div>

            <div class="hero-form">
              <EmailVerifyForm
                id="verify-hero"
                :copy="t.hero"
                :lang="lang"
                :verified-email="verifiedEmail"
                @verified="handleVerified"
                @jump-install="jumpToInstall"
              />
            </div>
          </div>

          <div class="hero-visual">
            <HeroScene :copy="t.demo" :lang="lang" @mode-change="syncHeroTip" />
          </div>
        </div>
      </section>

      <ForkStory :copy="t.fork" :lang="lang" />
      <TryMachibako :copy="t.tryBox" :lang="lang" />
      <ThreeStepsStory :copy="t.steps" :lang="lang" />
      <EssentialsRow :copy="t.essentials" :lang="lang" />
      <InstallPortal
        :copy="t.install"
        :lang="lang"
        :verified-email="verifiedEmail"
        @quick-verify="quickVerifyDemo"
      />
      <FaqSection :copy="t.faq" :lang="lang" />
      <ClosingBand
        :copy="t.closing"
        :hero-copy="t.hero"
        :lang="lang"
        :verified-email="verifiedEmail"
        @verified="handleVerified"
        @jump-install="jumpToInstall"
      />
    </main>

    <footer class="site-footer">
      <div class="wrap footer-grid">
        <div class="footer-brand">
          <a href="#main" class="brand-link" :aria-label="t.home">
            <BrandMark :size="32" />
          </a>
          <p class="footer-promise">{{ t.footer.promise }}</p>
        </div>

        <nav class="footer-nav" aria-label="Footer navigation">
          <a v-for="id in NAV_IDS" :key="id" :href="`#${id}`">{{ t.nav[id] }}</a>
          <button type="button" class="footer-lang-btn" @click="toggleLang">{{ t.langSwitch }}</button>
        </nav>

        <div class="footer-legal">
          <p>{{ t.footer.disclaimer }}</p>
          <small>{{ t.footer.copyright }}</small>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  min-height: 100vh;
  padding-top: 72px;
  background: var(--page);
  color: var(--text);
  overflow-x: clip;
}

.landing section[id] {
  scroll-margin-top: 90px;
}

.skip-link {
  position: fixed;
  z-index: 100;
  top: -80px;
  left: 16px;
  padding: 12px 18px;
  border-radius: 10px;
  background: var(--surface);
  color: var(--brand);
  font-weight: 700;
}

.skip-link:focus {
  top: 12px;
}

/* Fixed Washi Glass Header (rock-solid on desktop & mobile scroll) */
.site-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  transition: background 200ms, box-shadow 200ms;
}

.site-header.is-scrolled {
  background: color-mix(in srgb, var(--page) 88%, transparent);
  -webkit-backdrop-filter: saturate(1.3) blur(14px);
  backdrop-filter: saturate(1.3) blur(14px);
  box-shadow: 0 1px 0 var(--border);
}

.header-row {
  min-height: 72px;
  display: flex;
  align-items: center;
  gap: 16px;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  flex: none;
}

.header-nav {
  display: flex;
  gap: 2px;
  margin-left: 10px;
}

.header-nav a {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 13px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-2);
  white-space: nowrap;
}

.header-nav a:hover {
  color: var(--brand);
}

.header-nav a.on {
  background: var(--brand-tint);
  color: var(--brand);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  flex: none;
}

.lang-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 13px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink-strong);
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
}

.lang-short {
  display: none;
}

.lang-toggle:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.header-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 16px;
  border: 0;
  cursor: pointer;
  border-radius: 999px;
  background: var(--ink-strong);
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
  transition: background 160ms;
}

.header-cta:hover {
  background: var(--brand);
}

/* Hero Section */
.hero {
  position: relative;
  isolation: isolate;
  padding: clamp(22px, 3.6vw, 48px) 0 clamp(28px, 4.5vw, 56px);
}

.hero::before {
  content: '';
  position: absolute;
  inset: -72px 0 0;
  z-index: -1;
  background:
    radial-gradient(42% 62% at 76% 42%, color-mix(in srgb, var(--brand) 14%, transparent), transparent 70%),
    radial-gradient(30% 40% at 92% 14%, color-mix(in srgb, var(--hinoki) 12%, transparent), transparent 70%),
    radial-gradient(32% 36% at 10% 6%, color-mix(in srgb, var(--brand) 7%, transparent), transparent 70%);
  pointer-events: none;
}

.hero-visual {
  position: relative;
  isolation: isolate;
}

.hero-visual::before {
  content: '';
  position: absolute;
  inset: 2% -4% 4% -4%;
  z-index: -1;
  background-image: radial-gradient(circle, color-mix(in srgb, var(--ink-strong) 15%, transparent) 1.1px, transparent 1.6px);
  background-size: 22px 22px;
  -webkit-mask-image: radial-gradient(closest-side, #000 35%, transparent);
  mask-image: radial-gradient(closest-side, #000 35%, transparent);
  pointer-events: none;
}

.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  align-items: center;
  gap: 36px;
}

.hero-copy {
  min-width: 0;
}

.hero h1 {
  font-size: clamp(34px, 3.85vw, 52px);
  line-height: 1.2;
  font-weight: 800;
  color: var(--ink-strong);
}

@media (min-width: 641px) {
  [data-lang='ja'] .hero h1 :deep(.phrase-cjk) {
    white-space: nowrap;
  }
}

[data-lang='en'] .hero h1 {
  font-size: clamp(34px, 3.9vw, 54px);
  line-height: 1.08;
  letter-spacing: -0.025em;
  text-wrap: balance;
}

.hero h1 :deep(.phrase-accent) {
  display: inline-block;
  padding-bottom: 0.05em;
  background: linear-gradient(96deg, var(--brand) 0%, #2a7f5d 68%, #1d5740 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero-lead {
  margin-top: 20px;
  max-width: 520px;
  font-size: clamp(16.5px, 1.4vw, 19px);
  line-height: 1.68;
  color: var(--text-2);
}

/* Compact playful Machibako bubble */
.hero-machibako {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 22px;
  max-width: 520px;
}

.machibako-btn {
  flex: none;
  padding: 0;
  border: 0;
  background: transparent;
  border-radius: 18px;
}

.machibako-img {
  width: 74px;
  height: 74px;
  object-fit: contain;
  filter: drop-shadow(0 8px 14px rgb(20 50 36 / 16%));
  transition: transform 220ms cubic-bezier(0.3, 1.5, 0.5, 1);
}

.machibako-btn:hover .machibako-img {
  transform: scale(1.06) translateY(-2px);
}

@media (prefers-reduced-motion: no-preference) {
  .machibako-img {
    animation: hero-bob 3.5s ease-in-out infinite;
  }
}

@keyframes hero-bob {
  50% {
    transform: translateY(-4px);
  }
}

.machibako-bubble {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: 0;
  padding: 11px 16px;
  border: 1px solid var(--brand-border);
  border-radius: 18px;
  background: var(--surface);
  box-shadow: var(--card-shadow);
  text-align: left;
}

.machibako-bubble::before {
  content: '';
  position: absolute;
  left: -6px;
  top: 50%;
  width: 11px;
  height: 11px;
  background: var(--surface);
  border-left: 1px solid var(--brand-border);
  border-bottom: 1px solid var(--brand-border);
  transform: translateY(-50%) rotate(45deg);
}

.bubble-text {
  font-size: 14px;
  font-weight: 700;
  line-height: 1.5;
  color: var(--ink-strong);
}

.say-enter-active {
  transition: opacity 180ms ease, transform 260ms cubic-bezier(0.3, 1.4, 0.5, 1);
}
.say-leave-active {
  transition: opacity 90ms ease;
}
.say-enter-from {
  opacity: 0;
  transform: translateY(3px) scale(0.96);
}
.say-leave-to {
  opacity: 0;
}

.hero-form {
  margin-top: 26px;
}

/* Footer */
.site-footer {
  padding: 36px 0 44px;
  border-top: 1px solid var(--border);
}

.footer-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px 36px;
  align-items: start;
}

.footer-promise {
  margin-top: 8px;
  font-size: 14px;
  color: var(--text-2);
}

.footer-nav {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px 10px;
}

.footer-nav a,
.footer-lang-btn {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 8px;
  border: 0;
  background: none;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.footer-nav a:hover,
.footer-lang-btn:hover {
  color: var(--brand);
}

.footer-legal {
  grid-column: 1 / -1;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 20px;
  font-size: 12px;
  color: var(--text-muted);
}

@media (max-width: 1023px) {
  .header-nav {
    display: none;
  }
  .hero-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 30px;
  }
  .hero-copy {
    max-width: 640px;
  }
}

@media (max-width: 640px) {
  .landing {
    padding-top: 64px;
  }
  .landing section[id] {
    scroll-margin-top: 76px;
  }
  .header-row {
    min-height: 64px;
    gap: 8px;
  }
  .lang-full {
    display: none;
  }
  .lang-short {
    display: inline;
  }
  .lang-toggle {
    padding: 0 11px;
    min-height: 38px;
  }
  .header-cta {
    padding: 0 13px;
    min-height: 38px;
    font-size: 13px;
  }
  .hero-grid {
    gap: 0;
  }
  .hero-copy {
    display: contents;
  }
  .hero-copy > h1 {
    order: 1;
    font-size: clamp(25px, 7vw, 34px);
  }
  .hero-lead {
    order: 2;
    margin-top: 12px;
    font-size: 15.5px;
  }
  .hero-form {
    order: 3;
    margin-top: 18px;
  }
  .hero-machibako {
    order: 4;
    gap: 10px;
    margin-top: 18px;
  }
  .hero-visual {
    order: 5;
    margin-top: 22px;
  }
  .machibako-img {
    width: 60px;
    height: 60px;
  }
  .footer-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .footer-nav {
    justify-content: flex-start;
    margin-left: -8px;
  }
}
</style>
