import { onBeforeUnmount, onMounted, ref } from 'vue';

export function useReducedMotion() {
  const reduced = ref(false);
  let media;
  const update = () => {
    reduced.value = !!media?.matches;
  };
  onMounted(() => {
    media = window.matchMedia('(prefers-reduced-motion: reduce)');
    update();
    media.addEventListener('change', update);
  });
  onBeforeUnmount(() => media?.removeEventListener('change', update));
  return reduced;
}

export function useActive(target, rootMargin = '0px') {
  const active = ref(false);
  let seen = false;
  let observer;
  const update = () => {
    active.value = seen && document.visibilityState === 'visible';
  };
  onMounted(() => {
    if (!('IntersectionObserver' in window) || !target.value) {
      seen = true;
      return update();
    }
    observer = new IntersectionObserver(
      (entries) => {
        seen = entries.some((entry) => entry.isIntersecting);
        update();
      },
      { rootMargin }
    );
    observer.observe(target.value);
    document.addEventListener('visibilitychange', update);
  });
  onBeforeUnmount(() => {
    observer?.disconnect();
    document.removeEventListener('visibilitychange', update);
  });
  return active;
}

let revealObserver;
function getRevealObserver() {
  if (!revealObserver && 'IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver?.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.04 }
    );
  }
  return revealObserver;
}

export const vReveal = {
  mounted(element) {
    element.classList.add('reveal');
    const observer = getRevealObserver();
    if (observer) observer.observe(element);
    else element.classList.add('is-revealed');
  },
  beforeUnmount(element) {
    revealObserver?.unobserve(element);
  },
};
