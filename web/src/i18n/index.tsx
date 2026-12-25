import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { ApiError } from '../api';
import {
  localizeApiError,
  resolveInitialLocale,
  translate,
  type Locale,
  type MessageKey,
  type TranslateFn,
} from './core';

export { LOCALES, LOCALE_LABELS, localeToDateLocale } from './core';
export type { Locale, MessageKey, TranslateFn } from './core';

export const UI_LOCALE_STORAGE_KEY = 'learn-language:ui-locale';

interface I18nContextValue {
  locale: Locale;
  setLocale(locale: Locale): void;
  t: TranslateFn;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }): ReactElement {
  const [locale, setLocaleState] = useState<Locale>(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(UI_LOCALE_STORAGE_KEY);
    } catch {
      // 저장소를 쓸 수 없으면 브라우저 언어로 결정한다.
    }
    return resolveInitialLocale(saved, typeof navigator === 'undefined' ? undefined : navigator.language);
  });

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(UI_LOCALE_STORAGE_KEY, next);
    } catch {
      // 저장 실패는 무시한다(현재 세션에는 적용됨).
    }
  }, []);

  const t = useCallback<TranslateFn>((key, vars) => translate(locale, key, vars), [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

/** API 오류를 현재 UI 언어 메시지로 바꿔 주는 헬퍼. 알 수 없는 오류는 fallbackKey 문구를 쓴다. */
export function useErrorMessage(): (err: unknown, fallbackKey: MessageKey) => string {
  const { t } = useI18n();
  return useCallback(
    (err: unknown, fallbackKey: MessageKey) => {
      if (err instanceof ApiError) return localizeApiError(err.code, err.message, t);
      return t(fallbackKey);
    },
    [t],
  );
}
