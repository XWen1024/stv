import { clock, type Track } from '@entities/track';
import { prefersReducedMotion } from '@shared/lib';
import { getMusicPlayerStore, type MusicPlayerSnapshot } from '@stv/music/player-store';

/** How close the player may come to the window before its iframe preloads. */
const PRELOAD_MARGIN = '400px';
/** Where the sung line sits in the lyrics, as a share of their height. */
const FOCUS = 0.38;

interface Line {
  time: number;
  element: HTMLElement;
}

/**
 * Wires a post or info page's inline `MusicPlayer.astro` card to the site-wide
 * persistent `MusicPlayerStore`. Leaving the page unsubscribes the card and
 * clears its visibility registration without interrupting playback; the global
 * floating dock keeps running across every route.
 */
export function initMusicPlayer(): (() => void) | void {
  const root = document.querySelector<HTMLElement>('[data-music-player]');
  if (!root) return;

  const trackScript = root.querySelector<HTMLScriptElement>('script[data-music-track]');
  if (!trackScript?.textContent) return;

  let track: Track;
  try {
    track = JSON.parse(trackScript.textContent) as Track;
  } catch {
    return;
  }

  const slider = root.querySelector<HTMLInputElement>('[data-seek]')!;
  const elapsed = root.querySelector<HTMLElement>('[data-elapsed]')!;
  const viewport = root.querySelector<HTMLElement>('[data-lyrics-viewport]');
  const lines: Line[] = [...root.querySelectorAll<HTMLElement>('[data-time]')].map((element) => ({
    time: Number(element.dataset.time),
    element,
  }));
  const playButton = root.querySelector<HTMLButtonElement>('[data-music-play]');
  const duration = Number(slider.max) || track.duration;

  const store = getMusicPlayerStore();
  const source = { id: `page:${location.pathname}`, href: location.pathname };
  const tracks: readonly Track[] = [track];

  let dragging = false;
  let active = -2;
  let cardVisible = true;

  const isOwner = (snapshot: MusicPlayerSnapshot) =>
    snapshot.source?.id === source.id && snapshot.track?.id === track.id;

  const setProgressDom = (time: number) => {
    if (dragging) return;
    slider.value = String(time);
    slider.style.setProperty('--value', String(duration ? Math.min(time / duration, 1) : 0));
    elapsed.textContent = clock(time);
  };

  const placeLyrics = () => {
    if (!viewport) return;
    const line = lines[Math.max(active, 0)]?.element;
    if (!line) return;
    const offset = viewport.clientHeight * FOCUS - (line.offsetTop + line.offsetHeight / 2);
    viewport.style.setProperty('--offset', `${Math.min(offset, viewport.clientHeight * FOCUS)}px`);
  };

  const setActiveLine = (index: number) => {
    if (index === active) return;
    lines[active]?.element.removeAttribute('aria-current');
    active = index;
    lines[index]?.element.setAttribute('aria-current', 'true');
    placeLyrics();
  };

  const syncSnapshot = (snapshot: MusicPlayerSnapshot) => {
    const mine = isOwner(snapshot);
    const started = mine && snapshot.started;
    const playing = mine && snapshot.playing;
    const error = mine && snapshot.error;

    root.toggleAttribute('data-started', started);
    root.toggleAttribute('data-playing', playing);
    root.toggleAttribute('data-error', error);

    if (playButton) {
      playButton.ariaLabel = (playing ? playButton.dataset.labelPause : playButton.dataset.labelPlay) ?? null;
    }

    if (mine) {
      setProgressDom(snapshot.currentTime);
      if (lines.length) setActiveLine(snapshot.activeLyric);
    } else {
      setProgressDom(0);
      if (lines.length) setActiveLine(-1);
    }
  };

  const onReturn = () => {
    root.scrollIntoView({ behavior: prefersReducedMotion() ? 'instant' : 'smooth', block: 'center' });
    playButton?.focus({ preventScroll: true });
  };

  const toggle = () => {
    const snapshot = store.getSnapshot();
    if (isOwner(snapshot)) {
      store.togglePlay();
      return;
    }
    store.playSource(tracks, 0, source, true);
    store.setCardVisibility(source.id, track.id, cardVisible, onReturn);
  };

  const seek = (seconds: number) => {
    store.seek(seconds, { tracks, index: 0, source });
    store.setCardVisibility(source.id, track.id, cardVisible, onReturn);
  };

  const onLyricClick = (event: Event) => {
    const line = (event.target as Element).closest<HTMLElement>('[data-time]');
    if (line) seek(Number(line.dataset.time));
  };

  const onSlide = () => {
    dragging = true;
    const time = Number(slider.value);
    slider.style.setProperty('--value', String(duration ? time / duration : 0));
    elapsed.textContent = clock(time);
  };

  const onSlideEnd = () => {
    dragging = false;
    seek(Number(slider.value));
  };

  const preload = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) {
        store.preload(tracks, 0, source);
        preload.disconnect();
      }
    },
    { rootMargin: PRELOAD_MARGIN },
  );

  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry) return;
    cardVisible = entry.isIntersecting;
    store.setCardVisibility(source.id, track.id, cardVisible, onReturn);
  });

  const resize = new ResizeObserver(placeLyrics);

  preload.observe(root);
  visibility.observe(root);
  if (viewport) resize.observe(viewport);
  playButton?.addEventListener('click', toggle);
  viewport?.addEventListener('click', onLyricClick);
  slider.addEventListener('input', onSlide);
  slider.addEventListener('change', onSlideEnd);

  const unsubSnapshot = store.subscribe(syncSnapshot);
  const unsubTime = store.subscribeTime((time) => {
    if (isOwner(store.getSnapshot())) {
      setProgressDom(time);
    }
  });

  syncSnapshot(store.getSnapshot());
  store.setCardVisibility(source.id, track.id, cardVisible, onReturn);

  return () => {
    unsubSnapshot();
    unsubTime();
    preload.disconnect();
    visibility.disconnect();
    resize.disconnect();
    playButton?.removeEventListener('click', toggle);
    viewport?.removeEventListener('click', onLyricClick);
    slider.removeEventListener('input', onSlide);
    slider.removeEventListener('change', onSlideEnd);
    store.clearCard(source.id);
  };
}
