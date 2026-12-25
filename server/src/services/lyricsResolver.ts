import type { LyricAlternative, LyricsSet, Song } from '../../../shared/types';
import {
  cleanArtist,
  cleanTitle,
  lyricsFromRecord,
  rankLrclibRecords,
  toAlternative,
  type LrclibClient,
  type LrclibRecord,
} from './lrclib';

export interface ResolvedLyrics {
  lyrics: LyricsSet | null;
  alternatives: LyricAlternative[];
}

/**
 * LRCLIB 검색에 사용할 제목 후보. YouTube 제목은 "아티스트 - 곡명" 형태가 흔하므로
 * 정리한 제목 전체와 " - " 구분 양쪽을 모두 후보로 둔다.
 */
export function titleCandidates(title: string): string[] {
  const full = cleanTitle(title);
  const out: string[] = [];
  const push = (value: string) => {
    const trimmed = value.trim();
    if (trimmed && !out.includes(trimmed)) out.push(trimmed);
  };

  push(full);
  if (/\s+-\s+/.test(full)) {
    const parts = full.split(/\s+-\s+/);
    push(parts.slice(1).join(' - '));
    push(parts[0] ?? '');
  }
  return out;
}

export async function resolveSongLyrics(
  lrclib: LrclibClient,
  song: Pick<Song, 'title' | 'channel' | 'durationSec'>,
): Promise<ResolvedLyrics> {
  const titles = titleCandidates(song.title);
  const artist = cleanArtist(song.channel);

  const merged: LrclibRecord[] = [];
  const seen = new Set<number>();
  let transportFailed = false;
  const add = (records: LrclibRecord[]) => {
    for (const record of records) {
      if (seen.has(record.id)) continue;
      seen.add(record.id);
      merged.push(record);
    }
  };
  const trySearch = async (params: { trackName?: string; artistName?: string; q?: string }) => {
    if (transportFailed) return [] as LrclibRecord[];
    try {
      return await lrclib.search(params);
    } catch {
      // 타임아웃·네트워크 오류 뒤에 남은 후보를 순차로 더 시도하지 않는다(대기 시간 폭증 방지).
      transportFailed = true;
      return [] as LrclibRecord[];
    }
  };

  for (const title of titles) {
    if (transportFailed) break;
    let found = artist ? await trySearch({ trackName: title, artistName: artist }) : [];
    if (found.length === 0 && !transportFailed) found = await trySearch({ trackName: title });
    add(found);
  }

  if (merged.length === 0 && !transportFailed) {
    add(await trySearch({ q: [titles[0], artist].filter(Boolean).join(' ') }));
  }

  const ranked = rankLrclibRecords(merged, {
    title: song.title,
    artist: song.channel,
    durationSec: song.durationSec,
  });
  const alternatives = ranked.slice(0, 5).map(toAlternative);

  for (const rec of ranked) {
    const parsed = lyricsFromRecord(rec);
    if (!parsed) continue;
    return {
      lyrics: {
        source: 'lrclib',
        lrclibId: rec.id,
        synced: parsed.synced,
        raw: parsed.raw,
        lines: parsed.lines,
      },
      alternatives,
    };
  }

  return { lyrics: null, alternatives };
}
