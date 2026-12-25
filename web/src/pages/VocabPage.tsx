import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { LANGUAGES, type Language, type VocabItem } from '../../../shared/types';
import { api } from '../api';
import { LocaleSelect } from '../components/LocaleSelect';
import { ReviewSession } from '../components/ReviewSession';
import { localeToDateLocale, useErrorMessage, useI18n } from '../i18n';

type Filter = Language | 'all';

export function VocabPage(): ReactElement {
  const { t, locale } = useI18n();
  const errorMessage = useErrorMessage();

  const [languageFilter, setLanguageFilter] = useState<Filter>('all');
  const [items, setItems] = useState<VocabItem[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<{ key: number; cards: VocabItem[] } | null>(null);
  const [songTitles, setSongTitles] = useState<Record<number, string>>({});

  useEffect(() => {
    api
      .listSongs()
      .then((r) => setSongTitles(Object.fromEntries(r.songs.map((song) => [song.id, song.title]))))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.listVocab(languageFilter === 'all' ? undefined : languageFilter);
      setItems(r.items);
      setDueCount(r.dueCount);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'vocab.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [languageFilter, errorMessage]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDelete(id: number) {
    try {
      await api.deleteVocab(id);
      await load();
    } catch (err) {
      setError(errorMessage(err, 'vocab.deleteFailed'));
    }
  }

  async function handleAnswer(item: VocabItem, known: boolean): Promise<VocabItem | null> {
    try {
      const { item: updated } = await api.reviewVocab(item.id, known);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      return updated;
    } catch {
      return null;
    }
  }

  function startReview() {
    const now = Date.now();
    const due = items
      .filter((item) => item.nextReviewAt <= now)
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
    if (due.length === 0) return;
    setSession({ key: now, cards: due });
  }

  const needle = search.trim().toLowerCase();
  const visible = needle
    ? items.filter((item) =>
        [item.word, item.lemma, item.meaningKo].some((value) => value.toLowerCase().includes(needle)),
      )
    : items;

  return (
    <main className="container">
      <header className="app-header">
        <div className="study-title">
          <Link to="/" className="back-link">
            {t('common.backToSearch')}
          </Link>
          <h1>{t('vocab.title')}</h1>
        </div>
        <nav>
          <LocaleSelect />
        </nav>
      </header>

      {session ? (
        <ReviewSession
          key={session.key}
          queue={session.cards}
          songTitles={songTitles}
          onAnswer={handleAnswer}
          onExit={() => {
            setSession(null);
            void load();
          }}
        />
      ) : (
        <>
          <div className="vocab-controls card">
            <div className="field">
              <label htmlFor="vocab-language">{t('vocab.languageLabel')}</label>
              <select
                id="vocab-language"
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value as Filter)}
              >
                <option value="all">{t('vocab.all')}</option>
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {t(`lang.${lang}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field grow">
              <label htmlFor="vocab-search">{t('vocab.searchLabel')}</label>
              <input
                id="vocab-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('vocab.searchPlaceholder')}
              />
            </div>
            <button type="button" className="button primary" disabled={dueCount === 0} onClick={startReview}>
              {t('vocab.startReview', { count: dueCount })}
            </button>
          </div>

          {error && (
            <div className="banner error" role="alert">
              {error}
              <button type="button" className="button retry-button" onClick={() => void load()}>
                {t('common.retry')}
              </button>
            </div>
          )}

          {loading && items.length === 0 ? (
            <p className="muted">{t('common.loading')}</p>
          ) : items.length === 0 ? (
            <p className="muted">{t('vocab.empty')}</p>
          ) : visible.length === 0 ? (
            <p className="muted">{t('common.noResults')}</p>
          ) : (
            <ul className="vocab-list">
              {visible.map((item) => (
                <li key={item.id} className="card vocab-item">
                  <div className="vocab-item-main">
                    <div className="vocab-word-row">
                      <strong>{item.word}</strong>
                      {item.reading && <span className="muted">{item.reading}</span>}
                      <span className="badge">{t(`lang.${item.language}`)}</span>
                      {item.partOfSpeech && <span className="badge">{item.partOfSpeech}</span>}
                    </div>
                    <p className="word-meaning">{item.meaningKo || t('vocab.noMeaning')}</p>
                    {item.example && <p className="muted vocab-example">{item.example}</p>}
                    <p className="vocab-meta muted">
                      {t('vocab.reviewMeta', {
                        box: item.box,
                        date: new Date(item.nextReviewAt).toLocaleDateString(localeToDateLocale(locale)),
                      })}
                    </p>
                  </div>
                  <button type="button" className="button" onClick={() => void handleDelete(item.id)}>
                    {t('common.delete')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
