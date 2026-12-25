import { parseLrc, parsePlain } from '../../../shared/lrc';
import type { LyricAlternative, LyricLine } from '../../../shared/types';

export interface LrclibRecord {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number | null;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

export interface LrclibClient {
  search(params: { trackName?: string; artistName?: string; q?: string }): Promise<LrclibRecord[]>;
  getById(id: number): Promise<LrclibRecord | null>;
}

export class LrclibError extends Error {}

const BRACKETS_RE = /\([^)]*\)|\[[^\]]*\]|【[^】]*】|（[^）]*）/g;
const FEAT_RE = /\s*[-–]?\s*\b(?:feat\.?|ft\.?)\s+.*$/i;
const VIDEO_SUFFIX_RE = /official|video|audio|lyric|lyrics|m\/v|\bmv\b|visualizer|performance|live|remix|version/i;

function norm(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function cleanTitle(title: string): string {
  let out = title.replace(BRACKETS_RE, ' ');
  out = out.replace(FEAT_RE, ' ');
  const parts = out.split(/\s+-\s+/);
  if (parts.length > 1 && VIDEO_SUFFIX_RE.test(parts.slice(1).join(' - '))) {
    out = parts[0]!;
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function cleanArtist(channel: string): string {
  return channel
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasLyrics(rec: LrclibRecord): boolean {
  return Boolean(rec.syncedLyrics && rec.syncedLyrics.trim()) || Boolean(rec.plainLyrics && rec.plainLyrics.trim());
}

export function rankLrclibRecords(
  records: LrclibRecord[],
  opts: { title: string; artist?: string; durationSec?: number | null },
): LrclibRecord[] {
  const wantTitle = norm(cleanTitle(opts.title));
  const wantArtist = opts.artist ? norm(cleanArtist(opts.artist)) : '';
  const wantDuration =
    typeof opts.durationSec === 'number' && Number.isFinite(opts.durationSec) && opts.durationSec > 0
      ? opts.durationSec
      : null;

  const scored = records
    .filter((rec) => !rec.instrumental && hasLyrics(rec))
    .map((rec) => {
      let score = rec.syncedLyrics && rec.syncedLyrics.trim() ? 100 : 0;

      if (wantDuration !== null && typeof rec.duration === 'number') {
        const diff = Math.abs(rec.duration - wantDuration);
        if (diff <= 5) score += 50;
        else if (diff <= 15) score += 20;
        else if (diff > 30) score -= 50;
      }

      const recTitle = norm(cleanTitle(rec.trackName));
      if (recTitle && recTitle === wantTitle) score += 30;
      else if (recTitle && wantTitle && (recTitle.includes(wantTitle) || wantTitle.includes(recTitle))) score += 15;

      if (wantArtist) {
        const recArtist = norm(cleanArtist(rec.artistName));
        const wantCompact = wantArtist.replace(/\s+/g, '');
        const recCompact = recArtist.replace(/\s+/g, '');
        if (recCompact && recCompact === wantCompact) score += 15;
        else if (recArtist && (recArtist.includes(wantArtist) || wantArtist.includes(recArtist))) score += 8;
      }

      const durationDiff =
        wantDuration !== null && typeof rec.duration === 'number' ? Math.abs(rec.duration - wantDuration) : Infinity;
      return { rec, score, durationDiff };
    });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aSynced = a.rec.syncedLyrics && a.rec.syncedLyrics.trim() ? 1 : 0;
    const bSynced = b.rec.syncedLyrics && b.rec.syncedLyrics.trim() ? 1 : 0;
    if (bSynced !== aSynced) return bSynced - aSynced;
    if (a.durationDiff !== b.durationDiff) return a.durationDiff - b.durationDiff;
    return a.rec.id - b.rec.id;
  });

  return scored.map((s) => s.rec);
}

export function toAlternative(rec: LrclibRecord): LyricAlternative {
  const synced = Boolean(rec.syncedLyrics && rec.syncedLyrics.trim());
  return {
    lrclibId: rec.id,
    trackName: rec.trackName,
    artistName: rec.artistName,
    synced,
    duration: rec.duration,
  };
}

export function lyricsFromRecord(rec: LrclibRecord): { raw: string; synced: boolean; lines: LyricLine[] } | null {
  if (rec.syncedLyrics && rec.syncedLyrics.trim()) {
    const lines = parseLrc(rec.syncedLyrics);
    if (lines.length > 0) return { raw: rec.syncedLyrics, synced: true, lines };
  }
  if (rec.plainLyrics && rec.plainLyrics.trim()) {
    const lines = parsePlain(rec.plainLyrics);
    if (lines.length > 0) return { raw: rec.plainLyrics, synced: false, lines };
  }
  return null;
}

const USER_AGENT = 'learn-language/0.1.0 (personal language-learning app)';

function parseRecord(raw: unknown): LrclibRecord {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    id: Number(r.id),
    trackName: String(r.trackName ?? ''),
    artistName: String(r.artistName ?? ''),
    albumName: String(r.albumName ?? ''),
    duration: typeof r.duration === 'number' ? r.duration : null,
    instrumental: Boolean(r.instrumental),
    plainLyrics: typeof r.plainLyrics === 'string' ? r.plainLyrics : null,
    syncedLyrics: typeof r.syncedLyrics === 'string' ? r.syncedLyrics : null,
  };
}

export function createLrclibClient(fetchFn: typeof fetch = fetch, baseUrl = 'https://lrclib.net'): LrclibClient {
  const headers = { 'User-Agent': USER_AGENT, Accept: 'application/json' };

  async function requestJson(url: string): Promise<{ status: number; ok: boolean; body: unknown }> {
    let res: Response;
    try {
      res = await fetchFn(url, { headers, signal: AbortSignal.timeout(10_000) });
    } catch (err) {
      throw new LrclibError(`LRCLIB 요청 실패: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (!res.ok) return { status: res.status, ok: false, body: null };
    try {
      return { status: res.status, ok: true, body: await res.json() };
    } catch {
      throw new LrclibError('LRCLIB 응답을 해석할 수 없습니다');
    }
  }

  return {
    async search(params) {
      const sp = new URLSearchParams();
      if (params.trackName) sp.set('track_name', params.trackName);
      if (params.artistName) sp.set('artist_name', params.artistName);
      if (params.q) sp.set('q', params.q);
      const { ok, status, body } = await requestJson(`${baseUrl}/api/search?${sp.toString()}`);
      if (!ok) throw new LrclibError(`LRCLIB ${status}`);
      if (!Array.isArray(body)) throw new LrclibError('LRCLIB 검색 응답 형식이 올바르지 않습니다');
      return body.map(parseRecord);
    },

    async getById(id) {
      const { ok, status, body } = await requestJson(`${baseUrl}/api/get/${id}`);
      if (status === 404) return null;
      if (!ok) throw new LrclibError(`LRCLIB ${status}`);
      return parseRecord(body);
    },
  };
}
