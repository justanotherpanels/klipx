let cleanup: AbortController | null = null;
let currentSlider: HTMLElement | null = null;

function initHeroSlider(): void {
  const slider = document.getElementById('hero-slider');
  if (!slider || slider === currentSlider) return;

  const slides = Array.from(slider.querySelectorAll<HTMLElement>('[data-hero-slide]'));
  if (slides.length === 0) return;

  cleanup?.abort();
  const controller = new AbortController();
  cleanup = controller;
  currentSlider = slider;
  const { signal } = controller;
  const dots = Array.from(document.querySelectorAll<HTMLElement>('[data-hero-dot]'));
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let current = -1;
  let rafId = 0;
  signal.addEventListener(
    'abort',
    () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      rafId = 0;
    },
    { once: true },
  );

  const setActive = (index: number): void => {
    if (index === current) return;
    current = index;
    dots.forEach((dot, dotIndex) => {
      const active = dotIndex === index;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-current', active ? 'true' : 'false');
    });
  };

  const updateFromScroll = (): void => {
    const sliderRect = slider.getBoundingClientRect();
    const center = sliderRect.left + sliderRect.width / 2;
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    slides.forEach((slide, index) => {
      const rect = slide.getBoundingClientRect();
      const distance = Math.abs(rect.left + rect.width / 2 - center);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    setActive(bestIndex);
  };

  slider.addEventListener(
    'scroll',
    () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateFromScroll();
      });
    },
    { passive: true, signal },
  );

  slider.addEventListener('scrollend', updateFromScroll, { signal });
  window.addEventListener('resize', updateFromScroll, { passive: true, signal });

  dots.forEach((dot, index) => {
    dot.addEventListener(
      'click',
      () => {
        const slide = slides[index];
        if (!slide) return;
        const sliderRect = slider.getBoundingClientRect();
        const slideRect = slide.getBoundingClientRect();
        const left =
          slideRect.left -
          sliderRect.left +
          slider.scrollLeft -
          (sliderRect.width - slideRect.width) / 2;
        setActive(index);
        slider.scrollTo({ left: Math.max(0, left), behavior: prefersReduced ? 'auto' : 'smooth' });
      },
      { signal },
    );
  });

  updateFromScroll();
}

document.addEventListener('astro:after-swap', initHeroSlider);
document.addEventListener('astro:page-load', initHeroSlider);
document.addEventListener('astro:before-swap', () => {
  cleanup?.abort();
  cleanup = null;
  currentSlider = null;
});
if (document.readyState === 'complete') initHeroSlider();

export {};
