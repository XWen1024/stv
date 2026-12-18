import { navigate } from 'astro:transitions/client';
import { hasTranslation, showsTranslation } from '@entities/track';
import { defaultLocale, homeLocalePath, localeFromTag, t, type Locale } from '@shared/i18n';
import { prefersReducedMotion } from '@shared/lib';
import { getMusicPlayerStore, type MusicPlayerSnapshot } from '@stv/music/player-store';

const DOCK_KEY = '__stvPersistentMusicDockInit';

function activeLocale(): Locale {
  return localeFromTag(document.documentElement.lang) ?? defaultLocale;
}

/**
 * Wires the persistent music host and floating capsule dock mounted in
 * `SiteShell.astro`. Runs once per browser tab and stays alive across all
 * Astro client-router navigations, updating localized labels and lyric
 * translation visibility whenever the active page locale changes.
 */
export function initPersistentMusicHost(): void {
  const scope = globalThis as typeof globalThis & { [DOCK_KEY]?: boolean };
  if (scope[DOCK_KEY]) return;

  const host = document.querySelector<HTMLElement>('[data-persistent-music-host]');
  const iframeHost = host?.querySelector<HTMLElement>('[data-music-iframe-host]');
  const dock = host?.querySelector<HTMLElement>('[data-persistent-music-dock]');
  if (!host || !iframeHost || !dock) return;

  scope[DOCK_KEY] = true;

  const store = getMusicPlayerStore();
  store.attachHost(iframeHost);

  const art = dock.querySelector<HTMLImageElement>('[data-dock-art]')!;
  const returnButton = dock.querySelector<HTMLButtonElement>('[data-dock-return]')!;
  const titleEl = dock.querySelector<HTMLElement>('[data-dock-title]')!;
  const artistEl = dock.querySelector<HTMLElement>('[data-dock-artist]')!;
  const lyricWrap = dock.querySelector<HTMLElement>('[data-dock-lyric]')!;
  const lyricTextEl = dock.querySelector<HTMLElement>('[data-dock-text]')!;
  const lyricTranslationEl = dock.querySelector<HTMLElement>('[data-dock-translation]')!;
  const nextButton = dock.querySelector<HTMLButtonElement>('[data-dock-next]')!;
  const playButton = dock.querySelector<HTMLButtonElement>('[data-dock-play]')!;

  let lastTrackId = '';
  let lastLyricIndex = -2;
  let lastShown = false;

  const render = (snapshot: MusicPlayerSnapshot) => {
    const locale = activeLocale();
    const { track, tracks, started, playing, activeLyric, activeCardVisible, error } = snapshot;
    const shown = Boolean(track && started && !error && !activeCardVisible);

    dock.toggleAttribute('data-shown', shown);
    dock.toggleAttribute('data-playing', playing);
    dock.inert = !shown;

    returnButton.ariaLabel = t(locale, 'music.backToPlayer');
    nextButton.ariaLabel = t(locale, 'music.next');
    playButton.ariaLabel = t(locale, playing ? 'music.pause' : 'music.play');
    nextButton.hidden = tracks.length <= 1;

    if (!track) {
      dock.removeAttribute('data-line');
      dock.removeAttribute('data-show-translation');
      lastTrackId = '';
      lastLyricIndex = -2;
      lastShown = false;
      return;
    }

    if (track.id !== lastTrackId) {
      lastTrackId = track.id;
      lastLyricIndex = -2;
      titleEl.textContent = track.title;
      artistEl.textContent = track.artist;
      if (track.artwork) {
        art.src = track.artwork.src;
        art.hidden = false;
      } else {
        art.removeAttribute('src');
        art.hidden = true;
      }
    }

    const lyrics = track.lyrics;
    const lyricLang = lyrics && lyrics.lang !== 'und' ? lyrics.lang : '';
    const translated = lyrics ? hasTranslation(lyrics) : false;
    const showTranslation = Boolean(
      translated && lyrics?.translationLang && showsTranslation(lyrics.lang, lyrics.translationLang, locale),
    );
    dock.toggleAttribute('data-show-translation', showTranslation);

    if (lyricLang) lyricTextEl.lang = lyricLang;
    else lyricTextEl.removeAttribute('lang');

    if (lyrics?.translationLang) lyricTranslationEl.lang = lyrics.translationLang;
    else lyricTranslationEl.removeAttribute('lang');

    const line = activeLyric >= 0 ? lyrics?.lines[activeLyric] : undefined;
    const hasLyric = Boolean(line?.text);

    if (!hasLyric) {
      dock.removeAttribute('data-line');
      lyricTextEl.textContent = '';
      lyricTranslationEl.textContent = '';
    } else {
      dock.setAttribute('data-line', '');
      lyricTextEl.textContent = line!.text;
      lyricTranslationEl.textContent = translated && line!.translation ? line!.translation : '';
      if (!prefersReducedMotion() && shown && lastShown && activeLyric !== lastLyricIndex) {
        lyricWrap.animate(
          [
            { opacity: 0, translate: '0 4px' },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
    }

    lastLyricIndex = activeLyric;
    lastShown = shown;
  };

  playButton.addEventListener('click', () => store.togglePlay());
  nextButton.addEventListener('click', () => store.next(true));
  returnButton.addEventListener('click', () => {
    if (store.returnToCard()) return;
    const { source } = store.getSnapshot();
    if (!source) return;
    const targetHref = source.id === 'home' ? homeLocalePath(activeLocale()) : source.href;
    if (targetHref && targetHref !== location.pathname) {
      void navigate(targetHref);
    }
  });

  store.subscribe(render);
  render(store.getSnapshot());

  // Re-sync localized labels and translation visibility after every client-router swap.
  document.addEventListener('astro:page-load', () => {
    render(store.getSnapshot());
  });
}
