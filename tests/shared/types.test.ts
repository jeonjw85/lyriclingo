import { describe, expect, it } from 'vitest';
import {
  LANGUAGE_LABELS,
  LANGUAGES,
  TARGET_LANGUAGES,
  TARGET_LANGUAGE_LABELS,
  isLanguage,
  isTargetLanguage,
} from '../../shared/types';

describe('Language helpers', () => {
  it('supports es, en, ja only', () => {
    expect(LANGUAGES).toEqual(['es', 'en', 'ja']);
    expect(LANGUAGE_LABELS).toEqual({ es: '스페인어', en: '영어', ja: '일본어' });
    expect(isLanguage('es')).toBe(true);
    expect(isLanguage('ja')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });

  it('supports ko, en, es, ja as target languages for translations and word explanations', () => {
    expect(TARGET_LANGUAGES).toEqual(['ko', 'en', 'es', 'ja']);
    expect(TARGET_LANGUAGE_LABELS).toEqual({ ko: '한국어', en: '영어', es: '스페인어', ja: '일본어' });
    expect(isTargetLanguage('ko')).toBe(true);
    expect(isTargetLanguage('en')).toBe(true);
    expect(isTargetLanguage('es')).toBe(true);
    expect(isTargetLanguage('ja')).toBe(true);
    expect(isTargetLanguage('fr')).toBe(false);
    expect(isTargetLanguage(undefined)).toBe(false);
  });
});
