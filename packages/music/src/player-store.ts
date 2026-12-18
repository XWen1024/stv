import { activeLine } from './timeline';
import type { Track } from './track';
import { PlayerState, YouTubeEmbed } from './youtube-embed';

/** Identifies the surface or page that owns a loaded track or playlist. */
export interface MusicSource {
  /** Stable id: `'home'` for the homepage playlist, or `post:<slug>` / `page:<id>` / pathname. */
  id: string;
  /** Path to navigate back to when the user clicks the floating dock from another page. */
  href: string;
}

/** Immutable snapshot of global playback state, safe for `useSyncExternalStore`. */
export interface MusicPlayerSnapshot {
  readonly tracks: readonly Track[];
  readonly index: number;
  readonly track: Track | null;
  readonly source: MusicSource | null;
  readonly started: boolean;
  readonly playing: boolean;
  readonly error: boolean;
  readonly activeLyric: number;
  /** True when the inline card for the currently active track is visible in the viewport. */
  readonly activeCardVisible: boolean;
  /** Latest known playback position in seconds. */
  readonly currentTime: number;
}

interface CardRegistration {
  trackId: string;
  visible: boolean;
  onReturn?: () => void;
}

type SnapshotListener = (snapshot: MusicPlayerSnapshot) => void;
type TimeListener = (time: number, duration: number) => void;

const STORE_KEY = '__stvMusicPlayerStore';

/**
 * Process-wide singleton controller for persistent music playback across
 * Astro client-router navigations. Holds a single `YouTubeEmbed` inside a
 * persistent DOM host so audio never interrupts when switching between the
 * homepage, blog, posts, archive, and info pages.
 */
export class MusicPlayerStore {
  private host: HTMLElement | null = null;
  private embed: YouTubeEmbed | null = null;
  private wantsPlay = false;
  private frame = 0;

  private tracks: readonly Track[] = [];
  private index = 0;
  private source: MusicSource | null = null;
  private started = false;
  private playing = false;
  private error = false;
  private activeLyric = -1;
  private currentTime = 0;

  private readonly cards = new Map<string, CardRegistration>();
  private readonly listeners = new Set<SnapshotListener>();
  private readonly timeListeners = new Set<TimeListener>();
  private snapshot: MusicPlayerSnapshot = this.buildSnapshot();

  getSnapshot(): MusicPlayerSnapshot {
    return this.snapshot;
  }

  /** Attaches the persistent DOM container that holds the YouTube iframe. */
  attachHost(host: HTMLElement): void {
    if (this.host === host) return;
    this.host = host;
    if (this.embed && this.embed.frame.parentElement !== host) {
      host.append(this.embed.frame);
    }
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeTime(listener: TimeListener): () => void {
    this.timeListeners.add(listener);
    return () => {
      this.timeListeners.delete(listener);
    };
  }

  /**
   * Preloads the iframe for a track/playlist when nothing has started yet.
   * Never interrupts playback if another track is already active.
   */
  preload(tracks: readonly Track[], index: number, source: MusicSource): void {
    if (this.started || this.embed || tracks.length === 0) return;
    const clamped = Math.max(0, Math.min(index, tracks.length - 1));
    const target = tracks[clamped];
    if (!target) return;
    this.tracks = tracks;
    this.index = clamped;
    this.source = source;
    this.error = false;
    this.activeLyric = -1;
    this.currentTime = 0;
    this.ensureEmbed(target);
    this.emit();
  }

  /**
   * Loads and optionally starts playing a track or playlist from a card.
   * Reuses the single persistent `YouTubeEmbed` so no iframe is recreated.
   */
  playSource(tracks: readonly Track[], index: number, source: MusicSource, autoPlay = true): void {
    if (tracks.length === 0) return;
    const clamped = ((index % tracks.length) + tracks.length) % tracks.length;
    const target = tracks[clamped];
    if (!target) return;

    const sameSource = this.source?.id === source.id;
    const sameTrack = sameSource && this.tracks[this.index]?.id === target.id;

    this.tracks = tracks;
    this.index = clamped;
    this.source = source;

    if (sameTrack && this.embed) {
      if (autoPlay && !this.playing) {
        this.wantsPlay = true;
        this.playing = true;
        this.started = true;
        this.error = false;
        this.embed.play();
        this.emit();
        this.scheduleTick();
      } else if (!autoPlay && this.playing) {
        this.wantsPlay = false;
        this.playing = false;
        this.embed.pause();
        this.emit();
      }
      return;
    }

    this.activeLyric = -1;
    this.error = false;
    this.currentTime = 0;
    this.emitTime(0, target.duration);

    if (this.embed) {
      this.wantsPlay = autoPlay;
      this.playing = autoPlay;
      if (autoPlay) this.started = true;
      this.embed.load(target.id, autoPlay);
      this.emit();
      this.scheduleTick();
      return;
    }

    const created = this.ensureEmbed(target);
    if (created && autoPlay) {
      this.wantsPlay = true;
      this.playing = true;
      this.started = true;
      created.play();
      this.emit();
      this.scheduleTick();
    } else {
      this.emit();
    }
  }

  /** Toggles play/pause on the currently active track. */
  togglePlay(): void {
    const track = this.currentTrack();
    if (!track) return;
    const embed = this.ensureEmbed(track);
    if (!embed) return;

    if (this.playing) {
      this.wantsPlay = false;
      this.playing = false;
      embed.pause();
      this.emit();
      return;
    }

    this.wantsPlay = true;
    this.playing = true;
    this.started = true;
    this.error = false;
    embed.play();
    this.emit();
    this.scheduleTick();
  }

  /** Switches to another track within the currently active playlist. */
  selectTrack(nextIndex: number, autoPlay = true): void {
    if (this.tracks.length === 0 || !this.source) return;
    this.playSource(this.tracks, nextIndex, this.source, autoPlay);
  }

  next(autoPlay = true): void {
    if (this.tracks.length <= 1) return;
    this.selectTrack(this.index + 1, autoPlay);
  }

  previous(autoPlay = true): void {
    if (this.tracks.length <= 1) return;
    this.selectTrack(this.index - 1, autoPlay);
  }

  /** Seeks the active track (or loads a specific source first) and starts playing. */
  seek(seconds: number, target?: { tracks: readonly Track[]; index: number; source: MusicSource }): void {
    if (target) {
      const targetTrack = target.tracks[target.index];
      const isActive = this.source?.id === target.source.id && this.currentTrack()?.id === targetTrack?.id;
      if (!isActive) {
        this.playSource(target.tracks, target.index, target.source, true);
      }
    }

    const track = this.currentTrack();
    if (!track) return;
    const embed = this.ensureEmbed(track);
    if (!embed) return;

    const clamped = Math.max(0, Math.min(seconds, track.duration || seconds));
    embed.seek(clamped);
    this.updateFrame(clamped);
    if (!this.playing) {
      this.wantsPlay = true;
      this.playing = true;
      this.started = true;
      embed.play();
      this.emit();
      this.scheduleTick();
    }
  }

  /** Updates visibility of a mounted inline player card on the current page. */
  setCardVisibility(sourceId: string, trackId: string, visible: boolean, onReturn?: () => void): void {
    this.cards.set(sourceId, { trackId, visible, onReturn });
    this.emit();
  }

  /** Removes a card registration when its page unmounts; playback continues uninterrupted. */
  clearCard(sourceId: string): void {
    if (this.cards.delete(sourceId)) {
      this.emit();
    }
  }

  /**
   * Scrolls back to the active card if it is mounted on the current page.
   * Returns `true` if handled in-page, or `false` if the caller should navigate to `source.href`.
   */
  returnToCard(): boolean {
    if (!this.source) return false;
    const registration = this.cards.get(this.source.id);
    if (registration?.onReturn) {
      registration.onReturn();
      return true;
    }
    return false;
  }

  private currentTrack(): Track | null {
    return this.tracks[this.index] ?? null;
  }

  private isActiveCardVisible(): boolean {
    if (!this.source) return false;
    const track = this.currentTrack();
    if (!track) return false;
    const reg = this.cards.get(this.source.id);
    return Boolean(reg && reg.visible && reg.trackId === track.id);
  }

  private buildSnapshot(): MusicPlayerSnapshot {
    return {
      tracks: this.tracks,
      index: this.index,
      track: this.currentTrack(),
      source: this.source,
      started: this.started,
      playing: this.playing,
      error: this.error,
      activeLyric: this.activeLyric,
      activeCardVisible: this.isActiveCardVisible(),
      currentTime: this.currentTime,
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  private emitTime(time: number, duration: number): void {
    for (const listener of this.timeListeners) {
      listener(time, duration);
    }
  }

  private updateFrame(time: number): void {
    const track = this.currentTrack();
    if (!track) return;
    this.currentTime = time;
    this.emitTime(time, track.duration);
    const lines = track.lyrics?.lines;
    if (lines && lines.length > 0) {
      const nextLine = activeLine(lines, time);
      if (nextLine !== this.activeLyric) {
        this.activeLyric = nextLine;
        this.emit();
      }
    }
  }

  private scheduleTick(): void {
    const tick = () => {
      if (!this.embed) return;
      this.updateFrame(this.embed.currentTime);
      this.frame = this.embed.playing ? requestAnimationFrame(tick) : 0;
    };
    cancelAnimationFrame(this.frame);
    tick();
  }

  private ensureEmbed(initialTrack: Track): YouTubeEmbed | null {
    if (this.embed) return this.embed;
    if (!this.host && typeof document !== 'undefined') {
      this.host = document.querySelector<HTMLElement>('[data-music-iframe-host]');
    }
    if (!this.host) return null;

    const embed = new YouTubeEmbed(initialTrack.id, `${initialTrack.title} · ${initialTrack.artist}`, {
      onState: (state) => {
        if (state === PlayerState.Playing) {
          this.started = true;
          this.error = false;
        }
        if (state === PlayerState.Ended) {
          const nextIndex = this.index + 1;
          const nextTrack = this.tracks[nextIndex];
          if (nextTrack) {
            this.index = nextIndex;
            this.activeLyric = -1;
            this.wantsPlay = true;
            this.error = false;
            this.playing = true;
            this.currentTime = 0;
            this.emitTime(0, nextTrack.duration);
            embed.load(nextTrack.id, true);
            this.emit();
            this.scheduleTick();
            return;
          }
        }
        if (
          state === PlayerState.Playing ||
          state === PlayerState.Paused ||
          state === PlayerState.Ended
        ) {
          this.wantsPlay = false;
        }
        this.playing = this.wantsPlay || embed.playing;
        this.emit();
        this.scheduleTick();
      },
      onError: () => {
        this.wantsPlay = false;
        this.playing = false;
        this.error = true;
        this.emit();
      },
    });

    this.embed = embed;
    this.host.append(embed.frame);
    return embed;
  }
}

/** Returns the browser-tab singleton `MusicPlayerStore`. */
export function getMusicPlayerStore(): MusicPlayerStore {
  const scope = globalThis as typeof globalThis & { [STORE_KEY]?: MusicPlayerStore };
  if (!scope[STORE_KEY]) {
    scope[STORE_KEY] = new MusicPlayerStore();
  }
  return scope[STORE_KEY];
}
