'use client'

import { getMusicPlayerStore, type MusicPlayerSnapshot } from '@stv/music/player-store'
import {
  ArrowUpRight,
  ChevronDown,
  ListMusic,
  Pause,
  Play,
  SkipBack,
  SkipForward
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { clock, hasTranslation, showsTranslation, type Track } from '@/entities/playlist'
import { getCopy, localePath, type Locale } from '@/shared/i18n'
import { EASE_OUT } from '@/shared/lib'
import { YouTubeMusicIcon } from '@/shared/ui/brand'
import { usePlaylist } from '../model/use-playlist'

/** How far ahead of the viewport to preload the YouTube iframe. */
const PRELOAD_MARGIN = '400px'
/** Where the sung line sits in the lyrics viewport, as a share of its height. */
const LYRICS_FOCUS = 0.38
const HOME_SOURCE_ID = 'home'

const EXTERNAL_LINK = { target: '_blank', rel: 'noopener noreferrer' } as const

const SERVER_SNAPSHOT: MusicPlayerSnapshot = {
  tracks: [],
  index: 0,
  track: null,
  source: null,
  started: false,
  playing: false,
  error: false,
  activeLyric: -1,
  activeCardVisible: false,
  currentTime: 0
}

/**
 * The homepage playlist player, placed directly under the intro bio.
 * Connects to the site-wide persistent `MusicPlayerStore` so playback and the
 * floating bottom capsule continue uninterrupted across every route.
 */
export function HomeMusicPlayer({ locale }: { locale: Locale }) {
  const tracks = usePlaylist()
  if (tracks.length === 0) return null
  return <PlaylistCard tracks={tracks} locale={locale} />
}

function PlaylistCard({ tracks, locale }: { tracks: readonly Track[]; locale: Locale }) {
  const copy = getCopy(locale).music
  const reduceMotion = useReducedMotion()
  const titleId = useId()
  const playlistId = useId()
  const store = getMusicPlayerStore()

  const snapshot = useSyncExternalStore(
    useCallback((listener) => store.subscribe(listener), [store]),
    () => store.getSnapshot(),
    () => SERVER_SNAPSHOT
  )

  const isHomeActive = snapshot.source?.id === HOME_SOURCE_ID
  const [localIndex, setLocalIndex] = useState(() =>
    isHomeActive ? Math.min(snapshot.index, Math.max(tracks.length - 1, 0)) : 0
  )
  const [playlistOpen, setPlaylistOpen] = useState(false)

  const index = isHomeActive ? Math.min(snapshot.index, Math.max(tracks.length - 1, 0)) : localIndex
  const track = tracks[index] ?? tracks[0]!
  const started = isHomeActive && snapshot.started
  const playing = isHomeActive && snapshot.playing
  const error = isHomeActive && snapshot.error
  const activeLyric = isHomeActive ? snapshot.activeLyric : -1

  const hasMultiple = tracks.length > 1
  const lyrics = track.lyrics
  const lyricLang = lyrics && lyrics.lang !== 'und' ? lyrics.lang : undefined
  const translated = lyrics ? hasTranslation(lyrics) : false
  const showTranslation =
    translated && lyrics?.translationLang
      ? showsTranslation(lyrics.lang, lyrics.translationLang, locale)
      : false

  const cardRef = useRef<HTMLElement>(null)
  const sliderRef = useRef<HTMLInputElement>(null)
  const elapsedRef = useRef<HTMLSpanElement>(null)
  const lyricsViewportRef = useRef<HTMLDivElement>(null)
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([])
  const draggingRef = useRef(false)
  const cardVisibleRef = useRef(true)
  const activeLyricRef = useRef(activeLyric)

  useEffect(() => {
    activeLyricRef.current = activeLyric
  }, [activeLyric])

  const updateProgressDom = useCallback((time: number, duration: number) => {
    if (draggingRef.current) return
    const slider = sliderRef.current
    if (slider) {
      slider.value = String(time)
      slider.style.setProperty('--value', String(duration ? Math.min(time / duration, 1) : 0))
    }
    if (elapsedRef.current) {
      elapsedRef.current.textContent = clock(time)
    }
  }, [])

  const placeLyrics = useCallback((lineIndex: number) => {
    const viewport = lyricsViewportRef.current
    if (!viewport) return
    const line = lineRefs.current[Math.max(lineIndex, 0)]
    if (!line) return
    const offset = viewport.clientHeight * LYRICS_FOCUS - (line.offsetTop + line.offsetHeight / 2)
    viewport.style.setProperty(
      '--offset',
      `${Math.min(offset, viewport.clientHeight * LYRICS_FOCUS)}px`
    )
  }, [])

  const handleReturn = useCallback(() => {
    cardRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'instant' : 'smooth',
      block: 'center'
    })
    cardRef.current?.querySelector<HTMLButtonElement>('[data-home-music-play]')?.focus({
      preventScroll: true
    })
  }, [reduceMotion])

  const source = useCallback(() => ({ id: HOME_SOURCE_ID, href: localePath(locale) }), [locale])

  // Subscribe to high-frequency playback time updates without re-rendering React every frame.
  useEffect(() => {
    if (isHomeActive) {
      updateProgressDom(snapshot.currentTime, track.duration)
    } else {
      updateProgressDom(0, track.duration)
    }

    return store.subscribeTime((time, duration) => {
      const current = store.getSnapshot()
      if (current.source?.id === HOME_SOURCE_ID && current.track?.id === track.id) {
        updateProgressDom(time, duration || track.duration)
      }
    })
  }, [isHomeActive, snapshot.currentTime, store, track.duration, track.id, updateProgressDom])

  // Preload iframe when card nears viewport (only if nothing else is playing),
  // and sync card visibility to the persistent dock.
  useEffect(() => {
    const card = cardRef.current
    if (!card) return

    const preload = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          store.preload(tracks, index, source())
          preload.disconnect()
        }
      },
      { rootMargin: PRELOAD_MARGIN }
    )

    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry) return
      cardVisibleRef.current = entry.isIntersecting
      store.setCardVisibility(HOME_SOURCE_ID, track.id, entry.isIntersecting, handleReturn)
    })

    preload.observe(card)
    visibility.observe(card)
    store.setCardVisibility(HOME_SOURCE_ID, track.id, cardVisibleRef.current, handleReturn)

    return () => {
      preload.disconnect()
      visibility.disconnect()
      store.clearCard(HOME_SOURCE_ID)
    }
  }, [handleReturn, index, source, store, track.id, tracks])

  // Keep the active lyric line positioned as it changes or as the viewport resizes.
  useEffect(() => {
    placeLyrics(activeLyric)
  }, [activeLyric, index, placeLyrics])

  useEffect(() => {
    const viewport = lyricsViewportRef.current
    if (!viewport) return
    const observer = new ResizeObserver(() => placeLyrics(activeLyricRef.current))
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [index, placeLyrics])

  useEffect(() => {
    lineRefs.current = []
  }, [track.id])

  const selectTrack = useCallback(
    (nextIndex: number, autoPlay: boolean) => {
      const wrapped = ((nextIndex % tracks.length) + tracks.length) % tracks.length
      setLocalIndex(wrapped)
      const nextTrack = tracks[wrapped]
      if (!nextTrack) return
      store.playSource(tracks, wrapped, source(), autoPlay)
      store.setCardVisibility(HOME_SOURCE_ID, nextTrack.id, cardVisibleRef.current, handleReturn)
    },
    [handleReturn, source, store, tracks]
  )

  const togglePlay = useCallback(() => {
    if (store.getSnapshot().source?.id === HOME_SOURCE_ID) {
      store.togglePlay()
      return
    }
    store.playSource(tracks, index, source(), true)
    store.setCardVisibility(HOME_SOURCE_ID, track.id, cardVisibleRef.current, handleReturn)
  }, [handleReturn, index, source, store, track.id, tracks])

  const seek = useCallback(
    (seconds: number) => {
      store.seek(seconds, { tracks, index, source: source() })
      store.setCardVisibility(HOME_SOURCE_ID, track.id, cardVisibleRef.current, handleReturn)
    },
    [handleReturn, index, source, store, track.id, tracks]
  )

  return (
    <motion.section
      ref={cardRef}
      className="home-player mt-8 material-panel"
      data-material="raised"
      data-started={started ? '' : undefined}
      data-playing={playing ? '' : undefined}
      data-error={error ? '' : undefined}
      data-show-translation={showTranslation ? '' : undefined}
      aria-labelledby={titleId}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0.15 : 0.45, ease: EASE_OUT }}
    >
      <div className="home-player-head">
        <div className="home-player-art">
          {track.artwork && (
            <img
              src={track.artwork.src}
              width={track.artwork.width}
              height={track.artwork.height}
              alt=""
              decoding="async"
            />
          )}
        </div>

        <div className="home-player-info">
          <a id={titleId} className="home-player-title" href={track.url} {...EXTERNAL_LINK}>
            <span className="home-player-title-text">{track.title}</span>
            <YouTubeMusicIcon className="home-player-brand" />
          </a>
          <p className="home-player-artist">{track.artist}</p>
        </div>

        <div className="home-player-controls">
          {hasMultiple && (
            <button
              type="button"
              className="home-player-skip"
              aria-label={copy.previous}
              onClick={() => selectTrack(index - 1, playing || started)}
            >
              <SkipBack className="size-4 fill-current" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="home-player-play"
            data-home-music-play
            aria-label={playing ? copy.pause : copy.play}
            onClick={togglePlay}
          >
            <Play className="icon-play size-[18px] fill-current" aria-hidden="true" />
            <Pause className="icon-pause size-[18px] fill-current" aria-hidden="true" />
          </button>

          {hasMultiple && (
            <button
              type="button"
              className="home-player-skip"
              aria-label={copy.next}
              onClick={() => selectTrack(index + 1, playing || started)}
            >
              <SkipForward className="size-4 fill-current" aria-hidden="true" />
            </button>
          )}

          <a className="home-player-listen pressable" href={track.url} {...EXTERNAL_LINK}>
            {copy.listen}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="home-player-progress">
        <span className="home-player-time tabular-nums" ref={elapsedRef}>
          {clock(0)}
        </span>
        <input
          ref={sliderRef}
          className="home-player-slider"
          type="range"
          min={0}
          max={track.duration}
          step={0.1}
          defaultValue={0}
          aria-label={copy.seek}
          onInput={(event) => {
            draggingRef.current = true
            const value = Number(event.currentTarget.value)
            event.currentTarget.style.setProperty(
              '--value',
              String(track.duration ? value / track.duration : 0)
            )
            if (elapsedRef.current) elapsedRef.current.textContent = clock(value)
          }}
          onChange={(event) => {
            draggingRef.current = false
            seek(Number(event.currentTarget.value))
          }}
        />
        <span className="home-player-time tabular-nums">{clock(track.duration)}</span>
      </div>

      <p className="home-player-unavailable">{copy.unavailable}</p>

      {lyrics && (
        <div className="home-player-lyrics-fold">
          <div className="home-player-fold-inner">
            <div
              ref={lyricsViewportRef}
              className="home-player-lyrics"
              role="region"
              aria-label={copy.lyrics}
            >
              <ol className="home-player-lines">
                {lyrics.lines.map((line, lineIndex) => (
                  <li key={`${track.id}-${lineIndex}-${line.time}`}>
                    <button
                      ref={(element) => {
                        lineRefs.current[lineIndex] = element
                      }}
                      type="button"
                      className={line.text ? 'home-player-line' : 'home-player-line gap'}
                      tabIndex={-1}
                      aria-current={activeLyric === lineIndex ? 'true' : undefined}
                      onClick={() => seek(line.time)}
                    >
                      {line.text ? (
                        <>
                          <span className="home-player-line-text" lang={lyricLang}>
                            {line.text}
                          </span>
                          {translated && line.translation && (
                            <span
                              className="home-player-line-translation"
                              lang={lyrics.translationLang}
                            >
                              {line.translation}
                            </span>
                          )}
                        </>
                      ) : (
                        <span aria-hidden="true">···</span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {hasMultiple && (
        <div className="home-player-playlist" data-open={playlistOpen ? '' : undefined}>
          <button
            type="button"
            className="home-player-playlist-toggle"
            aria-expanded={playlistOpen}
            aria-controls={playlistId}
            aria-label={playlistOpen ? copy.hidePlaylist : copy.showPlaylist}
            onClick={() => setPlaylistOpen((open) => !open)}
          >
            <span className="flex items-center gap-2">
              <ListMusic className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="text-xs font-medium text-muted-foreground">{copy.playlist}</span>
            </span>
            <span className="flex items-center gap-1.5 text-xs text-faint tabular-nums">
              <span>
                {index + 1} / {tracks.length}
              </span>
              <ChevronDown className="home-player-playlist-chevron size-3.5" aria-hidden="true" />
            </span>
          </button>

          <div id={playlistId} className="home-player-playlist-fold">
            <div className="home-player-fold-inner">
              <ol className="home-player-playlist-list">
                {tracks.map((item, itemIndex) => {
                  const isCurrent = itemIndex === index
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="home-player-playlist-item list-row"
                        aria-current={isCurrent ? 'true' : undefined}
                        onClick={() => {
                          if (isCurrent) togglePlay()
                          else selectTrack(itemIndex, true)
                        }}
                      >
                        <span className="home-player-playlist-index tabular-nums">
                          {itemIndex + 1}
                        </span>
                        <span className="home-player-playlist-thumb">
                          {item.artwork && (
                            <img
                              src={item.artwork.src}
                              width={32}
                              height={32}
                              alt=""
                              decoding="async"
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1 text-start">
                          <span className="home-player-playlist-title">{item.title}</span>
                          <span className="home-player-playlist-artist">{item.artist}</span>
                        </span>
                        <span className="shrink-0 text-xs text-faint tabular-nums">
                          {clock(item.duration)}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>
          </div>
        </div>
      )}
    </motion.section>
  )
}
