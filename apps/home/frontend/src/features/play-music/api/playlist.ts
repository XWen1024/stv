import type { PlaylistEntry, Track } from '@/entities/playlist'
import { loadOwnerIssues } from '@/shared/api'

interface TrackEnvelope {
  success?: boolean
  data?: { track?: Track }
}

const trackCache = new Map<string, Track>()
let resolvedPlaylistCache: Track[] | null = null

/** Returns the previously resolved homepage playlist when already cached in memory. */
export function getCachedPlaylist(): Track[] | null {
  return resolvedPlaylistCache
}

/** Stores the resolved homepage playlist in memory across client-router navigations. */
export function setCachedPlaylist(tracks: Track[]): void {
  resolvedPlaylistCache = tracks
}

/**
 * The owner's open `music` issues, newest first, sharing the single GitHub
 * request with moments (`view-stories`).
 */
export async function listPlaylistEntries(): Promise<PlaylistEntry[]> {
  const { playlist } = await loadOwnerIssues()
  return playlist
}

/**
 * Resolves a YouTube video id into a `Track` (title, artist, duration, cover,
 * synced lyrics) via the site's Worker endpoint `/api/music/<id>`.
 */
export async function fetchTrack(videoId: string, signal?: AbortSignal): Promise<Track | null> {
  const cached = trackCache.get(videoId)
  if (cached) return cached

  try {
    const response = await fetch(`/api/music/${encodeURIComponent(videoId)}/`, {
      headers: { Accept: 'application/json' },
      signal
    })
    if (!response.ok) return null
    const envelope = (await response.json()) as TrackEnvelope
    const track = envelope.success && envelope.data?.track ? envelope.data.track : null
    if (track) trackCache.set(videoId, track)
    return track
  } catch {
    return null
  }
}
