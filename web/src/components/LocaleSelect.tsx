import type { ReactElement } from 'react';
import { LOCALES, LOCALE_LABELS, useI18n, type Locale } from '../i18n';

export function LocaleSelect(): ReactElement {
  const { locale, setLocale, t } = useI18n();
  return (
    <select
      className="locale-select"
      aria-label={t('locale.label')}
      title={t('locale.label')}
      value={locale}
      onChange={(e) => setLocale(e.target.value as Locale)}
    >
      {LOCALES.map((lang) => (
        <option key={lang} value={lang}>
          {LOCALE_LABELS[lang]}
        </option>
      ))}
    </select>
  );
}
