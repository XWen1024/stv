import { describe, expect, it, vi } from 'vitest';
import { MusicPlayerStore } from './player-store';
import type { Track } from './track';

const makeTrack = (id: string, title: string): Track => ({
  id,
  url: `https://music.youtube.com/watch?v=${id}`,
  title,
  artist: 'Artist',
  duration: 180,
  artwork: null,
  lyrics: null,
});

describe('MusicPlayerStore', () => {
  it('tracks active card visibility and keeps playback alive when a card unmounts', () => {
    const store = new MusicPlayerStore();
    const track = makeTrack('dQw4w9WgXcQ', 'Song One');
    const source = { id: 'home', href: '/' };

    const onReturn = vi.fn();
    store.setCardVisibility('home', track.id, true, onReturn);
    // Without an attached DOM host, state updates still reflect source/track selection cleanly.
    store.playSource([track], 0, source, true);

    expect(store.getSnapshot().track?.id).toBe(track.id);
    expect(store.getSnapshot().activeCardVisible).toBe(true);
    expect(store.returnToCard()).toBe(true);
    expect(onReturn).toHaveBeenCalledTimes(1);

    // Navigating away clears the card registration so the floating dock stays shown.
    store.clearCard('home');
    expect(store.getSnapshot().activeCardVisible).toBe(false);
    expect(store.getSnapshot().track?.id).toBe(track.id);
    expect(store.returnToCard()).toBe(false);
  });

  it('does not mark another page card as hiding the active track', () => {
    const store = new MusicPlayerStore();
    const homeTrack = makeTrack('aaaaaaaaaaa', 'Home Track');
    const postTrack = makeTrack('bbbbbbbbbbb', 'Post Track');

    store.playSource([homeTrack], 0, { id: 'home', href: '/' }, true);
    store.setCardVisibility('page:/blog/posts/demo/', postTrack.id, true);

    expect(store.getSnapshot().activeCardVisible).toBe(false);
  });
});
