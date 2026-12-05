<script setup>
import { vReveal } from '../utils/motion';
import Phrases from './Phrases.vue';

defineProps({
  copy: { type: Object, required: true },
  lang: { type: String, default: 'ja' },
});
</script>

<template>
  <section class="essentials wrap" aria-labelledby="essentials-title">
    <div v-reveal class="section-intro">
      <p class="eyebrow">{{ copy.eyebrow }}</p>
      <h2 id="essentials-title"><Phrases :parts="copy.title" :lang="lang" /></h2>
    </div>

    <div v-reveal class="tiles" :style="{ '--d': 1 }">
      <article v-for="(card, idx) in copy.cards" :key="idx" class="tile" :data-tone="card.tone">
        <div class="art" aria-hidden="true">
          <img :src="card.mascot" alt="" class="art-mascot" />
          <span class="art-badge">{{ card.artBadge }}</span>
        </div>

        <p class="tile-eyebrow">{{ card.eyebrow }}</p>
        <h3>{{ card.title }}</h3>
        <p class="tile-lead">{{ card.lead }}</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.essentials {
  padding-top: var(--section-space);
}

.tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
  margin-top: 36px;
}

.tile {
  --tint: var(--brand);
  --tint-ink: var(--brand);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 24px 22px 28px;
  border: 1px solid color-mix(in srgb, var(--tint) 18%, var(--border));
  border-radius: 26px;
  background: linear-gradient(170deg, color-mix(in srgb, var(--tint) 7%, var(--surface)), var(--surface) 54%);
  box-shadow: 0 26px 52px -44px color-mix(in srgb, var(--tint) 60%, transparent);
  transition: transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 280ms;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .tile:hover {
    transform: translateY(-4px);
    box-shadow: 0 34px 64px -42px color-mix(in srgb, var(--tint) 70%, transparent);
  }
}

.tile[data-tone='hinoki'] {
  --tint: var(--hinoki);
  --tint-ink: #8f4f07;
}

.tile[data-tone='aizome'] {
  --tint: var(--aizome);
  --tint-ink: var(--aizome);
}

.art {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 10px;
  min-height: 132px;
  margin-bottom: 6px;
}

.art-mascot {
  width: 80px;
  height: 80px;
  object-fit: contain;
  filter: drop-shadow(0 10px 14px color-mix(in srgb, var(--tint) 20%, transparent));
}

.art-badge {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid color-mix(in srgb, var(--tint) 24%, var(--border));
  color: var(--tint-ink);
  font-size: 12px;
  font-weight: 800;
}

.tile-eyebrow {
  font-size: 13px;
  font-weight: 800;
  color: var(--tint-ink);
}

.tile h3 {
  font-size: 19px;
  line-height: 1.4;
  font-weight: 800;
  color: var(--ink-strong);
}

.tile-lead {
  font-size: 14.5px;
  line-height: 1.72;
  color: var(--text-2);
}

@media (max-width: 960px) {
  .tiles {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .art {
    min-height: 110px;
  }
}
</style>
