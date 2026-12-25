import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../../server/src/db';
import { createStore, type Store } from '../../server/src/store';

const T0 = 1_700_000_000_000;
const songInput = {
  videoId: 'dQw4w9WgXcQ', title: 'Song', channel: 'Artist', durationSec: 200,
  thumbnailUrl: 't.jpg', language: 'es' as const,
};

describe('store', () => {
  let store: Store;
  beforeEach(() => { store = createStore(openDb(':memory:')); });

  it('upserts songs per (videoId, language) and tracks lastStudiedAt', () => {
    const a = store.upsertSong(songInput, T0);
    const b = store.upsertSong({ ...songInput, title: 'Renamed', durationSec: null }, T0 + 10);
    expect(b.id).toBe(a.id);
    expect(b.title).toBe('Renamed');
    expect(b.durationSec).toBe(200);
    expect(b.createdAt).toBe(T0);
    expect(b.lastStudiedAt).toBe(T0 + 10);
    const c = store.upsertSong({ ...songInput, language: 'ja' }, T0 + 20);
    expect(c.id).not.toBe(a.id);
    const d = store.upsertSong({ ...songInput, videoId: 'aaaaaaaaaaa', title: 'Other' }, T0 + 30);
    store.touchSong(a.id, T0 + 40);
    expect(store.listSongs(10).map((s) => s.id)).toEqual([a.id, d.id, c.id]);
    expect(store.listSongs(2)).toHaveLength(2);
    expect(store.getSong(9999)).toBeNull();
  });

  it('round-trips lyrics, replaces, and stores alternatives in order', () => {
    const s = store.upsertSong(songInput, T0);
    expect(store.getLyrics(s.id)).toBeNull();
    const lyrics = {
      source: 'lrclib' as const, lrclibId: 7, synced: true, raw: '[00:01.00]Hola',
      lines: [{ t: 1000, text: 'Hola' }],
    };
    store.saveLyrics(s.id, lyrics, T0);
    expect(store.getLyrics(s.id)).toEqual(lyrics);
    store.saveLyrics(s.id, {
      source: 'manual', lrclibId: null, synced: false, raw: 'Plain', lines: [{ text: 'Plain' }],
    }, T0 + 1);
    expect(store.getLyrics(s.id)?.source).toBe('manual');
    expect(store.getLyrics(s.id)?.lrclibId).toBeNull();
    store.saveAlternatives(s.id, [
      { lrclibId: 2, trackName: 'B', artistName: 'X', synced: true, duration: 200 },
      { lrclibId: 1, trackName: 'A', artistName: 'Y', synced: false, duration: null },
    ]);
    store.saveAlternatives(s.id, [{ lrclibId: 3, trackName: 'C', artistName: 'Z', synced: true, duration: 1 }]);
    expect(store.getAlternatives(s.id).map((a) => a.lrclibId)).toEqual([3]);
  });

  it('caches translations and word lookups', () => {
    expect(store.getTranslations([])).toEqual({});
    store.saveTranslations({ k1: '하나', k2: '둘' }, T0);
    store.saveTranslations({ k2: '둘2' }, T0);
    expect(store.getTranslations(['k1', 'k2', 'missing'])).toEqual({ k1: '하나', k2: '둘2' });
    const lookup = {
      word: 'hola', lemma: 'hola', reading: '', partOfSpeech: '감탄사',
      meaningKo: '안녕', explanationKo: '', example: '', exampleKo: '',
    };
    expect(store.getWordLookup('es:hola')).toBeNull();
    store.saveWordLookup('es:hola', lookup, T0);
    expect(store.getWordLookup('es:hola')).toEqual(lookup);
  });

  it('dedupes vocab case-insensitively by language+lemma+meaning and filters by language', () => {
    const base = {
      word: 'Casas', lemma: 'casa', reading: '', partOfSpeech: '명사', meaningKo: '집',
      explanationKo: '', example: '', exampleKo: '', lineText: 'las casas', language: 'es' as const,
    };
    const a = store.addVocab(base, T0);
    expect(a.duplicate).toBe(false);
    expect(a.item).toMatchObject({ box: 0, nextReviewAt: T0, lastReviewedAt: null, createdAt: T0, partOfSpeech: '명사' });
    const dup = store.addVocab({ ...base, word: 'casas', lemma: 'CASA ' }, T0 + 5);
    expect(dup.duplicate).toBe(true);
    expect(dup.item.id).toBe(a.item.id);
    const otherMeaning = store.addVocab({ ...base, meaningKo: '건물' }, T0 + 6);
    expect(otherMeaning.duplicate).toBe(false);
    store.addVocab({ ...base, language: 'ja', lemma: 'いえ', meaningKo: '집', word: 'いえ' }, T0 + 7);
    expect(store.listVocab('es')).toHaveLength(2);
    expect(store.listVocab('ja')).toHaveLength(1);
    expect(store.listVocab()).toHaveLength(3);
  });

  it('updates and deletes vocab', () => {
    const { item } = store.addVocab({
      word: 'hola', lemma: 'hola', reading: '', partOfSpeech: '', meaningKo: '안녕',
      explanationKo: '', example: '', exampleKo: '', language: 'es',
    }, T0);
    expect(store.saveVocabReview(item.id, { box: 1, lastReviewedAt: T0 + 1, nextReviewAt: T0 + 2 }))
      .toMatchObject({ box: 1, lastReviewedAt: T0 + 1, nextReviewAt: T0 + 2 });
    expect(store.saveVocabReview(9999, { box: 1, lastReviewedAt: 0, nextReviewAt: 0 })).toBeNull();
    expect(store.deleteVocab(item.id)).toBe(true);
    expect(store.deleteVocab(item.id)).toBe(false);
    expect(store.getVocab(item.id)).toBeNull();
  });
});
