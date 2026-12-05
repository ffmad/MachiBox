<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import StudioApp from './views/StudioApp.vue';
import MunicipalPwaApp from './views/MunicipalPwaApp.vue';

const currentPath = ref(window.location.pathname);

function getAppSlug(p) {
  const m = p.match(/^\/a\/([a-z0-9-]+)\/?$/);
  return m ? m[1] : null;
}

function onPopState() {
  currentPath.value = window.location.pathname;
}

onMounted(() => window.addEventListener('popstate', onPopState));
onUnmounted(() => window.removeEventListener('popstate', onPopState));
</script>

<template>
  <MunicipalPwaApp v-if="getAppSlug(currentPath)" :slug="getAppSlug(currentPath)" />
  <StudioApp v-else />
</template>
