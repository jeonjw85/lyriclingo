import { vi } from 'vitest';
import type { Hono } from 'hono';
import { createApp, type AppDeps } from '../../server/src/app';
import { openDb } from '../../server/src/db';
import { createStore, type Store } from '../../server/src/store';
import type { LrclibRecord } from '../../server/src/services/lrclib';
import type { Language, LyricLine, Song } from '../../shared/types';

export const NOW = 1_700_000_000_000;

export function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    store: createStore(openDb(':memory:')),
    ytdlp: { isAvailable: async () => true, search: async () => [] },
    lrclib: { search: async () => [], getById: async () => null },
    llm: null,
    fetchVideoMeta: async () => null,
    now: () => NOW,
    ...overrides,
  };
}

export function makeApp(overrides: Partial<AppDeps> = {}): { app: Hono; deps: AppDeps } {
  const deps = makeDeps(overrides);
  return { app: createApp(deps), deps };
}

export const SAMPLE_RESULT = {
  videoId: 'dQw4w9WgXcQ',
  title: 'Despacito',
  channel: 'Luis Fonsi',
  durationSec: 282,
  thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
};

export function lrclibRecord(o: Partial<LrclibRecord> = {}): LrclibRecord {
  return {
    id: 1,
    trackName: 'Despacito',
    artistName: 'Luis Fonsi',
    albumName: '',
    duration: 282,
    instrumental: false,
    plainLyrics: 'Hola\nMundo',
    syncedLyrics: '[00:10.00]Hola\n[00:12.50]Mundo',
    ...o,
  };
}

export function makeFakeLlm(respond: (system: string, user: string) => unknown) {
  const completeJson = vi.fn(async (system: string, user: string) => respond(system, user));
  return { provider: 'openai' as const, model: 'test-model', completeJson };
}

export function seedSong(
  store: Store,
  lines: LyricLine[] = [{ t: 1000, text: 'Hola' }, { t: 2000, text: 'Mundo' }],
  language: Language = 'es',
): Song {
  const song = store.upsertSong({
    videoId: 'dQw4w9WgXcQ',
    title: 'Despacito',
    channel: 'Luis Fonsi',
    durationSec: 282,
    thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
    language,
  }, NOW);
  store.saveLyrics(song.id, {
    source: 'lrclib',
    lrclibId: 1,
    synced: lines.every((l) => l.t !== undefined),
    raw: 'raw',
    lines,
  }, NOW);
  return song;
}

export function sendJson(app: Hono, method: string, path: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
