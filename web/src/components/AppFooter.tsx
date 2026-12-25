import type { ReactElement } from 'react';
import { useI18n } from '../i18n';

const GITHUB_PROFILE = 'https://github.com/jeonjw85';
const REPO_URL = 'https://github.com/jeonjw85/lyriclingo';
const SPONSOR_URL = 'https://github.com/sponsors/jeonjw85';

export function AppFooter(): ReactElement {
  const { t } = useI18n();
  return (
    <footer className="app-footer">
      <a href={GITHUB_PROFILE} target="_blank" rel="noreferrer">
        @jeonjw85
      </a>
      <a href={REPO_URL} target="_blank" rel="noreferrer">
        {t('footer.repository')}
      </a>
      <a href={SPONSOR_URL} target="_blank" rel="noreferrer">
        {t('footer.sponsor')}
      </a>
    </footer>
  );
}
