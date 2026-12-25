import { describe, expect, it, vi } from 'vitest';
import { LrclibError, type LrclibClient, type LrclibRecord } from '../../server/src/services/lrclib';
import { resolveSongLyrics } from '../../server/src/services/lyricsResolver';

const rec = (o: Partial<LrclibRecord> = {}): LrclibRecord => ({
  id: 1, trackName: 'Despacito', artistName: 'Luis Fonsi', albumName: '', duration: 282,
  instrumental: false, plainLyrics: 'Hola\nMundo', syncedLyrics: '[00:10.00]Hola\n[00:12.50]Mundo', ...o,
});
const client = (search: LrclibClient['search']): LrclibClient => ({ search, getById: async () => null });
const song = { title: 'Despacito (Official Video)', channel: 'Luis Fonsi - Topic', durationSec: 282 };

describe('resolveSongLyrics', () => {
  it('searches by clean track/artist and picks synced lyrics with alternatives', async () => {
    const search = vi.fn(async () => [rec({ id: 5 })]);
    const res = await resolveSongLyrics(client(search), song);
    expect(search).toHaveBeenCalledWith({ trackName: 'Despacito', artistName: 'Luis Fonsi' });
    expect(res.lyrics).toEqual({
      source: 'lrclib', lrclibId: 5, synced: true, raw: '[00:10.00]Hola\n[00:12.50]Mundo',
      lines: [{ t: 10000, text: 'Hola' }, { t: 12500, text: 'Mundo' }],
    });
    expect(res.alternatives[0]!.lrclibId).toBe(5);
  });

  it('falls back to a q search when all title searches return nothing', async () => {
    // Review Focus #4
    const search = vi.fn<LrclibClient['search']>()
      .mockResolvedValueOnce([]) // trackName + artistName
      .mockResolvedValueOnce([]) // trackName only
      .mockResolvedValueOnce([rec({ id: 6, artistName: 'Luis Fonsi' })]); // q
    const res = await resolveSongLyrics(client(search), song);
    expect(search).toHaveBeenCalledTimes(3);
    expect(search.mock.calls[2]![0]).toEqual({ q: 'Despacito Luis Fonsi' });
    expect(res.lyrics?.lrclibId).toBe(6);
  });

  it('tries "Artist - Song" title parts and ranks the real song above covers', async () => {
    const cover = rec({ id: 100, trackName: 'Luis Fonsi - Despacito', artistName: 'Various', duration: 230 });
    const real = rec({ id: 7, trackName: 'Despacito', artistName: 'Luis Fonsi', duration: 282 });
    const search = vi.fn<LrclibClient['search']>(async (params) => {
      if (params.trackName === 'Despacito' && !params.artistName) return [real];
      if (params.trackName === 'Luis Fonsi - Despacito' && !params.artistName) return [cover];
      return [];
    });
    const res = await resolveSongLyrics(client(search), {
      title: 'Luis Fonsi - Despacito ft. Daddy Yankee',
      channel: 'LuisFonsiVEVO',
      durationSec: 282,
    });
    expect(search).toHaveBeenCalledWith({ trackName: 'Despacito' });
    expect(res.lyrics?.lrclibId).toBe(7);
  });

  it('returns null lyrics without throwing when LRCLIB errors or finds nothing', async () => {
    const failing = client(async () => { throw new LrclibError('down'); });
    await expect(resolveSongLyrics(failing, song)).resolves.toEqual({ lyrics: null, alternatives: [] });
    await expect(resolveSongLyrics(client(async () => []), song)).resolves.toEqual({ lyrics: null, alternatives: [] });
  });

  it('stops after the first transport failure instead of retrying every candidate', async () => {
    const search = vi.fn(async () => { throw new LrclibError('timeout'); });
    const res = await resolveSongLyrics(client(search), {
      title: 'Luis Fonsi - Despacito ft. Daddy Yankee', channel: 'LuisFonsiVEVO', durationSec: 282,
    });
    expect(search).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ lyrics: null, alternatives: [] });
  });

  it('keeps results found before a later transport failure and stops further requests', async () => {
    const found = rec({ id: 7, trackName: 'A - B', artistName: 'X', duration: 100 });
    const search = vi.fn<LrclibClient['search']>(async (params) => {
      if (params.trackName === 'A - B') return [found];
      throw new LrclibError('timeout');
    });
    const res = await resolveSongLyrics(client(search), { title: 'A - B', channel: '', durationSec: 100 });
    expect(search).toHaveBeenCalledTimes(2); // 'A - B' 성공 → 'B' 실패 후 중단 ('A', q 시도 없음)
    expect(res.lyrics?.lrclibId).toBe(7);
  });

  it('returns plain lyrics when only plain text exists and limits alternatives to 5', async () => {
    const records = Array.from({ length: 7 }, (_, i) => rec({ id: i + 1, syncedLyrics: null, duration: 282 - i }));
    const res = await resolveSongLyrics(client(async () => records), { ...song, channel: '' });
    expect(res.lyrics?.synced).toBe(false);
    expect(res.lyrics?.lines).toEqual([{ text: 'Hola' }, { text: 'Mundo' }]);
    expect(res.alternatives).toHaveLength(5);
    expect(res.alternatives.map((a) => a.lrclibId)).toEqual([1, 2, 3, 4, 5]);
  });
});
