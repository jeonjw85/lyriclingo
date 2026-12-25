import { useState, type ReactElement } from 'react';
import type { VocabItem } from '../../../shared/types';

export interface ReviewSessionProps {
  queue: VocabItem[];
  songTitles?: Record<number, string>;
  onAnswer(item: VocabItem, known: boolean): Promise<VocabItem | null>;
  onExit(): void;
}

export function ReviewSession({ queue, songTitles, onAnswer, onExit }: ReviewSessionProps): ReactElement {
  const [cards, setCards] = useState<VocabItem[]>(queue);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (cards.length === 0) {
    return (
      <section className="card review-card">
        <p className="review-done">오늘 복습을 마쳤습니다.</p>
        <button type="button" className="button primary" onClick={onExit}>
          단어장으로 돌아가기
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
      setError('저장하지 못했습니다. 다시 시도해 주세요.');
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
        <span className="muted">남은 카드 {cards.length}장</span>
        <button type="button" className="button" onClick={onExit}>
          복습 끝내기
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
            뜻 보기
          </button>
        ) : (
          <div className="card-back">
            <p className="card-meaning">{current.meaningKo || '뜻 없음'}</p>
            {current.explanationKo && <p>{current.explanationKo}</p>}
            {current.example && (
              <div className="word-example">
                <p>{current.example}</p>
                {current.exampleKo && <p className="muted">{current.exampleKo}</p>}
              </div>
            )}
            {source && <p className="muted card-source">출처: {source}</p>}
            <div className="review-actions">
              <button type="button" className="button primary" disabled={busy} onClick={() => void answer(true)}>
                알았어요
              </button>
              <button type="button" className="button" disabled={busy} onClick={() => void answer(false)}>
                몰라요
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
