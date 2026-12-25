import { Hono } from 'hono';
import { parseLyrics } from '../../../shared/lrc';
import { isLanguage, type LyricsSet } from '../../../shared/types';
import { HttpError, isNonEmptyString, parseIdParam, readJson } from '../http';
import type { AppDeps } from '../app';
import { resolveSongLyrics } from '../services/lyricsResolver';
import { lyricsFromRecord } from '../services/lrclib';
import { thumbnailFor } from '../services/youtube';

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function createSongRoutes(deps: Pick<AppDeps, 'store' | 'lrclib' | 'now'>): Hono {
  const routes = new Hono();

  routes.post('/', async (c) => {
    const body = await readJson(c);
    const { videoId, title, channel, durationSec, thumbnailUrl, language } = body;

    if (typeof videoId !== 'string' || !VIDEO_ID_RE.test(videoId)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '올바른 YouTube 영상 ID가 아닙니다');
    }
    if (!isNonEmptyString(title)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '곡 제목이 필요합니다');
    }
    if (!isLanguage(language)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '지원하지 않는 언어입니다');
    }

    const duration =
      typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0 ? durationSec : null;
    const now = deps.now();
    const song = deps.store.upsertSong(
      {
        videoId,
        title: title.trim(),
        channel: typeof channel === 'string' ? channel.trim() : '',
        durationSec: duration,
        thumbnailUrl: typeof thumbnailUrl === 'string' && thumbnailUrl ? thumbnailUrl : thumbnailFor(videoId),
        language,
      },
      now,
    );

    let lyrics = deps.store.getLyrics(song.id);
    let alternatives = deps.store.getAlternatives(song.id);

    if (!lyrics) {
      const resolved = await resolveSongLyrics(deps.lrclib, song);
      lyrics = resolved.lyrics;
      alternatives = resolved.alternatives;
      deps.store.saveAlternatives(song.id, alternatives);
      if (lyrics) deps.store.saveLyrics(song.id, lyrics, now);
    }

    return c.json({ song, lyrics, alternatives });
  });

  routes.get('/', (c) => {
    return c.json({ songs: deps.store.listSongs(50) });
  });

  routes.get('/:id', (c) => {
    const id = parseIdParam(c);
    const existing = id !== null ? deps.store.getSong(id) : null;
    if (!existing || id === null) {
      throw new HttpError(404, 'NOT_FOUND', '곡을 찾을 수 없습니다');
    }
    deps.store.touchSong(id, deps.now());
    const song = deps.store.getSong(id)!;
    return c.json({
      song,
      lyrics: deps.store.getLyrics(id),
      alternatives: deps.store.getAlternatives(id),
    });
  });

  routes.put('/:id/lyrics', async (c) => {
    const id = parseIdParam(c);
    const song = id !== null ? deps.store.getSong(id) : null;
    if (!song || id === null) {
      throw new HttpError(404, 'NOT_FOUND', '곡을 찾을 수 없습니다');
    }

    const body = await readJson(c);
    const now = deps.now();

    if (typeof body.raw === 'string') {
      const raw = body.raw;
      if (!raw.trim()) {
        throw new HttpError(400, 'VALIDATION_ERROR', '가사가 비어 있습니다');
      }
      const parsed = parseLyrics(raw);
      if (parsed.lines.length === 0) {
        throw new HttpError(400, 'VALIDATION_ERROR', '가사를 해석할 수 없습니다');
      }
      const lyrics: LyricsSet = {
        source: 'manual',
        lrclibId: null,
        synced: parsed.synced,
        raw,
        lines: parsed.lines,
      };
      deps.store.saveLyrics(id, lyrics, now);
      return c.json({ lyrics });
    }

    if (typeof body.lrclibId === 'number' && Number.isInteger(body.lrclibId)) {
      const lrclibId = body.lrclibId;
      let rec;
      try {
        rec = await deps.lrclib.getById(lrclibId);
      } catch {
        throw new HttpError(502, 'LRCLIB_ERROR', 'LRCLIB에서 가사를 가져오지 못했습니다');
      }
      const parsed = rec ? lyricsFromRecord(rec) : null;
      if (!rec || !parsed) {
        throw new HttpError(502, 'LRCLIB_ERROR', 'LRCLIB에서 가사를 가져오지 못했습니다');
      }
      const lyrics: LyricsSet = {
        source: 'lrclib',
        lrclibId: rec.id,
        synced: parsed.synced,
        raw: parsed.raw,
        lines: parsed.lines,
      };
      deps.store.saveLyrics(id, lyrics, now);
      return c.json({ lyrics });
    }

    throw new HttpError(400, 'VALIDATION_ERROR', '가사(raw) 또는 lrclibId가 필요합니다');
  });

  return routes;
}
