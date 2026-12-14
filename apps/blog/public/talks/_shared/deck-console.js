/**
 * The console every /talks deck shares: Esc opens an overview of all slides,
 * with settings and remote control. The console is the site's page
 * `/talks/console/<locale>/`, shown in a same-origin frame over the deck;
 * this module is the deck's side of it.
 *
 * Usage (ES module, main view only, not the presenter window):
 *
 *   import { mountDeckConsole } from '/talks/_shared/deck-console.js';
 *   const deckConsole = mountDeckConsole({
 *     locale: 'zh',
 *     stage: deckElement,            // the fixed-size element the slides sit in
 *     size: { width: 1920, height: 1080 },
 *     slides: [...sections],         // in order
 *     index: () => current,          // 0-based
 *     go: (i) => go(i),
 *     step: (delta) => step(delta),  // -1 | 1, lets scenes consume beats
 *     options: {                     // optional: settings the deck supports
 *       notes: { get: () => bool, set: (on) => {} },
 *       progress: { get, set },
 *       clickToAdvance: { get, set },
 *       reducedMotion: { get, set },
 *     },
 *     actions: { presenter: () => {}, replay: () => {} }, // optional
 *     still: async (slide) => element | null,              // optional
 *   });
 *   // after every slide change:
 *   deckConsole.changed();
 *
 * The console reads `window.talkDeck` (the host object below) from its
 * frame. Settings are kept per browser in localStorage and applied here
 * when the deck loads, before the console has ever opened. While a remote
 * control session is active the frame is restored on reload, hidden, so
 * the phone stays connected.
 *
 * `still` is for slides whose content a script draws (demo scenes): it
 * returns a detached copy of the slide at its finished frame, or null when
 * the markup alone shows it. The module asks for every slide once, one at a
 * time, after the deck loads, and previews use those copies.
 */

const OPTION_KEYS = ['notes', 'progress', 'clickToAdvance', 'reducedMotion', 'hideCursor'];
const SETTINGS_KEY = 'talks:deck-console:settings';
const KEEP_KEY = 'talks:deck-console:keep';
const LOCALE_STORAGE_KEY = 'locale';
const SUPPORTED_LOCALES = ['en', 'ja', 'zh'];
const FRAME_ID = 'talks-deck-console';
const CURSOR_IDLE_MS = 2000;
const IDLE_ATTR = 'data-deck-idle';

/**
 * Redirects first-time visitors to the edition matching their browser language
 * before deck scripts mount the guide or advance slides. Mirrors LocaleScript.
 */
function redirectToPreferredLocale() {
  if (new URLSearchParams(location.search).has('presenter')) return;
  if (/bot|crawl|spider|slurp|lighthouse|google-inspectiontool/i.test(navigator.userAgent)) return;
  let stored = null;
  try {
    stored = localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return;
  }
  if (stored && SUPPORTED_LOCALES.includes(stored)) return;

  const normalize = (tag) => {
    const base = tag ? String(tag).trim().toLowerCase().split(/[-_]/)[0] : '';
    return SUPPORTED_LOCALES.includes(base) ? base : null;
  };

  const targets = {};
  for (const link of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) {
    const href = link.getAttribute('href');
    const hreflang = link.getAttribute('hreflang');
    if (!href || !hreflang || hreflang.toLowerCase() === 'x-default') continue;
    const locale = normalize(hreflang);
    if (!locale) continue;
    try {
      targets[locale] = new URL(href, location.href).pathname;
    } catch {}
  }
  if (Object.keys(targets).length < 2) return;

  const current = normalize(document.documentElement.lang);
  const browser = navigator.languages?.length
    ? navigator.languages
    : navigator.language
      ? [navigator.language]
      : [];

  for (const tag of browser) {
    const preferred = normalize(tag);
    if (!preferred || !targets[preferred]) continue;
    if (preferred === current || targets[preferred] === location.pathname) return;
    location.replace(targets[preferred] + location.search + location.hash);
    return;
  }
}

redirectToPreferredLocale();

/** The frame's accessible name, per supported locale. */
const STRINGS = {
  en: { frame: 'Slide overview and settings' },
  zh: { frame: '幻灯片总览与设置' },
  ja: { frame: 'スライド一覧と設定' },
};

let mounted = false;

/**
 * @param {object} adapter see the module comment
 * @returns {{ changed: () => void }}
 */
export function mountDeckConsole(adapter) {
  for (const name of ['go', 'step', 'index']) {
    if (typeof adapter?.[name] !== 'function') throw new TypeError(`mountDeckConsole: \`${name}\` must be a function`);
  }
  if (!(adapter.stage instanceof Element)) throw new TypeError('mountDeckConsole: `stage` must be an element');
  if (!Array.isArray(adapter.slides) || adapter.slides.length === 0) throw new TypeError('mountDeckConsole: `slides` must list the slides');
  if (mounted) throw new Error('mountDeckConsole: already mounted');
  mounted = true;

  if (!STRINGS[adapter.locale]) throw new TypeError(`mountDeckConsole: \`locale\` must be one of ${Object.keys(STRINGS).join(', ')}`);
  const { locale } = adapter;
  const listeners = { slide: new Set(), view: new Set(), stills: new Set() };
  const stills = new Map();
  const emit = (type, value) => listeners[type].forEach((fn) => fn(value));

  const options = { ...adapter.options, hideCursor: cursorOption() };
  const stored = readSettings();
  for (const key of OPTION_KEYS) {
    if (options[key] && typeof stored[key] === 'boolean') options[key].set(stored[key]);
  }

  let frame = null;
  let view = null;

  const host = {
    version: 1,
    locale,
    stage: adapter.stage,
    size: adapter.size ?? { width: adapter.stage.offsetWidth, height: adapter.stage.offsetHeight },
    slides: adapter.slides,
    index: () => adapter.index(),
    go: (i) => adapter.go(i),
    step: (delta) => adapter.step(delta),
    /** The settings this deck offers, by key. */
    optionKeys: () => OPTION_KEYS.filter((key) => options[key]),
    getOption: (key) => Boolean(options[key]?.get()),
    setOption(key, value) {
      if (!options[key]) throw new Error(`deck console: no option "${key}"`);
      options[key].set(Boolean(value));
      writeSettings({ ...readSettings(), [key]: Boolean(value) });
    },
    actionKeys: () => Object.keys(adapter.actions ?? {}),
    run(action) {
      const fn = adapter.actions?.[action];
      if (typeof fn !== 'function') throw new Error(`deck console: no action "${action}"`);
      fn();
    },
    /** The slide at its finished frame, when the deck drew one (see `still`). */
    still: (i) => stills.get(i) ?? null,
    /** `slide` fires with the new index, `view` with the open view or null, `stills` when the stills are ready. */
    on(type, fn) {
      listeners[type].add(fn);
      return () => listeners[type].delete(fn);
    },
    view: () => view,
    open(next = 'overview') {
      view = next;
      ensureFrame().hidden = false;
      frame.contentWindow?.focus();
      emit('view', view);
    },
    close() {
      if (!view) return;
      view = null;
      if (frame) frame.hidden = true;
      window.focus();
      emit('view', null);
    },
    /** Keep the console loaded across reloads of this tab (an active remote session). */
    keepAlive(on) {
      if (on) sessionStorage.setItem(KEEP_KEY, '1');
      else sessionStorage.removeItem(KEEP_KEY);
    },
  };
  window.talkDeck = host;

  function ensureFrame() {
    if (frame) return frame;
    frame = document.createElement('iframe');
    frame.id = FRAME_ID;
    frame.title = STRINGS[locale].frame;
    frame.src = `/talks/console/${locale}/`;
    frame.allow = 'fullscreen; screen-wake-lock';
    frame.hidden = true;
    frame.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;padding:0;z-index:2147483000;background:transparent;color-scheme:dark';
    const sheet = document.createElement('style');
    sheet.textContent = `#${FRAME_ID}[hidden]{display:none!important}`;
    document.head.append(sheet);
    document.body.append(frame);
    return frame;
  }

  addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || view || event.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      host.open('overview');
    },
    true,
  );

  // In element full screen, browsers take Esc to leave it. Where the
  // Keyboard Lock API exists, hold Esc for the deck instead (a long press
  // still leaves full screen).
  document.addEventListener('fullscreenchange', () => {
    const keyboard = navigator.keyboard;
    if (!keyboard?.lock) return;
    if (document.fullscreenElement) keyboard.lock(['Escape']).catch((error) => console.warn('deck console: Esc stays with full screen', error));
    else keyboard.unlock();
  });

  if (sessionStorage.getItem(KEEP_KEY) === '1') ensureFrame();

  if (typeof adapter.still === 'function') {
    const drawStills = async () => {
      for (const [i, slide] of adapter.slides.entries()) {
        const copy = await adapter.still(slide);
        if (copy) stills.set(i, copy);
      }
      emit('stills', stills.size);
    };
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1000));
    idle(() => drawStills().catch((error) => console.error('deck console: stills', error)));
  }

  return { changed: () => emit('slide', adapter.index()) };
}

/** Hides the pointer after a moment without movement, while enabled. */
function cursorOption() {
  let on = false;
  let timer = 0;
  const root = document.documentElement;
  const sheet = document.createElement('style');
  sheet.textContent = `html[${IDLE_ATTR}], html[${IDLE_ATTR}] * { cursor: none !important; }`;
  document.head.append(sheet);
  const wake = () => {
    root.removeAttribute(IDLE_ATTR);
    clearTimeout(timer);
    if (on) timer = setTimeout(() => root.setAttribute(IDLE_ATTR, ''), CURSOR_IDLE_MS);
  };
  addEventListener('pointermove', wake, { passive: true });
  return {
    get: () => on,
    set(value) {
      on = value;
      wake();
    },
  };
}

/** Settings this module wrote: an object of booleans by option key. */
function readSettings() {
  return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
}

function writeSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
