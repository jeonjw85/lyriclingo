import { describe, expect, it } from 'vitest';
import { fetchVideoMeta, looksLikeYouTubeUrl, parseVideoId } from '../../server/src/services/youtube';

describe('parseVideoId', () => {
  it('extracts ids from supported URL forms and bare ids', () => {
    expect(parseVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s')).toBe('dQw4w9WgXcQ');
    expect(parseVideoId('https://youtu.be/dQw4w9WgXcQ?si=x')).toBe('dQw4w9WgXcQ');
    expect(parseVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseVideoId('youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });
  it('rejects other hosts and malformed input', () => {
    expect(parseVideoId('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseVideoId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(parseVideoId('despacito')).toBeNull();
    expect(parseVideoId('')).toBeNull();
    expect(looksLikeYouTubeUrl('https://youtu.be/x')).toBe(true);
    expect(looksLikeYouTubeUrl('despacito')).toBe(false);
  });
});

describe('fetchVideoMeta', () => {
  it('parses oEmbed JSON', async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ title: 'Song', author_name: 'Artist' }), { status: 200 })) as typeof fetch;
    expect(await fetchVideoMeta('dQw4w9WgXcQ', fetchFn)).toEqual({
      videoId: 'dQw4w9WgXcQ', title: 'Song', channel: 'Artist',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
    });
  });
  it('returns null for 404, non-JSON bodies, and network errors', async () => {
    expect(await fetchVideoMeta('dQw4w9WgXcQ', (async () => new Response('no', { status: 404 })) as typeof fetch)).toBeNull();
    // Review Focus #5
    expect(await fetchVideoMeta('dQw4w9WgXcQ', (async () => new Response('<html>oops</html>', { status: 200 })) as typeof fetch)).toBeNull();
    expect(await fetchVideoMeta('dQw4w9WgXcQ', (async () => { throw new TypeError('net'); }) as typeof fetch)).toBeNull();
  });
});
