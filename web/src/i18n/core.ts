import { DEFAULT_LOCALE, LOCALES, messages, type Locale, type MessageKey } from './messages';

export { DEFAULT_LOCALE, LOCALES, LOCALE_LABELS, messages } from './messages';
export type { Locale, MessageKey } from './messages';

export type TranslateFn = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const catalog = messages[locale] ?? messages[DEFAULT_LOCALE];
  return interpolate(catalog[key] ?? messages[DEFAULT_LOCALE][key] ?? key, vars);
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** 저장된 값 → 브라우저 언어 → 한국어 순으로 UI 언어를 정한다. */
export function resolveInitialLocale(saved: string | null, navigatorLanguage: string | undefined): Locale {
  if (isLocale(saved)) return saved;
  const prefix = (navigatorLanguage ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return isLocale(prefix) ? prefix : DEFAULT_LOCALE;
}

const DATE_LOCALES: Record<Locale, string> = { ko: 'ko-KR', en: 'en-US', es: 'es-ES', ja: 'ja-JP' };

export function localeToDateLocale(locale: Locale): string {
  return DATE_LOCALES[locale];
}

const API_ERROR_KEYS: Record<string, MessageKey> = {
  YTDLP_UNAVAILABLE: 'apiError.YTDLP_UNAVAILABLE',
  YTDLP_ERROR: 'apiError.YTDLP_ERROR',
  LLM_NOT_CONFIGURED: 'apiError.LLM_NOT_CONFIGURED',
  LLM_ERROR: 'apiError.LLM_ERROR',
  LRCLIB_ERROR: 'apiError.LRCLIB_ERROR',
  NO_LYRICS: 'apiError.NO_LYRICS',
  VALIDATION_ERROR: 'apiError.VALIDATION_ERROR',
  NOT_FOUND: 'apiError.NOT_FOUND',
  NETWORK_ERROR: 'apiError.NETWORK_ERROR',
  HTTP_ERROR: 'apiError.HTTP_ERROR',
  INTERNAL_ERROR: 'apiError.INTERNAL_ERROR',
};

/** 서버 오류 코드를 현재 UI 언어 메시지로 바꾼다. 모르는 코드는 서버 메시지를 그대로 쓴다. */
export function localizeApiError(code: string, serverMessage: string, t: TranslateFn): string {
  const key = API_ERROR_KEYS[code];
  return key ? t(key) : serverMessage;
}
