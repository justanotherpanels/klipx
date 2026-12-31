let currentObserver: IntersectionObserver | null = null;
let currentGrid: HTMLElement | null = null;
let requestController: AbortController | null = null;

function createDramaCard(
  drama: {
    uuid: string;
    title: string;
    cover_url: string | null;
    _count: { episodes: number };
  },
  tt: (key: string, vars?: Record<string, string | number>) => string,
): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = `/short/play?drama=${drama.uuid}`;
  link.setAttribute('data-astro-reload', '');
  link.className =
    'group relative overflow-hidden rounded-xl border border-white/10 bg-zinc-900 transition hover:border-violet-500/60';

  const coverWrap = document.createElement('div');
  coverWrap.className = 'relative aspect-[3/4] w-full overflow-hidden bg-zinc-800';

  if (drama.cover_url) {
    const img = document.createElement('img');
    img.src = drama.cover_url;
    img.alt = drama.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.className = 'h-full w-full object-cover transition duration-300 group-hover:scale-105';
    coverWrap.appendChild(img);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className =
      'flex h-full w-full items-center justify-center text-[11px] font-medium text-zinc-500';
    placeholder.textContent = tt('common.noPoster');
    coverWrap.appendChild(placeholder);
  }

  const gradient = document.createElement('div');
  gradient.className =
    'pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent';
  coverWrap.appendChild(gradient);

  const badge = document.createElement('span');
  badge.className =
    'absolute top-1.5 end-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-sm';
  badge.textContent = tt('short.episodesCount', { count: drama._count.episodes });
  coverWrap.appendChild(badge);

  const footer = document.createElement('div');
  footer.className = 'absolute inset-x-0 bottom-0 p-2';
  const title = document.createElement('h3');
  title.className = 'line-clamp-2 text-[11px] font-semibold leading-snug text-white';
  title.textContent = drama.title;
  footer.appendChild(title);
  coverWrap.appendChild(footer);
  link.appendChild(coverWrap);

  return link;
}

function initShortGrid(): void {
  const grid = document.getElementById('short-grid');
  const sentinel = document.getElementById('short-sentinel');
  const sentinelSpinner = document.querySelector<HTMLElement>('[data-short-sentinel-spinner]');
  if (!grid || !sentinel || grid === currentGrid) return;

  currentObserver?.disconnect();
  currentObserver = null;
  currentGrid = grid;

  const tt = (key: string, vars?: Record<string, string | number>) =>
    window.__klipxT ? window.__klipxT(key, vars) : key;
  let loading = false;
  let page = Number(sentinel.dataset.page || '1');
  let hasMore = sentinel.dataset.hasMore === '1';
  const tab = sentinel.dataset.tab || 'new-post';
  const cat = sentinel.dataset.cat || '';

  const loadMore = async () => {
    if (loading || !hasMore) return;
    loading = true;
    sentinel.setAttribute('aria-busy', 'true');
    sentinelSpinner?.classList.remove('hidden');
    requestController?.abort();
    const controller = new AbortController();
    requestController = controller;
    try {
      const params = new URLSearchParams({
        tab,
        page: String(page + 1),
        limit: '9',
      });
      if (cat) params.set('cat', cat);
      const res = await fetch(`/api/short-dramas?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Failed');
      const data = await res.json();
      if (controller.signal.aborted || !grid.isConnected) return;
      data.dramas.forEach((drama: Parameters<typeof createDramaCard>[0]) => {
        grid.appendChild(createDramaCard(drama, tt));
      });
      page += 1;
      hasMore = Boolean(data.hasMore);
      if (!hasMore) sentinel.textContent = '';
    } catch {
      if (!controller.signal.aborted) sentinel.textContent = '';
    } finally {
      loading = false;
      sentinel.setAttribute('aria-busy', 'false');
      sentinelSpinner?.classList.add('hidden');
    }
  };

  if (hasMore && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(sentinel);
    currentObserver = observer;
  }
}

document.addEventListener('astro:after-swap', initShortGrid);
document.addEventListener('astro:page-load', initShortGrid);
document.addEventListener('astro:before-swap', () => {
  currentObserver?.disconnect();
  currentObserver = null;
  currentGrid = null;
  requestController?.abort();
  requestController = null;
});
if (document.readyState === 'complete') initShortGrid();

export {};
