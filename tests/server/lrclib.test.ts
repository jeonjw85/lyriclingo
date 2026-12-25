import { describe, expect, it } from 'vitest';
import {
  LrclibError,
  cleanArtist,
  cleanTitle,
  createLrclibClient,
  lyricsFromRecord,
  rankLrclibRecords,
  toAlternative,
  type LrclibRecord,
} from '../../server/src/services/lrclib';

const rec = (o: Partial<LrclibRecord> = {}): LrclibRecord => ({
  id: 1, trackName: 'Despacito', artistName: 'Luis Fonsi', albumName: '', duration: 282,
  instrumental: false, plainLyrics: 'Hola', syncedLyrics: '[00:01.00]Hola', ...o,
});

describe('cleanTitle / cleanArtist', () => {
  it('cleans video noise from titles', () => {
    expect(cleanTitle('Despacito (Official Video) [HD]')).toBe('Despacito');
    expect(cleanTitle('Shape of You - Official Music Video')).toBe('Shape of You');
    expect(cleanTitle('Lemon - Kenshi Yonezu')).toBe('Lemon - Kenshi Yonezu');
    expect(cleanTitle('SUPER STAR - feat. X')).toBe('SUPER STAR');
    expect(cleanTitle('夜に駆ける（Official Video）')).toBe('夜に駆ける');
  });
  it('cleans channel names', () => {
    expect(cleanArtist('Kenshi Yonezu - Topic')).toBe('Kenshi Yonezu');
    expect(cleanArtist('LuisFonsiVEVO')).toBe('LuisFonsi');
    expect(cleanArtist('Official HIGE DANdism')).toBe('Official HIGE DANdism');
  });
});

describe('rankLrclibRecords', () => {
  it('excludes instrumentals and records without lyrics', () => {
    const out = rankLrclibRecords([
      rec({ id: 1, instrumental: true }),
      rec({ id: 2, syncedLyrics: '', plainLyrics: '' }),
    ], { title: 'Despacito', durationSec: 282 });
    expect(out).toEqual([]);
  });
  it('prefers synced, close duration, and matching title/artist', () => {
    const out = rankLrclibRecords([
      rec({ id: 1, syncedLyrics: '' }),
      rec({ id: 2, duration: 150 }),
      rec({ id: 3, trackName: 'Completely Different Song' }),
      rec({ id: 4, duration: 280 }),
    ], { title: 'Despacito (Official Video)', artist: 'Luis Fonsi', durationSec: 282 });
    // 점수: 4)=195, 3)=165(제목 불일치), 2)=95(긴 길이 차이), 1)=95(플레인·동점은 synced 우선이므로 2가 먼저)
    expect(out.map((r) => r.id)).toEqual([4, 3, 2, 1]);
  });
});

describe('lyricsFromRecord / toAlternative', () => {
  it('prefers synced lyrics and falls back to plain', () => {
    expect(lyricsFromRecord(rec())).toEqual({ raw: '[00:01.00]Hola', synced: true, lines: [{ t: 1000, text: 'Hola' }] });
    expect(lyricsFromRecord(rec({ syncedLyrics: null, plainLyrics: 'Hola\nMundo' }))).toEqual({
      raw: 'Hola\nMundo', synced: false, lines: [{ text: 'Hola' }, { text: 'Mundo' }],
    });
    expect(lyricsFromRecord(rec({ syncedLyrics: 'not lrc at all', plainLyrics: 'Hola' }))?.synced).toBe(false);
    expect(lyricsFromRecord(rec({ syncedLyrics: '', plainLyrics: '' }))).toBeNull();
    expect(toAlternative(rec({ id: 9, syncedLyrics: null, duration: null }))).toEqual({
      lrclibId: 9, trackName: 'Despacito', artistName: 'Luis Fonsi', synced: false, duration: null,
    });
  });
});

describe('createLrclibClient', () => {
  const fakeFetch = (body: unknown, status = 200) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fn = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    }) as typeof fetch;
    return { fn, calls };
  };
  it('searches with snake_case params and a User-Agent', async () => {
    const { fn, calls } = fakeFetch([rec()]);
    const res = await createLrclibClient(fn).search({ trackName: 'Despacito', artistName: 'Luis Fonsi' });
    const url = new URL(calls[0]!.url);
    expect(url.origin + url.pathname).toBe('https://lrclib.net/api/search');
    expect(url.searchParams.get('track_name')).toBe('Despacito');
    expect(url.searchParams.get('artist_name')).toBe('Luis Fonsi');
    expect((calls[0]!.init.headers as Record<string, string>)['User-Agent']).toContain('learn-language');
    expect(res[0]!.id).toBe(1);
  });
  it('maps failures to LrclibError and 404 getById to null', async () => {
    await expect(createLrclibClient(fakeFetch('oops', 500).fn).search({ q: 'x' })).rejects.toBeInstanceOf(LrclibError);
    await expect(createLrclibClient(fakeFetch({ not: 'array' }).fn).search({ q: 'x' })).rejects.toBeInstanceOf(LrclibError);
    await expect(createLrclibClient(fakeFetch('not found', 404).fn).getById(5)).resolves.toBeNull();
    await expect(createLrclibClient(fakeFetch('err', 500).fn).getById(5)).rejects.toBeInstanceOf(LrclibError);
  });
});
