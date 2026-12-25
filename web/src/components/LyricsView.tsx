import { useEffect, useRef, useState, type ReactElement } from 'react';
import { lineKey } from '../../../shared/hash';
import type { Language, LyricLine } from '../../../shared/types';
import { useI18n } from '../i18n';
import { tokenizeLine } from '../lib/tokenize';

export interface LyricsViewProps {
  lines: LyricLine[];
  language: Language;
  activeIndex: number;
  translations: Record<string, string>;
  translating: boolean;
  hideTranslations: boolean;
  blind: boolean;
  revealedIndex: number | null;
  onLineClick(index: number): void;
  onWordClick(word: string, lineText: string): void;
}

const AUTO_SCROLL_PAUSE_MS = 5000;

export function LyricsView({
  lines,
  language,
  activeIndex,
  translations,
  translating,
  hideTranslations,
  blind,
  revealedIndex,
  onLineClick,
  onWordClick,
}: LyricsViewProps): ReactElement {
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const [paused, setPaused] = useState(false);

  function pauseAutoScroll() {
    setPaused(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setPaused(false);
    }, AUTO_SCROLL_PAUSE_MS);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (paused || activeIndex < 0) return;
    const el = scrollRef.current?.querySelector(`[data-line-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeIndex, paused]);

  function jumpToActive() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPaused(false);
    const el = scrollRef.current?.querySelector(`[data-line-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  return (
    <div className="lyrics-wrap">
      <div className="lyrics-scroll" ref={scrollRef} onWheel={pauseAutoScroll} onTouchMove={pauseAutoScroll}>
        {lines.map((line, index) => {
          const translation = translations[lineKey(line.text)];
          const blurred = blind && revealedIndex !== index;
          const className = [
            'lyrics-line',
            index === activeIndex ? 'active' : '',
            blurred ? 'blinded' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={index}
              className={className}
              data-line-index={index}
              tabIndex={0}
              aria-current={index === activeIndex ? 'true' : undefined}
              onClick={() => onLineClick(index)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onLineClick(index);
                }
              }}
            >
              <span className="line-text">
                {blurred
                  ? line.text
                  : tokenizeLine(line.text, language).map((token, tokenIndex) =>
                      token.isWord ? (
                        <button
                          key={tokenIndex}
                          type="button"
                          className="word-token"
                          onClick={(e) => {
                            e.stopPropagation();
                            onWordClick(token.text, line.text);
                          }}
                        >
                          {token.text}
                        </button>
                      ) : (
                        <span key={tokenIndex}>{token.text}</span>
                      ),
                    )}
              </span>
              {!hideTranslations && line.text.trim() !== '' &&
                (translation !== undefined ? (
                  <p className="translation">{translation}</p>
                ) : translating ? (
                  <p className="translation placeholder">{t('lyrics.translating')}</p>
                ) : null)}
            </div>
          );
        })}
      </div>
      {paused && activeIndex >= 0 && (
        <button type="button" className="button jump-active" onClick={jumpToActive}>
          {t('lyrics.jumpToActive')}
        </button>
      )}
    </div>
  );
}
