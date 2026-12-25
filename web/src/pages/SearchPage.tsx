import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LANGUAGES,
  isLanguage,
  type HealthInfo,
  type Language,
  type SearchResult,
  type Song,
} from '../../../shared/types';
import { api } from '../api';
import { LocaleSelect } from '../components/LocaleSelect';
import { useErrorMessage, useI18n } from '../i18n';
import { formatTime } from '../lib/format';

const LANGUAGE_STORAGE_KEY = 'learn-language:language';

function initialLanguage(): Language {
  const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isLanguage(saved) ? saved : 'es';
}

export function SearchPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const errorMessage = useErrorMessage();

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [language, setLanguage] = useState<Language>(initialLanguage);

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);

  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [creatingId, setCreatingId] = useState<string | null>(null);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
    api.listSongs().then((r) => setSongs(r.songs)).catch(() => {});
  }, []);

  function handleLanguageChange(next: Language) {
    setLanguage(next);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const q = [title.trim(), artist.trim()].filter(Boolean).join(' ');
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    setResults(null);
    try {
      const r = await api.search(q);
      setResults(r.results);
    } catch (err) {
      setSearchError(errorMessage(err, 'search.errorSearch'));
    } finally {
      setSearching(false);
    }
  }

  async function openSong(result: SearchResult) {
    setCreatingId(result.videoId);
    setSearchError(null);
    try {
      const view = await api.createSong({
        videoId: result.videoId,
        title: result.title,
        channel: result.channel,
        durationSec: result.durationSec,
        thumbnailUrl: result.thumbnailUrl,
        language,
      });
      navigate(`/songs/${view.song.id}`);
    } catch (err) {
      setSearchError(errorMessage(err, 'search.errorOpen'));
      setCreatingId(null);
    }
  }

  return (
    <main className="container">
      <header className="app-header">
        <h1>learn-language</h1>
        <nav>
          <Link to="/vocab">{t('common.vocab')}</Link>
          <LocaleSelect />
        </nav>
      </header>

      <p className="lead">{t('search.lead')}</p>

      {health && !health.ytdlp && <div className="banner warn">{t('search.ytdlpMissing')}</div>}
      {health && !health.llm.configured && <div className="banner warn">{t('search.llmMissing')}</div>}

      <form className="search-form card" onSubmit={handleSubmit}>
        <div className="field grow">
          <label htmlFor="song-title">{t('search.titleLabel')}</label>
          <input
            id="song-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('search.titlePlaceholder')}
            autoComplete="off"
          />
        </div>
        <div className="field">
          <label htmlFor="song-artist">{t('search.artistLabel')}</label>
          <input
            id="song-artist"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder={t('search.artistPlaceholder')}
            autoComplete="off"
          />
        </div>
        <div className="field">
          <label htmlFor="song-language">{t('search.studyLanguage')}</label>
          <select
            id="song-language"
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value as Language)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {t(`lang.${lang}`)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="button primary" disabled={searching || !title.trim()}>
          {searching ? t('search.searching') : t('common.search')}
        </button>
      </form>

      {searchError && (
        <div className="banner error" role="alert">
          {searchError}
        </div>
      )}

      {results !== null && (
        <section className="section">
          <h2>{t('search.results')}</h2>
          {results.length === 0 ? (
            <p className="muted">{t('common.noResults')}</p>
          ) : (
            <ul className="result-list">
              {results.map((result) => (
                <li key={result.videoId} className="result-item card">
                  <img src={result.thumbnailUrl} alt="" className="result-thumb" />
                  <div className="result-body">
                    <strong>{result.title}</strong>
                    <span className="muted">
                      {result.channel}
                      {result.durationSec !== null && ` · ${formatTime(result.durationSec * 1000)}`}
                    </span>
                    <div className="result-actions">
                      <button
                        type="button"
                        className="button primary"
                        disabled={creatingId !== null}
                        onClick={() => openSong(result)}
                      >
                        {creatingId === result.videoId ? t('common.opening') : t('search.learn')}
                      </button>
                      <a
                        href={`https://www.youtube.com/watch?v=${result.videoId}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t('search.watchOnYouTube')}
                      </a>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {songs.length > 0 && (
        <section className="section">
          <h2>{t('search.recent')}</h2>
          <ul className="recent-list">
            {songs.map((song) => (
              <li key={song.id}>
                <Link to={`/songs/${song.id}`} className="recent-item card">
                  <span className="badge">{t(`lang.${song.language}`)}</span>
                  <span className="recent-title">{song.title}</span>
                  <span className="muted">{song.channel}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
