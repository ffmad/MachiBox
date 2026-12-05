<script setup>
import { vReveal } from '../utils/motion';
import CivicIcon from './CivicIcon.vue';
import Phrases from './Phrases.vue';

defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
});
</script>

<template>
  <section id="faq" class="faq wrap" aria-labelledby="faq-title">
    <div v-reveal class="section-intro faq-intro">
      <p class="eyebrow">{{ copy.eyebrow }}</p>
      <h2 id="faq-title"><Phrases :parts="copy.title" :lang="lang" /></h2>
      <a href="#install" class="faq-cta">
        <CivicIcon name="download" :size="16" />
        <span>{{ copy.contactLabel }}</span>
      </a>
      <img src="/mascots/machibako-thinking.png" alt="Machibako thinking" class="faq-mascot" />
    </div>

    <div v-reveal class="faq-list">
      <details v-for="(item, index) in copy.items" :key="index">
        <summary>
          <span>{{ item.question }}</span>
          <span class="faq-mark" aria-hidden="true">
            <CivicIcon name="plus" :size="16" />
          </span>
        </summary>
        <p>{{ item.answer }}</p>
      </details>
    </div>
  </section>
</template>

<style scoped>
.faq {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 48px;
  padding-top: var(--section-space);
}

.faq-intro {
  position: sticky;
  top: 100px;
  align-self: start;
}

.faq-cta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  margin-top: 22px;
  padding: 0 18px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink-strong);
  font-size: 14px;
  font-weight: 700;
  transition: border-color 180ms, color 180ms;
}

.faq-cta:hover {
  border-color: var(--brand);
  color: var(--brand);
}

.faq-mascot {
  width: 96px;
  height: 96px;
  object-fit: contain;
  margin-top: 26px;
  filter: drop-shadow(0 10px 16px rgb(20 50 36 / 16%));
}

.faq-list {
  display: grid;
  border-top: 1px solid var(--border);
  align-self: start;
}

.faq-list details {
  border-bottom: 1px solid var(--border);
}

.faq-list summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 68px;
  padding: 16px 4px;
  list-style: none;
  cursor: pointer;
  font-size: 16px;
  line-height: 1.5;
  font-weight: 700;
  color: var(--ink-strong);
}

.faq-list summary::-webkit-details-marker {
  display: none;
}

.faq-list summary:hover {
  color: var(--brand);
}

.faq-list summary:hover .faq-mark {
  background: var(--brand);
  color: #ffffff;
}

.faq-mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--brand-tint);
  color: var(--brand);
  transition: transform 220ms, background 180ms, color 180ms;
}

details[open] .faq-mark {
  transform: rotate(45deg);
}

.faq-list details > p {
  padding: 0 42px 22px 4px;
  font-size: 15.5px;
  line-height: 1.8;
  color: var(--text-2);
}

@media (max-width: 1023px) {
  .faq {
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
  }
  .faq-intro {
    position: relative;
    top: 0;
  }
  .faq-mascot {
    position: absolute;
    top: -14px;
    right: 0;
    width: 76px;
    height: 76px;
    margin-top: 0;
  }
}

@media (max-width: 640px) {
  .faq-mascot {
    display: none;
  }
  .faq-list summary {
    padding: 14px 2px;
    font-size: 15.5px;
  }
  .faq-list details > p {
    padding: 0 4px 18px;
    font-size: 14.5px;
  }
}
</style>
