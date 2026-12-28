import {
  catalog,
  formatCompact,
  getCatalogItem,
  shorts,
  tracks,
  type CatalogItem,
  type MediaKind,
  type ShortComment,
  type TabId,
  type Track,
} from '../data/catalog';
import { icons, type IconName } from '../lib/icons';
import { t } from '../i18n/client';

/* -------------------------------------------------------------------------- */
/*                              Konstanta & tipe                              */
/* -------------------------------------------------------------------------- */

const TAB_IDS: TabId[] = ['home', 'tv', 'short', 'movie', 'music'];

const TAB_TITLES: Record<TabId, string> = {
  home: t('meta.appTitle'),
  tv: t('meta.tvTitle'),
  short: t('meta.shortTitle'),
  movie: t('meta.movieTitle'),
  music: t('meta.musicTitle'),
};

const SEARCH_KIND_ICON: Record<MediaKind, IconName> = {
  movie: 'film',
  live: 'tv',
  short: 'zap',
  music: 'music',
};

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

interface ShortState {
  liked: boolean;
  saved: boolean;
  followed: boolean;
  muted: boolean;
  likes: number;
  comments: number;
}

interface CommentView extends ShortComment {
  liked?: boolean;
}

/* -------------------------------------------------------------------------- */
/*                                  Helper                                    */
/* -------------------------------------------------------------------------- */

function maybeById<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = maybeById<T>(id);
  if (!el) throw new Error(`Elemen #${id} tidak ditemukan.`);
  return el;
}

function one<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(selector);
}

function all<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

function iconSvg(name: IconName, size = 16, className = ''): string {
  const cls = className ? ` class="${className}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${cls} aria-hidden="true" focusable="false">${icons[name]}</svg>`;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function getShortState(id: string): ShortState {
  const state = shortState.get(id);
  if (!state) throw new Error(`State short ${id} tidak ditemukan.`);
  return state;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* -------------------------------------------------------------------------- */
/*                            Referensi DOM utama                             */
/* -------------------------------------------------------------------------- */

const appShell = byId('app-shell');
const toastEl = byId('toast');
const prefersReduced = prefersReducedMotion();

/* -------------------------------------------------------------------------- */
/*                                   Toast                                    */
/* -------------------------------------------------------------------------- */

let toastTimer: number | null = null;

function showToast(message: string): void {
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('is-visible');
    toastTimer = null;
  }, 2200);
}

/* -------------------------------------------------------------------------- */
/*                              Overlay manager                               */
/* -------------------------------------------------------------------------- */

let activeOverlay: HTMLElement | null = null;
const overlayTriggers = new WeakMap<HTMLElement, HTMLElement>();

function openOverlay(target: HTMLElement | string, trigger?: HTMLElement | null): void {
  const overlay = typeof target === 'string' ? maybeById(target) : target;
  if (!overlay) return;

  if (activeOverlay && activeOverlay !== overlay) closeOverlay(activeOverlay, false);
  activeOverlay = overlay;
  overlay.classList.add('is-open');
  document.documentElement.classList.add('scroll-locked');

  const triggerEl =
    trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  if (triggerEl) overlayTriggers.set(overlay, triggerEl);

  if (overlay.id === 'search-overlay') {
    maybeById<HTMLInputElement>('global-search-input')?.focus({ preventScroll: true });
  }

  window.requestAnimationFrame(() => {
    if (overlay.id === 'search-overlay') {
      if (!overlay.classList.contains('is-open')) return;
      const searchInput = maybeById<HTMLInputElement>('global-search-input');
      if (searchInput && document.activeElement !== searchInput) searchInput.focus({ preventScroll: true });
      return;
    }
    const auto = one<HTMLElement>('[data-autofocus]', overlay);
    auto?.focus({ preventScroll: true });
  });
}

function closeOverlay(overlay: HTMLElement | null, restoreFocus = true): void {
  if (!overlay || !overlay.classList.contains('is-open')) return;

  if (overlay.id === 'player-modal') stopPlayer();
  overlay.classList.remove('is-open');

  if (activeOverlay === overlay) activeOverlay = null;
  if (!one('.overlay.is-open')) document.documentElement.classList.remove('scroll-locked');

  if (overlay.id === 'search-overlay') maybeById<HTMLInputElement>('global-search-input')?.blur();

  const trigger = overlayTriggers.get(overlay);
  overlayTriggers.delete(overlay);
  if (restoreFocus && trigger && document.contains(trigger) && !trigger.closest('[hidden]')) {
    trigger.focus({ preventScroll: true });
  }
}

/* -------------------------------------------------------------------------- */
/*                              Tab navigasi                                  */
/* -------------------------------------------------------------------------- */

let activeTab: TabId = 'home';

function parseTabFromHash(): TabId | null {
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase() as TabId;
  return TAB_IDS.includes(raw) ? raw : null;
}

function switchTab(
  tab: TabId,
  options: { updateHash?: boolean; scrollToTop?: boolean } = {},
): void {
  const { updateHash = true, scrollToTop = true } = options;
  activeTab = tab;

  all<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    const isActive = panel.dataset.tabPanel === tab;
    panel.classList.toggle('is-active', isActive);
    panel.hidden = !isActive;
  });

  all<HTMLElement>('[data-nav-tab]').forEach((btn) => {
    const isActive = btn.dataset.navTab === tab;
    btn.classList.toggle('is-active', isActive);
    if (isActive) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  if (updateHash && window.location.hash !== `#${tab}`) {
    window.history.pushState({ tab }, '', `#${tab}`);
  }

  document.title = TAB_TITLES[tab];
  if (scrollToTop) window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
}

function syncTabFromLocation(): void {
  const tab = parseTabFromHash() ?? 'home';
  if (tab !== activeTab) switchTab(tab, { updateHash: false });
}

/* -------------------------------------------------------------------------- */
/*                               Hero slider                                  */
/* -------------------------------------------------------------------------- */

function initHeroSlider(): void {
  const slider = maybeById('hero-slider');
  if (!slider) return;

  const slides = all<HTMLElement>('[data-hero-slide]', slider);
  const dots = all<HTMLButtonElement>('[data-hero-dot]');
  if (slides.length === 0) return;

  let current = -1;
  let rafId = 0;

  const setActive = (index: number): void => {
    if (index === current) return;
    current = index;
    dots.forEach((dot, i) => {
      const isActive = i === index;
      dot.querySelector('.hero-dot')?.classList.toggle('is-active', isActive);
      dot.setAttribute('aria-current', isActive ? 'true' : 'false');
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
    { passive: true },
  );

  slider.addEventListener('scrollend', updateFromScroll);
  window.addEventListener('resize', updateFromScroll, { passive: true });

  dots.forEach((dot, index) => {
    dot.addEventListener('click', () => {
      const slide = slides[index];
      if (!slide) return;
      const sliderRect = slider.getBoundingClientRect();
      const slideRect = slide.getBoundingClientRect();
      const left = slideRect.left - sliderRect.left + slider.scrollLeft - (sliderRect.width - slideRect.width) / 2;
      setActive(index);
      slider.scrollTo({ left: Math.max(0, left), behavior: prefersReduced ? 'auto' : 'smooth' });
    });
  });

  updateFromScroll();
}

/* -------------------------------------------------------------------------- */
/*                              Filter chip                                   */
/* -------------------------------------------------------------------------- */

function applyFilter(chip: HTMLElement): void {
  const group = chip.dataset.filterGroup;
  if (!group) return;

  const value = chip.dataset.filterValue ?? '';
  const root: ParentNode = chip.closest('[data-tab-panel]') ?? document;

  all<HTMLElement>(`[data-filter-group="${group}"]`, root).forEach((btn) => {
    const isActive = btn === chip;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });

  let visibleCount = 0;
  all<HTMLElement>(`[data-filter-item="${group}"]`, root).forEach((item) => {
    const categories = (item.dataset.categories ?? '').split('|').filter(Boolean);
    const matches = value === '' || categories.includes(value);
    item.hidden = !matches;
    if (matches) visibleCount += 1;
  });

  const empty = one<HTMLElement>(`[data-filter-empty="${group}"]`, root);
  if (empty) empty.hidden = visibleCount > 0;
}

/* -------------------------------------------------------------------------- */
/*                              Pemutar modal                                 */
/* -------------------------------------------------------------------------- */

const playerModal = byId('player-modal');
const playerImage = byId<HTMLImageElement>('player-image');
const playerKindBadge = byId('player-kind-badge');
const playerLiveBadge = byId('player-live-badge');
const playerCenterToggle = byId<HTMLButtonElement>('player-center-toggle');
const playerProgress = byId('player-progress');
const playerTitle = byId('player-title');
const playerMeta = byId('player-meta');
const playerDescription = byId('player-description');
const playerPrimary = byId<HTMLButtonElement>('player-primary');
const playerPrimaryLabel = byId('player-primary-label');
const playerBookmark = byId<HTMLButtonElement>('player-bookmark');
const playerShare = byId<HTMLButtonElement>('player-share');

const PLAYER_TICK_MS = 250;
const PLAYER_SPEED = 4;

const playerState: {
  item: CatalogItem | null;
  playing: boolean;
  progress: number;
  bookmarked: boolean;
} = {
  item: null,
  playing: false,
  progress: 0,
  bookmarked: false,
};

let playerTimer: number | null = null;

function showOnlyIcon(container: HTMLElement, attribute: string, target: string | null): void {
  all<HTMLElement>(`[${attribute}]`, container).forEach((el) => {
    el.hidden = el.getAttribute(attribute) !== target;
  });
}

function stopPlayer(): void {
  if (playerTimer !== null) {
    window.clearInterval(playerTimer);
    playerTimer = null;
  }
  playerState.playing = false;
}

function syncPlayerProgress(): void {
  const item = playerState.item;
  if (!item) return;
  if (item.isLive) {
    playerProgress.classList.add('player-progress-live');
    playerProgress.style.width = '100%';
    return;
  }
  playerProgress.classList.remove('player-progress-live');
  const percent = Math.max(0, Math.min(100, playerState.progress));
  playerProgress.style.width = `${percent.toFixed(2)}%`;
}

function syncPlayerUi(): void {
  const item = playerState.item;
  if (!item) return;
  const playing = playerState.playing;

  playerCenterToggle.setAttribute('aria-label', playing ? t('player.pauseShow') : t('player.resumeShow'));
  showOnlyIcon(playerCenterToggle, 'data-player-icon', playing ? 'pause' : 'play');

  if (item.isLive) {
    playerPrimaryLabel.textContent = t('player.closePlayer');
    showOnlyIcon(playerPrimary, 'data-player-primary-icon', null);
  } else if (playerState.progress >= 100) {
    playerPrimaryLabel.textContent = t('player.replay');
    showOnlyIcon(playerPrimary, 'data-player-primary-icon', 'play');
  } else if (playing) {
    playerPrimaryLabel.textContent = t('player.pause');
    showOnlyIcon(playerPrimary, 'data-player-primary-icon', 'pause');
  } else {
    playerPrimaryLabel.textContent = t('player.resume');
    showOnlyIcon(playerPrimary, 'data-player-primary-icon', 'play');
  }

  syncPlayerProgress();
}

function applyPlayerBookmark(): void {
  const saved = playerState.bookmarked;
  playerBookmark.classList.toggle('is-saved', saved);
  playerBookmark.setAttribute('aria-pressed', saved ? 'true' : 'false');
  playerBookmark.setAttribute('aria-label', saved ? t('player.unbookmarkAria') : t('player.bookmarkAria'));
}

function startPlayerTimer(): void {
  if (playerTimer !== null) window.clearInterval(playerTimer);
  playerTimer = window.setInterval(tickPlayer, PLAYER_TICK_MS);
}

function tickPlayer(): void {
  const item = playerState.item;
  if (!item || item.isLive || !playerState.playing) return;

  const deltaPercent = ((PLAYER_TICK_MS / 1000) * PLAYER_SPEED * 100) / Math.max(1, item.durationSeconds);
  playerState.progress = Math.min(100, playerState.progress + deltaPercent);

  if (playerState.progress >= 100) {
    stopPlayer();
    syncPlayerUi();
    showToast(t('player.finished'));
    return;
  }

  syncPlayerProgress();
}

function openPlayer(id: string, trigger?: HTMLElement | null): void {
  const item = getCatalogItem(id);
  if (!item) {
    showToast(t('player.notFound'));
    return;
  }

  stopPlayer();
  playerState.item = item;
  playerState.playing = true;
  playerState.progress = 0;
  playerState.bookmarked = false;

  playerImage.src = item.image;
  playerImage.alt = item.alt;
  playerTitle.textContent = item.title;
  playerMeta.textContent = item.meta;
  playerDescription.textContent = item.description;

  playerLiveBadge.hidden = !item.isLive;
  playerKindBadge.hidden = item.isLive;
  if (!item.isLive) playerKindBadge.textContent = item.badge;

  applyPlayerBookmark();
  syncPlayerUi();

  if (!item.isLive) startPlayerTimer();
  openOverlay(playerModal, trigger);
}

function togglePlayer(): void {
  const item = playerState.item;
  if (!item) return;

  if (item.isLive) {
    closeOverlay(playerModal);
    return;
  }

  if (!playerState.playing && playerState.progress >= 100) playerState.progress = 0;

  playerState.playing = !playerState.playing;
  if (playerState.playing) {
    startPlayerTimer();
  } else if (playerTimer !== null) {
    window.clearInterval(playerTimer);
    playerTimer = null;
  }
  syncPlayerUi();
}

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Lanjut ke fallback di bawah bila izin clipboard ditolak.
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function togglePlayerBookmark(): void {
  if (!playerState.item) return;
  playerState.bookmarked = !playerState.bookmarked;
  applyPlayerBookmark();
  showToast(playerState.bookmarked ? t('player.savedToast') : t('player.removedToast'));
}

async function shareCurrentPage(): Promise<void> {
  await copyText(window.location.href);
  showToast(t('player.linkCopied'));
}

/* -------------------------------------------------------------------------- */
/*                            Musik & mini player                             */
/* -------------------------------------------------------------------------- */

const miniPlayer = byId('mini-player');
const miniCover = byId<HTMLImageElement>('mini-cover');
const miniTitle = byId('mini-title');
const miniArtist = byId('mini-artist');
const miniProgress = byId('mini-progress');
const miniToggle = byId<HTMLButtonElement>('mini-toggle');
const miniNext = byId<HTMLButtonElement>('mini-next');
const musicRows = all<HTMLButtonElement>('.music-row[data-track-id]');

const MUSIC_TICK_MS = 250;

const musicState: { currentId: string | null; playing: boolean; progress: number } = {
  currentId: null,
  playing: false,
  progress: 0,
};

let musicTimer: number | null = null;

function findTrack(id: string): Track | undefined {
  return tracks.find((track) => track.id === id);
}

function updateMusicProgress(): void {
  const track = musicState.currentId ? findTrack(musicState.currentId) : undefined;
  const percent = track ? Math.max(0, Math.min(100, musicState.progress)) : 0;
  miniProgress.style.width = `${percent.toFixed(2)}%`;
}

function syncMusicUi(): void {
  const track = musicState.currentId ? findTrack(musicState.currentId) : undefined;

  musicRows.forEach((row) => {
    const active = Boolean(track) && row.dataset.trackId === track?.id;
    row.classList.toggle('is-active', active);
    row.classList.toggle('is-playing', active && musicState.playing);
    row.setAttribute('aria-pressed', active && musicState.playing ? 'true' : 'false');
  });

  if (!track) {
    miniPlayer.hidden = true;
    miniPlayer.classList.remove('is-playing');
    appShell.classList.remove('has-mini-player');
    return;
  }

  miniPlayer.hidden = false;
  appShell.classList.add('has-mini-player');
  miniPlayer.classList.toggle('is-playing', musicState.playing);

  if (miniCover.getAttribute('src') !== track.image) miniCover.src = track.image;
  miniCover.alt = track.alt;
  miniTitle.textContent = track.title;
  miniArtist.textContent = `${track.artist} • ${track.mood}`;
  miniToggle.setAttribute('aria-label', musicState.playing ? t('mini.pauseAria') : t('mini.playAria'));
  showOnlyIcon(miniToggle, 'data-mini-icon', musicState.playing ? 'pause' : 'play');
  updateMusicProgress();
}

function updateMusicTimer(): void {
  if (musicState.playing && musicState.currentId) {
    if (musicTimer === null) musicTimer = window.setInterval(tickMusic, MUSIC_TICK_MS);
  } else if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}

function playTrack(id: string): void {
  const track = findTrack(id);
  if (!track) return;
  musicState.currentId = track.id;
  musicState.progress = 0;
  musicState.playing = true;
  syncMusicUi();
  updateMusicTimer();
}

function tickMusic(): void {
  const track = musicState.currentId ? findTrack(musicState.currentId) : undefined;
  if (!track || !musicState.playing) {
    updateMusicTimer();
    return;
  }

  const deltaPercent = (MUSIC_TICK_MS / 1000 / Math.max(1, track.durationSeconds)) * 100;
  musicState.progress += deltaPercent;

  if (musicState.progress >= 100) {
    const index = tracks.findIndex((item) => item.id === track.id);
    const next = tracks[(index + 1) % tracks.length];
    if (next) {
      playTrack(next.id);
      return;
    }
    musicState.progress = 100;
    musicState.playing = false;
    updateMusicTimer();
    syncMusicUi();
    return;
  }

  updateMusicProgress();
}

function toggleMusicPlayback(): void {
  if (!musicState.currentId) {
    const first = tracks[0];
    if (first) playTrack(first.id);
    return;
  }
  musicState.playing = !musicState.playing;
  syncMusicUi();
  updateMusicTimer();
}

function playNextTrack(): void {
  if (!musicState.currentId) {
    const first = tracks[0];
    if (first) playTrack(first.id);
    return;
  }
  const index = tracks.findIndex((track) => track.id === musicState.currentId);
  const next = tracks[(index + 1) % tracks.length];
  if (next) playTrack(next.id);
}

function handleTrackRowClick(id: string): void {
  if (musicState.currentId === id) {
    toggleMusicPlayback();
    return;
  }
  playTrack(id);
}

/* -------------------------------------------------------------------------- */
/*                                  Short                                     */
/* -------------------------------------------------------------------------- */

const shortState = new Map<string, ShortState>();
shorts.forEach((short) => {
  shortState.set(short.id, {
    liked: false,
    saved: false,
    followed: false,
    muted: false,
    likes: short.likes,
    comments: short.comments,
  });
});

const commentsData: Record<string, CommentView[]> = {};
shorts.forEach((short) => {
  commentsData[short.id] = short.commentList.map((comment) => ({ ...comment, liked: false }));
});

const commentsOverlay = byId('comments-overlay');
const commentListEl = byId('comment-list');
const commentForm = byId<HTMLFormElement>('comment-form');
const commentInput = byId<HTMLInputElement>('comment-input');
const commentsCountEl = byId('comments-count');
const commentsSubtitleEl = byId('comments-subtitle');

let activeCommentShortId: string | null = null;

function findShort(id: string): (typeof shorts)[number] | undefined {
  return shorts.find((short) => short.id === id);
}

function updateLikeCount(id: string): void {
  const state = getShortState(id);
  all<HTMLElement>(`[data-like-count="${id}"]`).forEach((el) => {
    el.textContent = formatCompact(state.likes);
  });
}

function updateCommentCount(id: string): void {
  const state = getShortState(id);
  all<HTMLElement>(`[data-comment-count="${id}"]`).forEach((el) => {
    el.textContent = formatCompact(state.comments);
  });
  if (activeCommentShortId === id) {
    commentsCountEl.textContent = `(${formatCompact(state.comments)})`;
  }
}

function toggleShortLike(button: HTMLElement, id: string): void {
  const state = getShortState(id);
  const short = findShort(id);
  state.liked = !state.liked;
  state.likes = Math.max(0, state.likes + (state.liked ? 1 : -1));
  button.classList.toggle('is-liked', state.liked);
  button.setAttribute('aria-pressed', state.liked ? 'true' : 'false');
  button.setAttribute(
    'aria-label',
    state.liked ? t('app.unlikeShort', { creator: short?.creator ?? t('app.creatorFallback') }) : t('app.likeShort', { creator: short?.creator ?? t('app.creatorFallback') }),
  );
  updateLikeCount(id);
}

function toggleShortSave(button: HTMLElement, id: string): void {
  const state = getShortState(id);
  const short = findShort(id);
  state.saved = !state.saved;
  button.classList.toggle('is-saved', state.saved);
  button.setAttribute('aria-pressed', state.saved ? 'true' : 'false');
  button.setAttribute(
    'aria-label',
    state.saved
      ? t('app.unsaveShort', { creator: short?.creator ?? t('app.creatorFallback') })
      : t('app.saveShort', { creator: short?.creator ?? t('app.creatorFallback') }),
  );
  showToast(state.saved ? t('app.savedCollection') : t('app.removedCollection'));
}

function toggleShortFollow(button: HTMLElement, id: string): void {
  const state = getShortState(id);
  const short = findShort(id);
  state.followed = !state.followed;
  button.classList.toggle('is-following', state.followed);
  button.textContent = state.followed ? t('app.following') : t('app.follow');
  button.setAttribute('aria-pressed', state.followed ? 'true' : 'false');
  button.setAttribute(
    'aria-label',
    state.followed
      ? t('app.unfollowAria', { creator: short?.creator ?? t('app.creatorFallback') })
      : t('app.followAria', { creator: short?.creator ?? t('app.creatorFallback') }),
  );
  showToast(state.followed ? t('app.followedToast', { creator: short?.creator ?? t('app.creatorFallback') }) : t('app.unfollowedToast'));
}

function toggleShortMute(button: HTMLElement): void {
  const card = button.closest<HTMLElement>('.short-card');
  const id = card?.dataset.shortCard;
  const muted = !button.classList.contains('is-muted');
  button.classList.toggle('is-muted', muted);
  button.setAttribute('aria-pressed', muted ? 'true' : 'false');
  button.setAttribute('aria-label', muted ? t('app.unmuteAria') : t('app.muteAria'));
  if (id) getShortState(id).muted = muted;
  showToast(muted ? t('app.mutedToast') : t('app.unmutedToast'));
}

function handleShortAction(button: HTMLElement): void {
  const action = button.dataset.shortAction;
  const id = button.dataset.shortId;
  if (!action || !id) return;

  switch (action) {
    case 'like':
      toggleShortLike(button, id);
      break;
    case 'comment':
      openComments(id, button);
      break;
    case 'share':
      void shareCurrentPage();
      break;
    case 'save':
      toggleShortSave(button, id);
      break;
    default:
      break;
  }
}

function openShortById(id: string): void {
  const index = shorts.findIndex((short) => short.id === id);
  if (index < 0) return;

  switchTab('short');
  const feed = maybeById('short-feed');
  if (!feed) return;

  const cards = all<HTMLElement>('.short-card', feed);
  cards.forEach((card, cardIndex) => card.classList.toggle('is-current', cardIndex === index));

  window.requestAnimationFrame(() => {
    feed.scrollTo({ top: index * feed.clientHeight, behavior: prefersReduced ? 'auto' : 'smooth' });
  });
}

function initShortObserver(): void {
  const feed = maybeById('short-feed');
  if (!feed || !('IntersectionObserver' in window)) return;

  const cards = all<HTMLElement>('.short-card', feed);
  if (cards.length === 0) return;

  const ratios = new Map<Element, number>();

  const applyCurrent = (): void => {
    let bestId: string | null = null;
    let bestRatio = 0;
    cards.forEach((card) => {
      const ratio = ratios.get(card) ?? 0;
      if (ratio > bestRatio && card.dataset.shortCard) {
        bestRatio = ratio;
        bestId = card.dataset.shortCard;
      }
    });
    if (!bestId) return;
    const currentId = bestId;
    cards.forEach((card) => card.classList.toggle('is-current', card.dataset.shortCard === currentId));
  };

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        ratios.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0);
      });
      applyCurrent();
    },
    { root: feed, threshold: [0.25, 0.6, 0.9] },
  );

  cards.forEach((card) => observer.observe(card));
}

/* ------------------------------- Komentar -------------------------------- */

function renderComments(id: string): void {
  const list = commentsData[id] ?? [];

  if (list.length === 0) {
    commentListEl.innerHTML = `<div class="flex flex-col items-center justify-center py-10 text-center">
      <span class="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-surface-800 text-zinc-500">${iconSvg('message-circle', 20)}</span>
      <p class="mt-3 text-xs font-medium text-zinc-300">${t('comments.emptyTitle')}</p>
      <p class="mt-1 text-[11px] text-zinc-600">${t('comments.emptyDesc')}</p>
    </div>`;
    return;
  }

  commentListEl.innerHTML = list
    .map((comment) => {
      const liked = Boolean(comment.liked);
      return `<div class="comment-item" data-comment-id="${escapeHtml(comment.id)}">
        <span class="comment-avatar" style="background-color:${escapeHtml(comment.color)}" aria-hidden="true">${escapeHtml(comment.initial)}</span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span class="text-[11px] font-semibold text-zinc-100">@${escapeHtml(comment.user)}</span>
            <span class="text-[10px] text-zinc-600">${escapeHtml(comment.time)}</span>
          </div>
          <p class="mt-0.5 break-words text-xs leading-relaxed text-zinc-300">${escapeHtml(comment.text)}</p>
        </div>
        <button type="button" class="comment-like pressable${liked ? ' is-liked' : ''}" data-comment-like="${escapeHtml(comment.id)}" aria-label="${t('comments.likeAria')}" aria-pressed="${liked ? 'true' : 'false'}">
          ${iconSvg('heart', 14)}
          <span data-comment-like-count>${formatCompact(comment.likes)}</span>
        </button>
      </div>`;
    })
    .join('');
}

function openComments(id: string, trigger?: HTMLElement | null): void {
  const state = getShortState(id);
  const short = findShort(id);

  activeCommentShortId = id;
  commentsCountEl.textContent = `(${formatCompact(state.comments)})`;
  commentsSubtitleEl.textContent = short ? t('comments.subtitle', { creator: short.creator }) : t('comments.subtitleFallback');
  renderComments(id);
  commentListEl.scrollTop = 0;
  openOverlay(commentsOverlay, trigger);
}

function handleCommentSubmit(event: SubmitEvent): void {
  event.preventDefault();
  const id = activeCommentShortId;
  if (!id) return;

  const text = commentInput.value.trim();
  if (!text) {
    showToast(t('comments.writeFirst'));
    commentInput.focus();
    return;
  }

  const state = getShortState(id);
  const list = commentsData[id] ?? (commentsData[id] = []);
  const newComment: CommentView = {
    id: `c-user-${Date.now()}`,
    user: 'raka.nonton',
    initial: 'R',
    color: '#e50914',
    text,
    time: t('comments.justNow'),
    likes: 0,
    liked: false,
  };

  list.unshift(newComment);
  state.comments += 1;
  commentInput.value = '';
  renderComments(id);
  commentListEl.scrollTop = 0;
  updateCommentCount(id);
  showToast(t('comments.added'));
}

function toggleCommentLike(button: HTMLElement): void {
  const id = activeCommentShortId;
  const commentId = button.dataset.commentLike;
  if (!id || !commentId) return;

  const list = commentsData[id] ?? [];
  const comment = list.find((item) => item.id === commentId);
  if (!comment) return;

  comment.liked = !comment.liked;
  comment.likes = Math.max(0, comment.likes + (comment.liked ? 1 : -1));
  button.classList.toggle('is-liked', Boolean(comment.liked));
  button.setAttribute('aria-pressed', comment.liked ? 'true' : 'false');
  const countEl = one<HTMLElement>('[data-comment-like-count]', button);
  if (countEl) countEl.textContent = formatCompact(comment.likes);
}

/* -------------------------------------------------------------------------- */
/*                               Notifikasi                                   */
/* -------------------------------------------------------------------------- */

const notifOverlay = byId('notif-overlay');
const profileOverlay = byId('profile-overlay');
const notifMarkAll = byId<HTMLButtonElement>('notif-mark-all');
const headerNotifDot = maybeById('header-notif-dot');
const notifCountPill = maybeById('notif-count-pill');
const notifItems = all<HTMLButtonElement>('.notif-item', notifOverlay);

function updateNotifUi(): void {
  const unread = notifItems.filter((item) => item.dataset.unread === 'true').length;
  if (headerNotifDot) headerNotifDot.hidden = unread === 0;
  if (notifCountPill) notifCountPill.textContent = unread > 0 ? t('notif.unreadCount', { count: unread }) : t('notif.allRead');
}

function markAllNotificationsRead(): void {
  notifItems.forEach((item) => item.setAttribute('data-unread', 'false'));
  updateNotifUi();
  showToast(t('notif.markedAll'));
}

function handleNotificationClick(item: HTMLButtonElement): void {
  item.setAttribute('data-unread', 'false');
  updateNotifUi();
  closeOverlay(notifOverlay, false);

  const kind = item.dataset.notifTargetKind;
  const id = item.dataset.notifTargetId;
  if (!id) return;

  if (kind === 'short') {
    openShortById(id);
    return;
  }

  // Sebagian lagu berbagi id dengan film (mis. "senja-di-kota-tua").
  // Notifikasi playlist harus memutar lagunya, bukan membuka pemutar film.
  const track = findTrack(id);
  if (track) {
    playTrack(track.id);
    showToast(t('player.playingTrack', { title: track.title }));
    return;
  }

  const target = getCatalogItem(id);
  if (!target) {
    showToast(t('notif.contentUnavailable'));
    return;
  }

  if (target.kind === 'music') {
    playTrack(target.id);
    showToast(t('player.playingTrack', { title: target.title }));
    return;
  }
  if (target.kind === 'short') {
    openShortById(target.id);
    return;
  }
  openPlayer(target.id);
}

/* -------------------------------------------------------------------------- */
/*                           Delegasi event klik                              */
/* -------------------------------------------------------------------------- */

function onDocumentClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const overlayCloser = target.closest<HTMLElement>('[data-close-overlay], [data-close-player]');
  if (overlayCloser) {
    closeOverlay(overlayCloser.closest<HTMLElement>('.overlay'));
    return;
  }

  const gotoShort = target.closest<HTMLElement>('[data-goto-short]');
  if (gotoShort) {
    const id = gotoShort.dataset.gotoShort;
    if (id) openShortById(id);
    return;
  }

  const gotoTab = target.closest<HTMLElement>('[data-goto-tab]');
  if (gotoTab) {
    event.preventDefault();
    const tab = gotoTab.dataset.gotoTab as TabId | undefined;
    if (tab && TAB_IDS.includes(tab)) switchTab(tab);
    return;
  }

  const navBtn = target.closest<HTMLElement>('[data-nav-tab]');
  if (navBtn) {
    const tab = navBtn.dataset.navTab as TabId | undefined;
    if (tab && TAB_IDS.includes(tab)) switchTab(tab);
    return;
  }

  const filterChip = target.closest<HTMLElement>('[data-filter-group]');
  if (filterChip) {
    applyFilter(filterChip);
    return;
  }

  const openNotifBtn = target.closest<HTMLElement>('[data-open-notif]');
  if (openNotifBtn) {
    openOverlay(notifOverlay, openNotifBtn);
    return;
  }

  const openProfileBtn = target.closest<HTMLElement>('[data-open-profile]');
  if (openProfileBtn) {
    openOverlay(profileOverlay, openProfileBtn);
    return;
  }

  const openPlayerBtn = target.closest<HTMLElement>('[data-open-player]');
  if (openPlayerBtn) {
    const id = openPlayerBtn.dataset.openPlayer;
    if (id) openPlayer(id, openPlayerBtn);
    return;
  }

  const trackRow = target.closest<HTMLElement>('[data-track-id]');
  if (trackRow) {
    const id = trackRow.dataset.trackId;
    if (id) handleTrackRowClick(id);
    return;
  }

  const shortAction = target.closest<HTMLElement>('[data-short-action]');
  if (shortAction) {
    handleShortAction(shortAction);
    return;
  }

  const followBtn = target.closest<HTMLElement>('[data-short-follow]');
  if (followBtn) {
    const id = followBtn.dataset.shortFollow;
    if (id) toggleShortFollow(followBtn, id);
    return;
  }

  const muteBtn = target.closest<HTMLElement>('[data-short-mute]');
  if (muteBtn) {
    toggleShortMute(muteBtn);
    return;
  }

  const commentLikeBtn = target.closest<HTMLElement>('[data-comment-like]');
  if (commentLikeBtn) {
    toggleCommentLike(commentLikeBtn);
    return;
  }

  const demoBtn = target.closest<HTMLElement>('[data-demo-feature]');
  if (demoBtn) {
    const feature = demoBtn.dataset.demoFeature ?? t('app.featureFallback');
    closeOverlay(profileOverlay);
    showToast(t('app.demoFeature', { feature }));
    return;
  }

  const notifItem = target.closest<HTMLButtonElement>('.notif-item');
  if (notifItem) handleNotificationClick(notifItem);
}

function onDocumentKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !activeOverlay) return;
  event.preventDefault();
  closeOverlay(activeOverlay);
}

/* -------------------------------------------------------------------------- */
/*                                 Inisialisasi                               */
/* -------------------------------------------------------------------------- */

export function initApp(): void {
  if (appShell.dataset.appReady === 'true') return;
  appShell.dataset.appReady = 'true';

  switchTab(parseTabFromHash() ?? 'home', { updateHash: false, scrollToTop: false });

  window.addEventListener('popstate', syncTabFromLocation);
  window.addEventListener('hashchange', syncTabFromLocation);
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('keydown', onDocumentKeyDown);

  initHeroSlider();
  initShortObserver();
  updateNotifUi();

  commentForm.addEventListener('submit', handleCommentSubmit);

  playerPrimary.addEventListener('click', togglePlayer);
  playerCenterToggle.addEventListener('click', togglePlayer);
  playerBookmark.addEventListener('click', togglePlayerBookmark);
  playerShare.addEventListener('click', () => {
    void shareCurrentPage();
  });

  miniToggle.addEventListener('click', toggleMusicPlayback);
  miniNext.addEventListener('click', playNextTrack);
  notifMarkAll.addEventListener('click', markAllNotificationsRead);
}



