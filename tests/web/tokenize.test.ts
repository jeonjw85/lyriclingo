import { describe, expect, it } from 'vitest';
import { tokenizeLine } from '../../web/src/lib/tokenize';

const joined = (text: string, language: 'es' | 'en' | 'ja') =>
  tokenizeLine(text, language).map((t) => t.text).join('');

describe('tokenizeLine', () => {
  it('reconstructs the exact original text for every language', () => {
    for (const [text, language] of [
      ["Don't stop! ¡Vamos, corazón!", 'es'],
      ['Hello, world...', 'en'],
      ['君の名は。走り出す', 'ja'],
    ] as const) {
      expect(joined(text, language)).toBe(text);
    }
  });
  it('marks English words as clickable and punctuation as non-words', () => {
    const tokens = tokenizeLine("Don't stop!", 'en');
    expect(tokens.filter((t) => t.isWord).map((t) => t.text)).toEqual(["Don't", 'stop']);
    expect(tokens.filter((t) => !t.isWord).map((t) => t.text)).toEqual([' ', '!']);
  });
  it('keeps accented Spanish words whole', () => {
    expect(tokenizeLine('corazón roto', 'es').filter((t) => t.isWord).map((t) => t.text)).toEqual(['corazón', 'roto']);
  });
  it('segments Japanese without spaces', () => {
    const tokens = tokenizeLine('君の名は。走り出す', 'ja');
    const words = tokens.filter((t) => t.isWord).map((t) => t.text);
    expect(words.length).toBeGreaterThanOrEqual(2);
    expect(words.join('')).toBe('君の名は走り出す');
    expect(tokens.some((t) => !t.isWord && t.text === '。')).toBe(true);
  });
});
