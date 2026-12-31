let cleanup: AbortController | null = null;
let currentOverlay: HTMLElement | null = null;
let requestController: AbortController | null = null;

function initSearchOverlay(): void {
  const overlay = document.getElementById('search-overlay');
  if (!overlay || overlay === currentOverlay) return;

  cleanup?.abort();
  const controller = new AbortController();
  cleanup = controller;
  currentOverlay = overlay;
  const { signal } = controller;

  const input = document.getElementById('global-search-input') as HTMLInputElement | null;
  const resultsEl = document.getElementById('global-search-results');
  const closeBtn = document.getElementById('close-search-btn');
  if (!input || !resultsEl) return;

  const tt = (key: string, vars?: Record<string, string | number>) =>
    window.__klipxT ? window.__klipxT(key, vars) : key;
  const escapeText = (value: string) => value.replace(/</g, '&lt;');
  const msg = (key: string, vars: Record<string, string | number> | undefined, cls: string) =>
    `<p class="py-10 text-center text-xs ${cls}">${escapeText(String(tt(key, vars)))}</p>`;
  const loadingMsg = (key: string) =>
    `<div class="flex items-center justify-center gap-2.5 py-10 text-xs text-zinc-400" role="status" aria-live="polite"><span class="klipx-inline-spinner text-violet-400" aria-hidden="true"></span><span>${escapeText(String(tt(key)))}</span></div>`;

  let timer: number | null = null;
  let focusTimer: number | null = null;
  signal.addEventListener(
    'abort',
    () => {
      if (timer !== null) window.clearTimeout(timer);
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      timer = null;
      focusTimer = null;
    },
    { once: true },
  );

  const openSearch = () => {
    overlay.removeAttribute('hidden');
    if (focusTimer !== null) window.clearTimeout(focusTimer);
    focusTimer = window.setTimeout(() => input.focus({ preventScroll: true }), 50);
  };

  const closeSearch = () => {
    overlay.setAttribute('hidden', '');
    input.blur();
  };

  document.querySelectorAll<HTMLElement>('[data-open-search]').forEach((btn) => {
    btn.addEventListener('click', openSearch, { signal });
  });

  closeBtn?.addEventListener('click', closeSearch, { signal });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && !overlay.hasAttribute('hidden')) closeSearch();
    },
    { signal },
  );

  input.addEventListener(
    'input',
    () => {
      if (timer !== null) window.clearTimeout(timer);
      requestController?.abort();
      const q = input.value.trim();
      if (!q) {
        resultsEl.setAttribute('aria-busy', 'false');
        resultsEl.innerHTML = msg('search.hint', undefined, 'text-zinc-500');
        return;
      }
      resultsEl.setAttribute('aria-busy', 'true');
      resultsEl.innerHTML = loadingMsg('search.searching');
      timer = window.setTimeout(async () => {
        const fetchController = new AbortController();
        requestController = fetchController;
        try {
          const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
            signal: fetchController.signal,
          });
          const data = await res.json();
          if (fetchController.signal.aborted) return;
          resultsEl.setAttribute('aria-busy', 'false');
          if (!data.results || data.results.length === 0) {
            resultsEl.innerHTML = msg('search.empty', undefined, 'text-zinc-500');
            return;
          }
          resultsEl.replaceChildren();
          const kindKeys: Record<string, string> = {
            shortDrama: 'media.shortDrama',
            series: 'media.series',
            movie: 'media.movie',
            live: 'kind.live',
          };
          data.results.forEach((item: { title: string; kind: string; cover: string | null; href: string }) => {
            const link = document.createElement('a');
            link.href = item.href;
            link.setAttribute('data-astro-reload', '');
            link.className =
              'flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2.5 transition hover:border-violet-500/60';

            if (item.cover) {
              const img = document.createElement('img');
              img.src = item.cover;
              img.alt = '';
              img.loading = 'lazy';
              img.decoding = 'async';
              img.className = 'h-12 w-9 shrink-0 rounded bg-zinc-800 object-cover';
              link.appendChild(img);
            } else {
              const placeholder = document.createElement('div');
              placeholder.className =
                'flex h-12 w-9 shrink-0 items-center justify-center rounded bg-zinc-800 text-[10px] text-zinc-500';
              placeholder.textContent = 'NO';
              link.appendChild(placeholder);
            }

            const text = document.createElement('div');
            text.className = 'min-w-0 flex-1';
            const title = document.createElement('p');
            title.className = 'truncate text-xs font-semibold text-white';
            title.textContent = item.title;
            const category = document.createElement('p');
            category.className = 'mt-0.5 text-[10px] font-medium text-violet-400';
            category.textContent = tt(kindKeys[item.kind] ?? 'media.shortDrama');
            text.append(title, category);
            link.appendChild(text);
            resultsEl.appendChild(link);
          });
        } catch {
          if (fetchController.signal.aborted) return;
          resultsEl.setAttribute('aria-busy', 'false');
          resultsEl.innerHTML = msg('search.error', undefined, 'text-red-400');
        }
      }, 250);
    },
    { signal },
  );
}

document.addEventListener('astro:after-swap', initSearchOverlay);
document.addEventListener('astro:page-load', initSearchOverlay);
document.addEventListener('astro:before-swap', () => {
  cleanup?.abort();
  cleanup = null;
  currentOverlay = null;
  requestController?.abort();
  requestController = null;
});
if (document.readyState === 'complete') initSearchOverlay();

export {};
