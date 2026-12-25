import { useState, type ReactElement } from 'react';
import type { VocabItem } from '../../../shared/types';
import { useI18n } from '../i18n';

export interface ReviewSessionProps {
  queue: VocabItem[];
  songTitles?: Record<number, string>;
  onAnswer(item: VocabItem, known: boolean): Promise<VocabItem | null>;
  onExit(): void;
}

export function ReviewSession({ queue, songTitles, onAnswer, onExit }: ReviewSessionProps): ReactElement {
  const { t } = useI18n();
  const [cards, setCards] = useState<VocabItem[]>(queue);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (cards.length === 0) {
    return (
      <section className="card review-card">
        <p className="review-done">{t('review.done')}</p>
        <button type="button" className="button primary" onClick={onExit}>
          {t('review.backToVocab')}
        </button>
      </section>
    );
  }

  const current = cards[0]!;
  const sourceSong = current.songId !== null ? songTitles?.[current.songId] : undefined;
  const source = [sourceSong, current.lineText].filter(Boolean).join(' — ');

  async function answer(known: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const updated = await onAnswer(current, known);
    if (updated === null) {
      setError(t('review.saveFailed'));
      setBusy(false);
      return;
    }
    if (known) {
      setCards((prev) => prev.slice(1));
    } else {
      setCards((prev) => (prev.length > 1 ? [...prev.slice(1), updated] : prev));
    }
    setRevealed(false);
    setBusy(false);
  }

  return (
    <section className="review-session">
      <div className="review-header">
        <span className="muted">{t('review.remaining', { count: cards.length })}</span>
        <button type="button" className="button" onClick={onExit}>
          {t('review.finish')}
        </button>
      </div>

      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}

      <div className="card review-card">
        <p className="card-word">{current.word}</p>
        {(current.reading || current.partOfSpeech) && (
          <p className="card-meta muted">{[current.reading, current.partOfSpeech].filter(Boolean).join(' · ')}</p>
        )}

        {!revealed ? (
          <button type="button" className="button primary" onClick={() => setRevealed(true)}>
            {t('review.showMeaning')}
          </button>
        ) : (
          <div className="card-back">
            <p className="card-meaning">{current.meaningKo || t('vocab.noMeaning')}</p>
            {current.explanationKo && <p>{current.explanationKo}</p>}
            {current.example && (
              <div className="word-example">
                <p>{current.example}</p>
                {current.exampleKo && <p className="muted">{current.exampleKo}</p>}
              </div>
            )}
            {source && <p className="muted card-source">{t('review.source', { source })}</p>}
            <div className="review-actions">
              <button type="button" className="button primary" disabled={busy} onClick={() => void answer(true)}>
                {t('review.known')}
              </button>
              <button type="button" className="button" disabled={busy} onClick={() => void answer(false)}>
                {t('review.unknown')}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
