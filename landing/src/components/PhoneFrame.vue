<script setup>
/** Drawn iPhone frame styled cleanly on warm washi stationery. Content area is 284x616 inside. */
</script>

<template>
  <div class="phone">
    <div class="screen">
      <div class="status" aria-hidden="true">
        <span class="clock tabular">9:41</span>
        <span class="island" />
        <span class="indicators">
          <svg width="16" height="10" viewBox="0 0 17 11">
            <rect x="0" y="7" width="3" height="4" rx="1" />
            <rect x="4.5" y="5" width="3" height="6" rx="1" />
            <rect x="9" y="2.5" width="3" height="8.5" rx="1" />
            <rect x="13.5" y="0" width="3" height="11" rx="1" />
          </svg>
          <svg width="14" height="10" viewBox="0 0 15 11">
            <path
              d="M7.5 2.2c2.1 0 4 .8 5.4 2.1l1.1-1.1A9.2 9.2 0 0 0 7.5.6 9.2 9.2 0 0 0 1 3.2l1.1 1.1a7.6 7.6 0 0 1 5.4-2.1Zm0 3.2c1.2 0 2.4.5 3.2 1.3l1.1-1.1a6.1 6.1 0 0 0-8.6 0l1.1 1.1c.8-.8 2-1.3 3.2-1.3Zm0 3.2a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z"
            />
          </svg>
          <svg width="23" height="11" viewBox="0 0 25 12">
            <rect x=".5" y=".5" width="21" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".4" />
            <rect x="2" y="2" width="16" height="8" rx="2" />
            <path d="M23 4v4c.8-.3 1.4-1.1 1.4-2S23.8 4.3 23 4Z" opacity=".45" />
          </svg>
        </span>
      </div>
      <slot />
      <span class="home-indicator" aria-hidden="true" />
    </div>
  </div>
</template>

<style scoped>
.phone {
  position: relative;
  width: 300px;
  height: 620px;
  padding: 8px;
  border-radius: 48px;
  background: linear-gradient(155deg, #2b3831, #131c18 48%, #202c26);
  box-shadow:
    inset 0 0 0 1.5px rgb(255 255 255 / 16%),
    0 2px 4px rgb(16 32 24 / 10%),
    0 28px 60px -22px rgb(20 50 36 / 34%),
    0 16px 34px -18px rgb(0 0 0 / 24%);
}

.screen {
  position: relative;
  height: 100%;
  overflow: hidden;
  border-radius: 40px;
  background: #f5f4ef;
  color: var(--text);
  isolation: isolate;
}

.status {
  position: relative;
  z-index: 5;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 20px 0 26px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-strong);
}

.island {
  position: absolute;
  top: 9px;
  left: 50%;
  width: 86px;
  height: 24px;
  border-radius: 20px;
  background: #101714;
  transform: translateX(-50%);
}

.indicators {
  display: flex;
  align-items: center;
  gap: 5px;
}

.indicators svg {
  fill: currentColor;
}

.home-indicator {
  position: absolute;
  z-index: 6;
  bottom: 7px;
  left: 50%;
  width: 100px;
  height: 4px;
  border-radius: 4px;
  background: var(--ink-strong);
  opacity: 0.45;
  transform: translateX(-50%);
}
</style>
