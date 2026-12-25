import { useEffect, useState, type ReactElement } from 'react';
import type { Language, WordLookup } from '../../../shared/types';
import { vocabIdentity } from '../../../shared/vocab';
import { ApiError, api } from '../api';

export interface WordPanelProps {
  selection: { word: string; lineText: string } | null;
  language: Language;
  songId: number;
  onClose(): void;
}

export function WordPanel({ selection, language, songId, onClose }: WordPanelProps): ReactElement | null {
  const [lookup, setLookup] = useState<WordLookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const word = selection?.word ?? null;
  const lineText = selection?.lineText ?? '';

  useEffect(() => {
    if (word === null) return;
    let cancelled = false;
    setLookup(null);
    setError(null);
    setSaved(false);
    setSaveMessage(null);
    setLoading(true);
    api
      .lookupWord({ language, word, lineText })
      .then(async (res) => {
        if (cancelled) return;
        // 이미 단어장에 있는 단어인지 미리 확인해 첫 화면부터 "저장됨"으로 표시한다.
        let alreadySaved = false;
        try {
          const list = await api.listVocab(language);
          const identity = vocabIdentity(res.lemma, res.word, res.meaningKo);
          alreadySaved = list.items.some((item) => vocabIdentity(item.lemma, item.word, item.meaningKo) === identity);
        } catch {
          alreadySaved = false;
        }
        if (cancelled) return;
        setLookup(res);
        setSaved(alreadySaved);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : '단어 설명을 불러오지 못했습니다');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [word, lineText, language, reloadKey]);

  if (selection === null || word === null) return null;

  async function handleSave() {
    if (!lookup) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await api.saveVocab({ ...lookup, language, songId, lineText });
      setSaved(true);
      setSaveMessage(res.duplicate ? '이미 단어장에 있습니다' : '단어장에 저장했습니다');
    } catch (err) {
      setSaveMessage(err instanceof ApiError ? err.message : '단어장에 저장하지 못했습니다');
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="word-panel card" aria-label="단어 정보">
      <div className="word-panel-header">
        <strong className="word-panel-word">{selection.word}</strong>
        <button type="button" className="button" onClick={onClose}>
          닫기
        </button>
      </div>

      {loading && <p className="muted">찾는 중…</p>}

      {error && (
        <div className="banner error" role="alert">
          {error}
          <button type="button" className="button retry-button" onClick={() => setReloadKey((k) => k + 1)}>
            다시 시도
          </button>
        </div>
      )}

      {lookup && (
        <div className="word-panel-body">
          {lookup.lemma && lookup.lemma !== lookup.word && <p className="word-meta">원형: {lookup.lemma}</p>}
          {lookup.reading && <p className="word-meta">읽기: {lookup.reading}</p>}
          {lookup.partOfSpeech && <span className="badge">{lookup.partOfSpeech}</span>}
          <p className="word-meaning">{lookup.meaningKo || '뜻을 찾지 못했습니다'}</p>
          {lookup.explanationKo && <p className="word-explanation">{lookup.explanationKo}</p>}
          {lookup.example && (
            <div className="word-example">
              <p>{lookup.example}</p>
              {lookup.exampleKo && <p className="muted">{lookup.exampleKo}</p>}
            </div>
          )}
          <div className="word-panel-actions">
            <button
              type="button"
              className="button primary"
              disabled={saving || saved}
              onClick={() => void handleSave()}
            >
              {saved ? '저장됨' : saving ? '저장 중…' : '단어장에 저장'}
            </button>
            {saveMessage && <span className="muted">{saveMessage}</span>}
          </div>
        </div>
      )}
    </aside>
  );
}
