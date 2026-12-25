import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { lineKey, normalizeLine, sha1Hex, translationCacheKey, wordCacheKey } from '../../shared/hash';

describe('normalizeLine', () => {
  it('trims, collapses whitespace and lowercases', () => {
    expect(normalizeLine('  Hola   Mundo  ')).toBe('hola mundo');
  });
  it('treats full-width spaces and case as the same chorus line', () => {
    // Review Focus #3
    expect(lineKey('Hola\u3000Mundo')).toBe(lineKey('hola mundo'));
    expect(lineKey('  HOLA   mundo ')).toBe(lineKey('hola mundo'));
  });
  it('keeps different lines distinct', () => {
    expect(lineKey('hola mundo')).not.toBe(lineKey('hola mundo!'));
  });
});

describe('sha1Hex', () => {
  it('matches standard SHA-1 test vectors', () => {
    expect(sha1Hex('')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
    expect(sha1Hex('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  });
  it('hashes UTF-8 text and long inputs the same as node:crypto', () => {
    for (const text of ['Hola Mundo', '君の名は。', 'café 🎵', 'a'.repeat(200), 'x'.repeat(55), 'y'.repeat(64)]) {
      expect(sha1Hex(text)).toBe(createHash('sha1').update(text, 'utf8').digest('hex'));
    }
  });
});

describe('lineKey', () => {
  it('is a 40-char SHA-1 hex of the normalized line', () => {
    expect(lineKey('  Hola   Mundo ')).toBe(sha1Hex('hola mundo'));
    expect(lineKey('Hola')).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('wordCacheKey', () => {
  it('depends on language, case-insensitive word, and line', () => {
    expect(wordCacheKey('es', 'Hola', 'Hola mundo')).toBe(wordCacheKey('es', ' hola ', 'Hola mundo'));
    expect(wordCacheKey('es', 'hola', 'Hola mundo')).not.toBe(wordCacheKey('en', 'hola', 'Hola mundo'));
    expect(wordCacheKey('es', 'hola', 'Hola mundo')).not.toBe(wordCacheKey('es', 'hola', 'Hola amigo'));
  });
  it('separates caches by target language while keeping the Korean key format unchanged', () => {
    expect(wordCacheKey('es', 'hola', 'Hola mundo')).toBe(wordCacheKey('es', 'hola', 'Hola mundo', 'ko'));
    expect(wordCacheKey('es', 'hola', 'Hola mundo', 'en')).not.toBe(wordCacheKey('es', 'hola', 'Hola mundo', 'ko'));
    expect(wordCacheKey('es', 'hola', 'Hola mundo', 'en')).not.toBe(wordCacheKey('es', 'hola', 'Hola mundo', 'ja'));
  });
});

describe('translationCacheKey', () => {
  it('keeps the bare line key for Korean and prefixes other target languages', () => {
    expect(translationCacheKey('ko', 'Hola mundo')).toBe(lineKey('Hola mundo'));
    expect(translationCacheKey('en', 'Hola mundo')).toBe(`en:${lineKey('Hola mundo')}`);
    expect(translationCacheKey('es', 'Hola mundo')).not.toBe(translationCacheKey('ja', 'Hola mundo'));
  });
});
