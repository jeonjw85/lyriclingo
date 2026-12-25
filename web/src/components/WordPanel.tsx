import { useEffect, useState, type ReactElement } from 'react';
import type { Language, WordLookup } from '../../../shared/types';
import { vocabIdentity } from '../../../shared/vocab';
import { api } from '../api';
import { useErrorMessage, useI18n } from '../i18n';

export interface WordPanelProps {
  selection: { word: string; lineText: string } | null;
  language: Language;
  songId: number;
  onClose(): void;
}

export function WordPanel({ selection, language, songId, onClose }: WordPanelProps): ReactElement | null {
  const { t, locale } = useI18n();
  const errorMessage = useErrorMessage();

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
      .lookupWord({ language, word, lineText, targetLanguage: locale })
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
        if (!cancelled) setError(errorMessage(err, 'word.lookupFailed'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // errorMessage는 언어 변경 시에만 바뀌므로 조회 의존성에서 제외한다(locale 변경은 직접 포함).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word, lineText, language, reloadKey, locale]);

  if (selection === null || word === null) return null;

  async function handleSave() {
    if (!lookup) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await api.saveVocab({ ...lookup, language, songId, lineText });
      setSaved(true);
      setSaveMessage(t(res.duplicate ? 'word.duplicateMessage' : 'word.savedMessage'));
    } catch (err) {
      setSaveMessage(errorMessage(err, 'word.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="word-panel card" aria-label={t('word.ariaLabel')}>
      <div className="word-panel-header">
        <strong className="word-panel-word">{selection.word}</strong>
        <button type="button" className="button" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>

      {loading && <p className="muted">{t('word.loading')}</p>}

      {error && (
        <div className="banner error" role="alert">
          {error}
          <button type="button" className="button retry-button" onClick={() => setReloadKey((k) => k + 1)}>
            {t('common.retry')}
          </button>
        </div>
      )}

      {lookup && (
        <div className="word-panel-body">
          {lookup.lemma && lookup.lemma !== lookup.word && (
            <p className="word-meta">{t('word.lemma', { lemma: lookup.lemma })}</p>
          )}
          {lookup.reading && <p className="word-meta">{t('word.reading', { reading: lookup.reading })}</p>}
          {lookup.partOfSpeech && <span className="badge">{lookup.partOfSpeech}</span>}
          <p className="word-meaning">{lookup.meaningKo || t('word.noMeaning')}</p>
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
              {saved ? t('word.saved') : saving ? t('word.saving') : t('word.save')}
            </button>
            {saveMessage && <span className="muted">{saveMessage}</span>}
          </div>
        </div>
      )}
    </aside>
  );
}
