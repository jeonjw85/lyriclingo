import { describe, expect, it } from 'vitest';
import {
  LOCALES,
  messages,
  localeToDateLocale,
  localizeApiError,
  resolveInitialLocale,
  translate,
  type MessageKey,
} from '../../web/src/i18n/core';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n messages', () => {
  it('defines every key with a non-empty string in all four locales', () => {
    expect(LOCALES).toEqual(['ko', 'en', 'es', 'ja']);
    const koKeys = Object.keys(messages.ko).sort();
    for (const locale of LOCALES) {
      expect(Object.keys(messages[locale]).sort()).toEqual(koKeys);
      for (const key of koKeys) {
        const value = messages[locale][key as MessageKey];
        expect(typeof value).toBe('string');
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps interpolation placeholders identical across locales', () => {
    for (const key of Object.keys(messages.ko) as MessageKey[]) {
      const expected = placeholders(messages.ko[key]);
      for (const locale of LOCALES) {
        expect({ locale, key, vars: placeholders(messages[locale][key]) }).toEqual({ locale, key, vars: expected });
      }
    }
  });

  it('translates and interpolates variables', () => {
    expect(translate('ko', 'vocab.startReview', { count: 3 })).toBe('복습 시작 (3)');
    expect(translate('en', 'vocab.startReview', { count: 0 })).toBe('Start review (0)');
    expect(translate('ja', 'word.lemma', { lemma: 'mirar' })).toBe('原形：mirar');
    expect(translate('es', 'review.source', { source: 'Song — line' })).toBe('Fuente: Song — line');
    // 없는 변수는 그대로 둔다
    expect(translate('en', 'vocab.startReview', {})).toBe('Start review ({count})');
  });
});

describe('resolveInitialLocale', () => {
  it('prefers a valid saved locale', () => {
    expect(resolveInitialLocale('ja', 'en-US')).toBe('ja');
    expect(resolveInitialLocale('es', 'ko-KR')).toBe('es');
  });
  it('falls back to a supported browser language, then Korean', () => {
    expect(resolveInitialLocale(null, 'en-US')).toBe('en');
    expect(resolveInitialLocale(null, 'es-ES')).toBe('es');
    expect(resolveInitialLocale('fr', 'ja-JP')).toBe('ja');
    expect(resolveInitialLocale(null, 'fr-FR')).toBe('ko');
    expect(resolveInitialLocale(null, undefined)).toBe('ko');
  });
});

describe('localizeApiError', () => {
  const t = (key: MessageKey) => translate('en', key);
  it('localizes known API error codes instead of showing the server message', () => {
    expect(localizeApiError('LLM_NOT_CONFIGURED', 'LLM API 키가 설정되지 않았습니다', t))
      .toBe(translate('en', 'apiError.LLM_NOT_CONFIGURED'));
    expect(localizeApiError('NETWORK_ERROR', '서버에 연결할 수 없습니다', t))
      .toBe(translate('en', 'apiError.NETWORK_ERROR'));
  });
  it('keeps the server message for unknown codes', () => {
    expect(localizeApiError('SOMETHING_ELSE', '서버 원문 메시지', t)).toBe('서버 원문 메시지');
  });
});

describe('localeToDateLocale', () => {
  it('maps UI locales to date locales', () => {
    expect(localeToDateLocale('ko')).toBe('ko-KR');
    expect(localeToDateLocale('en')).toBe('en-US');
    expect(localeToDateLocale('es')).toBe('es-ES');
    expect(localeToDateLocale('ja')).toBe('ja-JP');
  });
});
