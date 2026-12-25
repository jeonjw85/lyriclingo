import { describe, expect, it, vi } from 'vitest';
import { YtdlpError, YtdlpUnavailableError } from '../../server/src/services/ytdlp';
import { LrclibError } from '../../server/src/services/lrclib';
import { makeApp, lrclibRecord, SAMPLE_RESULT, sendJson, NOW } from './helpers';

const validSong = {
  videoId: 'dQw4w9WgXcQ', title: 'Despacito', channel: 'Luis Fonsi', durationSec: 282,
  thumbnailUrl: 't.jpg', language: 'es',
};

describe('GET /api/health', () => {
  it('reports ytdlp and llm status', async () => {
    const plain = makeApp();
    expect(await (await plain.app.request('/api/health')).json())
      .toEqual({ ytdlp: true, llm: { configured: false, provider: null, model: null } });
    const withLlm = makeApp({ llm: { provider: 'gemini', model: 'g', completeJson: async () => ({}) } });
    expect(await (await withLlm.app.request('/api/health')).json())
      .toEqual({ ytdlp: true, llm: { configured: true, provider: 'gemini', model: 'g' } });
  });
});

describe('GET /api/search', () => {
  it('rejects an empty query and returns yt-dlp results', async () => {
    const { app } = makeApp({ ytdlp: { isAvailable: async () => true, search: async () => [SAMPLE_RESULT] } });
    expect((await app.request('/api/search?q=%20')).status).toBe(400);
    const res = await app.request('/api/search?q=despacito');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ results: [SAMPLE_RESULT] });
  });
  it('maps yt-dlp failures to 503/502 JSON errors', async () => {
    const missing = makeApp({ ytdlp: { isAvailable: async () => false, search: async () => { throw new YtdlpUnavailableError('x'); } } });
    const r1 = await missing.app.request('/api/search?q=a');
    expect(r1.status).toBe(503);
    expect((await r1.json()).error.code).toBe('YTDLP_UNAVAILABLE');
    const broken = makeApp({ ytdlp: { isAvailable: async () => true, search: async () => { throw new YtdlpError('x'); } } });
    const r2 = await broken.app.request('/api/search?q=a');
    expect(r2.status).toBe(502);
    expect((await r2.json()).error.code).toBe('YTDLP_ERROR');
  });
  it('resolves YouTube URLs through oEmbed without calling yt-dlp', async () => {
    const search = vi.fn(async () => []);
    const meta = { videoId: 'dQw4w9WgXcQ', title: 'From oEmbed', channel: 'Channel', thumbnailUrl: 'thumb' };
    const { app } = makeApp({ ytdlp: { isAvailable: async () => true, search }, fetchVideoMeta: async () => meta });
    const res = await app.request('/api/search?q=' + encodeURIComponent('https://youtu.be/dQw4w9WgXcQ'));
    expect(await res.json()).toEqual({ results: [{ ...meta, durationSec: null }] });
    expect(search).not.toHaveBeenCalled();
    const notFound = makeApp({ fetchVideoMeta: async () => null });
    expect(await (await notFound.app.request('/api/search?q=' + encodeURIComponent('https://youtu.be/dQw4w9WgXcQ'))).json())
      .toEqual({ results: [] });
  });
  it('rejects malformed YouTube URLs with 400 VALIDATION_ERROR', async () => {
    const { app } = makeApp();
    for (const bad of ['https://youtu.be/abc', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/shorts/x']) {
      const res = await app.request('/api/search?q=' + encodeURIComponent(bad));
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('POST /api/songs + lyrics resolution', () => {
  it('creates a song, resolves synced lyrics and caches them on repeat', async () => {
    const search = vi.fn(async () => [lrclibRecord({ id: 5 })]);
    const { app } = makeApp({ lrclib: { search, getById: async () => null } });
    const res = await sendJson(app, 'POST', '/api/songs', validSong);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.song).toMatchObject({ id: 1, videoId: 'dQw4w9WgXcQ', language: 'es', durationSec: 282, lastStudiedAt: NOW });
    expect(body.lyrics).toEqual({
      source: 'lrclib', lrclibId: 5, synced: true, raw: '[00:10.00]Hola\n[00:12.50]Mundo',
      lines: [{ t: 10000, text: 'Hola' }, { t: 12500, text: 'Mundo' }],
    });
    expect(body.alternatives).toHaveLength(1);
    const again = await sendJson(app, 'POST', '/api/songs', validSong);
    expect((await again.json()).song.id).toBe(1);
    expect(search).toHaveBeenCalledTimes(1);
  });
  it('validates the request body', async () => {
    const { app } = makeApp();
    for (const bad of [{ ...validSong, videoId: 'short' }, { ...validSong, language: 'fr' }, { ...validSong, title: '  ' }]) {
      const res = await sendJson(app, 'POST', '/api/songs', bad);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
    }
  });
  it('still creates the song with lyrics=null when LRCLIB fails', async () => {
    const { app } = makeApp({ lrclib: { search: async () => { throw new LrclibError('down'); }, getById: async () => null } });
    const body = await (await sendJson(app, 'POST', '/api/songs', validSong)).json();
    expect(body.song.id).toBe(1);
    expect(body.lyrics).toBeNull();
    expect(body.alternatives).toEqual([]);
  });
  it('falls back to a q search end-to-end', async () => {
    const search = vi.fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([lrclibRecord({ id: 9 })]);
    const { app } = makeApp({ lrclib: { search: search as never, getById: async () => null } });
    const body = await (await sendJson(app, 'POST', '/api/songs', validSong)).json();
    expect(body.lyrics.lrclibId).toBe(9);
    expect(search).toHaveBeenCalledTimes(2);
  });
});

describe('GET /api/songs and PUT /api/songs/:id/lyrics', () => {
  it('lists recent songs, returns one with touch, and 404s unknown ids', async () => {
    const { app } = makeApp();
    const created = await (await sendJson(app, 'POST', '/api/songs', validSong)).json();
    const list = await (await app.request('/api/songs')).json();
    expect(list.songs).toHaveLength(1);
    const one = await app.request(`/api/songs/${created.song.id}`);
    expect(one.status).toBe(200);
    expect((await one.json()).song.title).toBe('Despacito');
    expect((await app.request('/api/songs/999')).status).toBe(404);
    expect((await app.request('/api/songs/abc')).status).toBe(404);
  });
  it('accepts plain or LRC lyrics and rejects empty/unparseable input', async () => {
    const { app, deps } = makeApp();
    const song = deps.store.upsertSong({
      videoId: 'dQw4w9WgXcQ', title: 'S', channel: '', durationSec: null, thumbnailUrl: 't', language: 'es',
    }, NOW);
    const plain = await sendJson(app, 'PUT', `/api/songs/${song.id}/lyrics`, { raw: 'line one\n\nline two' });
    expect((await plain.json()).lyrics).toEqual({
      source: 'manual', lrclibId: null, synced: false, raw: 'line one\n\nline two',
      lines: [{ text: 'line one' }, { text: 'line two' }],
    });
    const lrc = await sendJson(app, 'PUT', `/api/songs/${song.id}/lyrics`, { raw: '[00:01.00]Hola' });
    expect((await lrc.json()).lyrics.synced).toBe(true);
    expect((await sendJson(app, 'PUT', `/api/songs/${song.id}/lyrics`, { raw: '   ' })).status).toBe(400);
    expect((await sendJson(app, 'PUT', `/api/songs/${song.id}/lyrics`, {})).status).toBe(400);
    expect((await sendJson(app, 'PUT', '/api/songs/999/lyrics', { raw: 'x' })).status).toBe(404);
  });
  it('selects an alternative by lrclibId and maps lookup failures to 502', async () => {
    const ok = makeApp({ lrclib: { search: async () => [], getById: async () => lrclibRecord({ id: 42, syncedLyrics: null }) } });
    const song = ok.deps.store.upsertSong({
      videoId: 'dQw4w9WgXcQ', title: 'S', channel: '', durationSec: null, thumbnailUrl: 't', language: 'en',
    }, NOW);
    const res = await sendJson(ok.app, 'PUT', `/api/songs/${song.id}/lyrics`, { lrclibId: 42 });
    const lyrics = (await res.json()).lyrics;
    expect(lyrics).toMatchObject({ source: 'lrclib', lrclibId: 42, synced: false });
    const missing = makeApp({ lrclib: { search: async () => [], getById: async () => null } });
    const s2 = missing.deps.store.upsertSong({
      videoId: 'dQw4w9WgXcQ', title: 'S', channel: '', durationSec: null, thumbnailUrl: 't', language: 'en',
    }, NOW);
    const r2 = await sendJson(missing.app, 'PUT', `/api/songs/${s2.id}/lyrics`, { lrclibId: 42 });
    expect(r2.status).toBe(502);
    expect((await r2.json()).error.code).toBe('LRCLIB_ERROR');
  });
});
