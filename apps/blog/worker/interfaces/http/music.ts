import { isVideoId } from '@stv/music';
import { resolveTrack } from '../../application/music';
import { cached } from '../../infrastructure/cache';
import { fail, ok } from './respond';

/** `/api/music/<video id>` (with optional trailing slash to match `trailingSlash: 'always'`). */
export const MUSIC_ROUTE = /^\/api\/music\/([^/]+)\/?$/;

/** A week: a song's details and lyrics rarely change, and a miss costs several upstream requests. */
const TRACK_TTL = 604_800;

export function getTrack(request: Request, ctx: ExecutionContext, match: RegExpMatchArray): Promise<Response> | Response {
  const [, id] = match;
  if (!isVideoId(id)) return fail(400, 'BAD_REQUEST', 'Name a YouTube video id.');
  const url = new URL(request.url);
  return cached(url.origin + url.pathname, TRACK_TTL, async () => {
    const track = await resolveTrack(id);
    if (!track) return fail(404, 'SONG_NOT_FOUND', 'YouTube Music has no such song, or could not be reached.');
    return ok({ track });
  }, ctx);
}
