import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { LANGUAGES, LANGUAGE_LABELS, type Language, type VocabItem } from '../../../shared/types';
import { ApiError, api } from '../api';
import { ReviewSession } from '../components/ReviewSession';

type Filter = Language | 'all';

export function VocabPage(): ReactElement {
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
      setError(err instanceof ApiError ? err.message : '단어장을 불러오지 못했습니다');
    } finally {
      setLoading(false);
    }
  }, [languageFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDelete(id: number) {
    try {
      await api.deleteVocab(id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '단어를 삭제하지 못했습니다');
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
            ← 검색
          </Link>
          <h1>단어장</h1>
        </div>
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
              <label htmlFor="vocab-language">언어</label>
              <select
                id="vocab-language"
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value as Filter)}
              >
                <option value="all">전체</option>
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {LANGUAGE_LABELS[lang]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field grow">
              <label htmlFor="vocab-search">검색</label>
              <input
                id="vocab-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="단어·뜻 검색"
              />
            </div>
            <button type="button" className="button primary" disabled={dueCount === 0} onClick={startReview}>
              복습 시작 ({dueCount})
            </button>
          </div>

          {error && (
            <div className="banner error" role="alert">
              {error}
              <button type="button" className="button retry-button" onClick={() => void load()}>
                다시 시도
              </button>
            </div>
          )}

          {loading && items.length === 0 ? (
            <p className="muted">불러오는 중…</p>
          ) : items.length === 0 ? (
            <p className="muted">저장한 단어가 없습니다. 학습 화면에서 단어를 클릭해 저장해 보세요.</p>
          ) : visible.length === 0 ? (
            <p className="muted">검색 결과가 없습니다.</p>
          ) : (
            <ul className="vocab-list">
              {visible.map((item) => (
                <li key={item.id} className="card vocab-item">
                  <div className="vocab-item-main">
                    <div className="vocab-word-row">
                      <strong>{item.word}</strong>
                      {item.reading && <span className="muted">{item.reading}</span>}
                      <span className="badge">{LANGUAGE_LABELS[item.language]}</span>
                      {item.partOfSpeech && <span className="badge">{item.partOfSpeech}</span>}
                    </div>
                    <p className="word-meaning">{item.meaningKo || '뜻 없음'}</p>
                    {item.example && <p className="muted vocab-example">{item.example}</p>}
                    <p className="vocab-meta muted">
                      복습 단계 {item.box} · 다음 복습 {new Date(item.nextReviewAt).toLocaleDateString('ko-KR')}
                    </p>
                  </div>
                  <button type="button" className="button" onClick={() => void handleDelete(item.id)}>
                    삭제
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
