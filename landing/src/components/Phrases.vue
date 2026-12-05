<script setup>
import { computed } from 'vue';

const props = defineProps({
  parts: { type: Array, required: true },
  lang: { type: String, default: 'ja' },
  accent: { type: Boolean, default: false },
});

const phrased = computed(() => props.lang === 'ja');
const joiner = computed(() => (props.lang === 'ja' ? '' : ' '));

const hang = (part) => {
  if (/^[「『（【〈《]/.test(part)) return 'phrase-hang';
  if (/^[“‘"'«]/.test(part)) return 'phrase-hang-latin';
  return '';
};
</script>

<template>
  <template v-for="(part, index) in parts" :key="index"
    ><span
      class="phrase"
      :class="[
        { 'phrase-cjk': phrased, 'phrase-accent': accent && index === parts.length - 1 },
        index === 0 ? hang(part) : '',
      ]"
      >{{ part }}</span
    >{{ index < parts.length - 1 ? joiner : '' }}</template
  >
</template>

<style scoped>
.phrase-hang {
  margin-inline-start: -0.5em;
}
.phrase-hang-latin {
  margin-inline-start: -0.35em;
}
</style>
