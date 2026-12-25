export const LANGUAGES = ['es', 'en', 'ja'] as const;

export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = {
  es: '스페인어',
  en: '영어',
  ja: '일본어',
};

export function isLanguage(v: unknown): v is Language {
  return typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);
}

export interface LyricLine {
  t?: number;
  text: string;
}

export interface LyricsSet {
  source: 'lrclib' | 'manual';
  lrclibId: number | null;
  synced: boolean;
  raw: string;
  lines: LyricLine[];
}

export interface Song {
  id: number;
  videoId: string;
  title: string;
  channel: string;
  durationSec: number | null;
  thumbnailUrl: string;
  language: Language;
  createdAt: number;
  lastStudiedAt: number;
}

export interface SearchResult {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number | null;
  thumbnailUrl: string;
}

export interface LyricAlternative {
  lrclibId: number;
  trackName: string;
  artistName: string;
  synced: boolean;
  duration: number | null;
}

export interface WordLookup {
  word: string;
  lemma: string;
  reading: string;
  partOfSpeech: string;
  meaningKo: string;
  explanationKo: string;
  example: string;
  exampleKo: string;
}

export interface VocabItem {
  id: number;
  language: Language;
  word: string;
  lemma: string;
  reading: string;
  partOfSpeech: string;
  meaningKo: string;
  explanationKo: string;
  example: string;
  exampleKo: string;
  songId: number | null;
  lineText: string;
  box: number;
  lastReviewedAt: number | null;
  nextReviewAt: number;
  createdAt: number;
}

export interface HealthInfo {
  ytdlp: boolean;
  llm: { configured: boolean; provider: string | null; model: string | null };
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}

export interface NewSongInput {
  videoId: string;
  title: string;
  channel: string;
  durationSec?: number | null;
  thumbnailUrl?: string;
  language: Language;
}

export interface NewVocabInput extends WordLookup {
  language: Language;
  songId?: number | null;
  lineText?: string;
}

export interface SongView {
  song: Song;
  lyrics: LyricsSet | null;
  alternatives: LyricAlternative[];
}
