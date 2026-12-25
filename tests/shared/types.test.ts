import { describe, expect, it } from 'vitest';
import { LANGUAGE_LABELS, LANGUAGES, isLanguage } from '../../shared/types';

describe('Language helpers', () => {
  it('supports es, en, ja only', () => {
    expect(LANGUAGES).toEqual(['es', 'en', 'ja']);
    expect(LANGUAGE_LABELS).toEqual({ es: '스페인어', en: '영어', ja: '일본어' });
    expect(isLanguage('es')).toBe(true);
    expect(isLanguage('ja')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });
});
