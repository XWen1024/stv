'use client'

import { useEffect, useState } from 'react'
import type { Track } from '@/entities/playlist'
import {
  fetchTrack,
  getCachedPlaylist,
  listPlaylistEntries,
  setCachedPlaylist
} from '../api/playlist'

/**
 * Loads the homepage playlist from GitHub `music` issues (sharing the request
 * with moments) and resolves each track via `/api/music/<id>`. Returns cached
 * tracks immediately when returning to the homepage via client navigation.
 */
export function usePlaylist(): Track[] {
  const [tracks, setTracks] = useState<Track[]>([])

  useEffect(() => {
    const cached = getCachedPlaylist()
    if (cached && cached.length > 0) {
      setTracks(cached)
      return
    }

    const controller = new AbortController()
    let active = true

    async function load() {
      const entries = await listPlaylistEntries()
      if (!active || entries.length === 0) return

      const resolved = await Promise.all(
        entries.map((entry) => fetchTrack(entry.videoId, controller.signal))
      )
      if (!active) return
      const valid = resolved.filter((track): track is Track => track !== null)
      if (valid.length > 0) setCachedPlaylist(valid)
      setTracks(valid)
    }

    load().catch((error: unknown) => {
      if (active) console.error('Could not load playlist.', error)
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [])

  return tracks
}
