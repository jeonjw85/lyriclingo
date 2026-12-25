import type { DatabaseSync } from 'node:sqlite';
import type {
  Language,
  LyricAlternative,
  LyricLine,
  LyricsSet,
  NewVocabInput,
  Song,
  VocabItem,
  WordLookup,
} from '../../shared/types';

import { vocabIdentity } from '../../shared/vocab';

export interface NewSongRecord {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number | null;
  thumbnailUrl: string;
  language: Language;
}

export interface VocabReviewUpdate {
  box: number;
  lastReviewedAt: number;
  nextReviewAt: number;
}

export interface Store {
  upsertSong(input: NewSongRecord, now: number): Song;
  touchSong(id: number, now: number): void;
  listSongs(limit: number): Song[];
  getSong(id: number): Song | null;
  getLyrics(songId: number): LyricsSet | null;
  saveLyrics(songId: number, lyrics: LyricsSet, now: number): void;
  saveAlternatives(songId: number, alts: LyricAlternative[]): void;
  getAlternatives(songId: number): LyricAlternative[];
  getTranslations(keys: string[]): Record<string, string>;
  saveTranslations(entries: Record<string, string>, now: number): void;
  getWordLookup(cacheKey: string): WordLookup | null;
  saveWordLookup(cacheKey: string, result: WordLookup, now: number): void;
  addVocab(input: NewVocabInput, now: number): { item: VocabItem; duplicate: boolean };
  listVocab(language?: Language): VocabItem[];
  getVocab(id: number): VocabItem | null;
  deleteVocab(id: number): boolean;
  saveVocabReview(id: number, update: VocabReviewUpdate): VocabItem | null;
}

type Row = Record<string, unknown>;

function mapSong(row: Row): Song {
  return {
    id: Number(row.id),
    videoId: String(row.video_id),
    title: String(row.title),
    channel: String(row.channel ?? ''),
    durationSec: row.duration_sec === null || row.duration_sec === undefined ? null : Number(row.duration_sec),
    thumbnailUrl: String(row.thumbnail_url ?? ''),
    language: row.language as Language,
    createdAt: Number(row.created_at),
    lastStudiedAt: Number(row.last_studied_at),
  };
}

function mapVocab(row: Row): VocabItem {
  return {
    id: Number(row.id),
    language: row.language as Language,
    word: String(row.word),
    lemma: String(row.lemma ?? ''),
    reading: String(row.reading ?? ''),
    partOfSpeech: String(row.part_of_speech ?? ''),
    meaningKo: String(row.meaning_ko ?? ''),
    explanationKo: String(row.explanation_ko ?? ''),
    example: String(row.example ?? ''),
    exampleKo: String(row.example_ko ?? ''),
    songId: row.song_id === null || row.song_id === undefined ? null : Number(row.song_id),
    lineText: String(row.line_text ?? ''),
    box: Number(row.box ?? 0),
    lastReviewedAt: row.last_reviewed_at === null || row.last_reviewed_at === undefined ? null : Number(row.last_reviewed_at),
    nextReviewAt: Number(row.next_review_at ?? 0),
    createdAt: Number(row.created_at),
  };
}

export function createStore(db: DatabaseSync): Store {
  function getSong(id: number): Song | null {
    const row = db.prepare('SELECT * FROM songs WHERE id = ?').get(id) as Row | undefined;
    return row ? mapSong(row) : null;
  }

  function getVocab(id: number): VocabItem | null {
    const row = db.prepare('SELECT * FROM vocab WHERE id = ?').get(id) as Row | undefined;
    return row ? mapVocab(row) : null;
  }

  return {
    upsertSong(input, now) {
      const existing = db
        .prepare('SELECT * FROM songs WHERE video_id = ? AND language = ?')
        .get(input.videoId, input.language) as Row | undefined;
      if (existing) {
        const duration = input.durationSec !== null ? input.durationSec : existing.duration_sec;
        db.prepare(
          'UPDATE songs SET title = ?, channel = ?, duration_sec = ?, thumbnail_url = ?, last_studied_at = ? WHERE id = ?',
        ).run(input.title, input.channel, duration as number | null, input.thumbnailUrl, now, Number(existing.id));
        return getSong(Number(existing.id))!;
      }
      const res = db
        .prepare(
          `INSERT INTO songs (video_id, title, channel, duration_sec, thumbnail_url, language, created_at, last_studied_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(input.videoId, input.title, input.channel, input.durationSec, input.thumbnailUrl, input.language, now, now);
      return getSong(Number(res.lastInsertRowid))!;
    },

    touchSong(id, now) {
      db.prepare('UPDATE songs SET last_studied_at = ? WHERE id = ?').run(now, id);
    },

    listSongs(limit) {
      const rows = db
        .prepare('SELECT * FROM songs ORDER BY last_studied_at DESC, id DESC LIMIT ?')
        .all(limit) as Row[];
      return rows.map(mapSong);
    },

    getSong,

    getLyrics(songId) {
      const row = db.prepare('SELECT * FROM lyrics WHERE song_id = ?').get(songId) as Row | undefined;
      if (!row) return null;
      return {
        source: row.source as LyricsSet['source'],
        lrclibId: row.lrclib_id === null || row.lrclib_id === undefined ? null : Number(row.lrclib_id),
        synced: Boolean(row.synced),
        raw: String(row.raw),
        lines: JSON.parse(String(row.lines_json)) as LyricLine[],
      };
    },

    saveLyrics(songId, lyrics, now) {
      db.prepare(
        `INSERT INTO lyrics (song_id, source, lrclib_id, synced, raw, lines_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(song_id) DO UPDATE SET
           source = excluded.source, lrclib_id = excluded.lrclib_id, synced = excluded.synced,
           raw = excluded.raw, lines_json = excluded.lines_json, updated_at = excluded.updated_at`,
      ).run(songId, lyrics.source, lyrics.lrclibId, lyrics.synced ? 1 : 0, lyrics.raw, JSON.stringify(lyrics.lines), now);
    },

    saveAlternatives(songId, alts) {
      db.prepare('DELETE FROM lyric_alternatives WHERE song_id = ?').run(songId);
      const insert = db.prepare(
        `INSERT INTO lyric_alternatives (song_id, lrclib_id, track_name, artist_name, synced, duration, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      alts.forEach((alt, index) => {
        insert.run(songId, alt.lrclibId, alt.trackName, alt.artistName, alt.synced ? 1 : 0, alt.duration, index);
      });
    },

    getAlternatives(songId) {
      const rows = db
        .prepare('SELECT * FROM lyric_alternatives WHERE song_id = ? ORDER BY sort_order ASC')
        .all(songId) as Row[];
      return rows.map((row) => ({
        lrclibId: Number(row.lrclib_id),
        trackName: String(row.track_name),
        artistName: String(row.artist_name),
        synced: Boolean(row.synced),
        duration: row.duration === null || row.duration === undefined ? null : Number(row.duration),
      }));
    },

    getTranslations(keys) {
      if (keys.length === 0) return {};
      const placeholders = keys.map(() => '?').join(', ');
      const rows = db
        .prepare(`SELECT line_key, text FROM translations WHERE line_key IN (${placeholders})`)
        .all(...keys) as Row[];
      const out: Record<string, string> = {};
      for (const row of rows) out[String(row.line_key)] = String(row.text);
      return out;
    },

    saveTranslations(entries, now) {
      const stmt = db.prepare(
        `INSERT INTO translations (line_key, text, created_at) VALUES (?, ?, ?)
         ON CONFLICT(line_key) DO UPDATE SET text = excluded.text, created_at = excluded.created_at`,
      );
      for (const [key, text] of Object.entries(entries)) {
        stmt.run(key, text, now);
      }
    },

    getWordLookup(cacheKey) {
      const row = db.prepare('SELECT result_json FROM word_lookups WHERE cache_key = ?').get(cacheKey) as Row | undefined;
      if (!row) return null;
      return JSON.parse(String(row.result_json)) as WordLookup;
    },

    saveWordLookup(cacheKey, result, now) {
      db.prepare('INSERT OR REPLACE INTO word_lookups (cache_key, result_json, created_at) VALUES (?, ?, ?)').run(
        cacheKey,
        JSON.stringify(result),
        now,
      );
    },

    addVocab(input, now) {
      const target = vocabIdentity(input.lemma ?? '', input.word, input.meaningKo ?? '');
      const rows = db.prepare('SELECT * FROM vocab WHERE language = ?').all(input.language) as Row[];
      const existing = rows.find(
        (row) =>
          vocabIdentity(String(row.lemma ?? ''), String(row.word ?? ''), String(row.meaning_ko ?? '')) === target,
      );
      if (existing) return { item: mapVocab(existing), duplicate: true };

      const res = db
        .prepare(
          `INSERT INTO vocab (language, word, lemma, reading, part_of_speech, meaning_ko, explanation_ko,
             example, example_ko, song_id, line_text, box, last_reviewed_at, next_review_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
        )
        .run(
          input.language,
          input.word,
          input.lemma ?? '',
          input.reading ?? '',
          input.partOfSpeech ?? '',
          input.meaningKo ?? '',
          input.explanationKo ?? '',
          input.example ?? '',
          input.exampleKo ?? '',
          input.songId ?? null,
          input.lineText ?? '',
          now,
          now,
        );
      return { item: getVocab(Number(res.lastInsertRowid))!, duplicate: false };
    },

    listVocab(language) {
      const rows = (
        language
          ? db.prepare('SELECT * FROM vocab WHERE language = ? ORDER BY created_at DESC, id DESC').all(language)
          : db.prepare('SELECT * FROM vocab ORDER BY created_at DESC, id DESC').all()
      ) as Row[];
      return rows.map(mapVocab);
    },

    getVocab,

    deleteVocab(id) {
      const res = db.prepare('DELETE FROM vocab WHERE id = ?').run(id);
      return Number(res.changes) > 0;
    },

    saveVocabReview(id, update) {
      if (!getVocab(id)) return null;
      db.prepare('UPDATE vocab SET box = ?, last_reviewed_at = ?, next_review_at = ? WHERE id = ?').run(
        update.box,
        update.lastReviewedAt,
        update.nextReviewAt,
        id,
      );
      return getVocab(id);
    },
  };
}
