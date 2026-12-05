<script setup>
defineProps({
  size: { type: Number, default: 38 },
});
</script>

<template>
  <span class="brand-mark">
    <span
      class="brand-tile"
      :style="{ width: `${size}px`, height: `${size}px`, borderRadius: `${Math.round(size * 0.28)}px` }"
    >
      <img src="/mascots/machibako-happy.png" alt="MachiBox" class="brand-mascot" />
    </span>
    <span class="brand-wordmark" :style="{ fontSize: `${Math.round(size * 0.56)}px` }">
      <span class="wm-machi">Machi</span><span class="wm-box">Box</span>
    </span>
  </span>
</template>

<style scoped>
.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  white-space: nowrap;
}

.brand-tile {
  display: grid;
  place-items: center;
  flex: none;
  padding: 2px;
  background: linear-gradient(155deg, #f3faf5 0%, #dff0e5 100%);
  border: 1.5px solid var(--brand-border);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 92%),
    0 5px 12px -6px rgb(31 100 72 / 40%);
  overflow: hidden;
  transition: transform 220ms cubic-bezier(0.3, 1.5, 0.5, 1);
}

.brand-mark:hover .brand-tile {
  transform: translateY(-1px) rotate(-3deg) scale(1.03);
}

.brand-mascot {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.brand-wordmark {
  font-family: 'Nunito', 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', 'Yu Gothic', sans-serif;
  font-weight: 900;
  letter-spacing: -0.03em;
  line-height: 1;
  display: inline-flex;
  align-items: baseline;
}

.wm-machi {
  color: var(--ink-strong);
}

.wm-box {
  color: var(--brand);
}
</style>
