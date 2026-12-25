import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { findActiveLine } from '../../../shared/activeLine';
import { neighborSeek, retargetLoop, shouldLoopSeek, type LineSeekTarget } from '../../../shared/repeat';
import type { LyricAlternative, LyricLine, SongView } from '../../../shared/types';
import { api } from '../api';
import { LocaleSelect } from '../components/LocaleSelect';
import { LyricsView } from '../components/LyricsView';
import { WordPanel } from '../components/WordPanel';
import { useYouTubePlayer } from '../hooks/useYouTubePlayer';
import { useErrorMessage, useI18n } from '../i18n';
import { formatTime } from '../lib/format';

type LyricsBody = { raw: string } | { lrclibId: number };

const EMPTY_LINES: LyricLine[] = [];
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25];

function LyricsForm({
  alternatives,
  busy,
  error,
  onSave,
}: {
  alternatives: LyricAlternative[];
  busy: boolean;
  error: string | null;
  onSave: (body: LyricsBody) => void;
}) {
  const { t } = useI18n();
  const [raw, setRaw] = useState('');

  return (
    <div className="lyrics-form">
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      {alternatives.length > 0 && (
        <ul className="alt-list">
          {alternatives.map((alt) => (
            <li key={alt.lrclibId}>
              <span>
                {alt.trackName} - {alt.artistName}
              </span>
              {alt.synced && <span className="badge">{t('common.syncBadge')}</span>}
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => onSave({ lrclibId: alt.lrclibId })}
              >
                {t('study.useThisLyrics')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <label htmlFor="raw-lyrics-input" className="field-label">
        {t('study.manualLyricsLabel')}
      </label>
      <textarea
        id="raw-lyrics-input"
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder={t('study.manualLyricsPlaceholder')}
      />
      <button type="button" className="button primary" disabled={busy || !raw.trim()} onClick={() => onSave({ raw })}>
        {t('study.saveLyrics')}
      </button>
    </div>
  );
}

export function StudyPage() {
  const params = useParams();
  const songId = Number(params.id);
  const { t, locale } = useI18n();
  const errorMessage = useErrorMessage();

  const [view, setView] = useState<SongView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lyricsBusy, setLyricsBusy] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);

  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
  const [translationErrors, setTranslationErrors] = useState(0);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const translationReqRef = useRef(0);
  const translationLocaleRef = useRef(locale);

  const [hideTranslations, setHideTranslations] = useState(false);
  const [blind, setBlind] = useState(false);
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null);
  const [repeatOn, setRepeatOn] = useState(false);
  const [loopIndex, setLoopIndex] = useState<number | null>(null);
  const [rate, setRate] = useState(1);
  const [selection, setSelection] = useState<{ word: string; lineText: string } | null>(null);
  const lastSampleRef = useRef<{ time: number; at: number } | null>(null);

  const playerContainer = useRef<HTMLDivElement>(null);
  const { state: player, controls } = useYouTubePlayer(view?.song.videoId ?? '', playerContainer);

  const lyrics = view?.lyrics ?? null;
  const lines = lyrics?.lines ?? EMPTY_LINES;
  const synced = lyrics?.synced ?? false;
  const activeIndex = synced ? findActiveLine(lines, Math.round(player.timeSec * 1000)) : -1;

  const refresh = useCallback(async () => {
    try {
      setView(await api.getSong(songId));
      setSelection(null);
    } catch (err) {
      setLoadError(errorMessage(err, 'study.loadFailed'));
    }
  }, [songId, errorMessage]);

  const loadTranslations = useCallback(async () => {
    const req = ++translationReqRef.current;
    // UI 언어가 바뀌면 이전 언어 번역을 지우고 새 대상 언어로 다시 불러온다.
    if (translationLocaleRef.current !== locale) {
      translationLocaleRef.current = locale;
      setTranslations({});
      setTranslationErrors(0);
      setTranslationError(null);
    }
    setTranslating(true);
    try {
      const r = await api.translate(songId, false, locale);
      if (req !== translationReqRef.current) return;
      setTranslations(r.translations);
      setTranslationErrors(r.errors);
      setTranslationError(null);
    } catch (err) {
      if (req !== translationReqRef.current) return;
      setTranslationError(errorMessage(err, 'study.translationLoadFailed'));
    } finally {
      if (req === translationReqRef.current) setTranslating(false);
    }
  }, [songId, errorMessage, locale]);

  useEffect(() => {
    if (!Number.isInteger(songId) || songId <= 0) {
      setView(null);
      setLoadError(t('study.songNotFound'));
      return;
    }
    let cancelled = false;
    setView(null);
    setLoadError(null);
    setLyricsError(null);
    api
      .getSong(songId)
      .then((v) => {
        if (!cancelled) setView(v);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err, 'study.loadFailed'));
      });
    return () => {
      cancelled = true;
    };
    // errorMessage/t는 언어가 바뀌어도 곡을 다시 불러오지 않도록 의존성에서 제외한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId]);

  useEffect(() => {
    setHideTranslations(false);
    setBlind(false);
    setRevealedIndex(null);
    setRepeatOn(false);
    setLoopIndex(null);
    setRate(1);
    setSelection(null);
  }, [songId]);

  const lyricsRaw = lyrics?.raw ?? null;
  useEffect(() => {
    setRepeatOn(false);
    setLoopIndex(null);
    if (lyricsRaw === null) {
      translationReqRef.current++;
      setTranslations({});
      setTranslating(false);
      setTranslationErrors(0);
      setTranslationError(null);
      return;
    }
    void loadTranslations();
  }, [songId, lyricsRaw, loadTranslations]);

  useEffect(() => {
    setRevealedIndex((cur) => (cur !== null && cur !== activeIndex ? null : cur));
  }, [activeIndex]);

  // 외부 시크(YouTube 컨트롤 등)를 감지해 반복 대상을 새 활성 줄로 옮긴다.
  useEffect(() => {
    const now = performance.now();
    const prev = lastSampleRef.current;
    lastSampleRef.current = { time: player.timeSec, at: now };
    if (prev === null) return;
    const delta = player.timeSec - prev.time;
    const elapsedSec = Math.max(0, (now - prev.at) / 1000);
    const jumped = player.playing
      ? delta < -0.7 || delta > elapsedSec * rate + 1.0
      : Math.abs(delta) > 0.7;
    if (jumped) {
      setLoopIndex((current) => retargetLoop(lines, current, activeIndex, player.timeSec * 1000));
    }
  }, [player.timeSec, player.playing, activeIndex, rate, lines]);

  // 플레이어가 준비되면(또는 속도를 바꾸면) 선택한 재생 속도를 적용한다. 준비 전 선택도 유지된다.
  useEffect(() => {
    if (player.ready) controls.setRate(rate);
  }, [player.ready, rate, controls]);

  useEffect(() => {
    if (!repeatOn || !synced || loopIndex === null) return;
    const start = lines[loopIndex]?.t;
    if (start === undefined) return;
    const shouldSeek = shouldLoopSeek(lines, loopIndex, {
      playing: player.playing,
      ended: player.ended,
      timeMs: player.timeSec * 1000,
      videoDurationMs: Math.round(player.durationSec * 1000),
    });
    if (!shouldSeek) return;
    controls.seek(start / 1000);
    if (player.ended) controls.play();
  }, [repeatOn, synced, loopIndex, player.playing, player.ended, player.timeSec, player.durationSec, lines, controls]);

  async function saveLyrics(body: LyricsBody) {
    setLyricsBusy(true);
    setLyricsError(null);
    try {
      await api.putLyrics(songId, body);
      await refresh();
    } catch (err) {
      setLyricsError(errorMessage(err, 'study.lyricsSaveFailed'));
    } finally {
      setLyricsBusy(false);
    }
  }

  function seekToLine(index: number) {
    const time = lines[index]?.t;
    if (time === undefined) return;
    if (repeatOn) setLoopIndex(index);
    controls.seek(time / 1000);
  }

  function seekToTarget(target: LineSeekTarget) {
    if (repeatOn) {
      if (target.index !== null) {
        setLoopIndex(target.index);
      } else {
        const firstTimed = lines.findIndex((line) => line.t !== undefined);
        setLoopIndex(firstTimed >= 0 ? firstTimed : null);
      }
    }
    controls.seek(target.t / 1000);
  }

  function handleLineClick(index: number) {
    if (blind && revealedIndex !== index) {
      setRevealedIndex(index);
      return;
    }
    seekToLine(index);
  }

  function toggleRepeat() {
    if (!repeatOn) {
      const firstTimed = lines.findIndex((line) => line.t !== undefined);
      setLoopIndex(activeIndex >= 0 ? activeIndex : firstTimed >= 0 ? firstTimed : null);
    }
    setRepeatOn((v) => !v);
  }

  if (!view) {
    return (
      <main className="container">
        {loadError ? (
          <>
            <div className="banner error" role="alert">
              {loadError}
            </div>
            <Link to="/">{t('common.backToSearchFull')}</Link>
          </>
        ) : (
          <p className="muted">{t('common.loading')}</p>
        )}
      </main>
    );
  }

  const { song, alternatives } = view;
  const prevTarget = synced ? neighborSeek(lines, activeIndex, -1) : null;
  const nextTarget = synced ? neighborSeek(lines, activeIndex, 1) : null;
  const hasTranslationProblem = translationErrors > 0 || translationError !== null;

  return (
    <main className="container">
      <header className="app-header study-header">
        <div className="study-title">
          <Link to="/" className="back-link">
            {t('common.backToSearch')}
          </Link>
          <div>
            <h1>{song.title}</h1>
            <span className="muted">{song.channel}</span>
          </div>
          <span className="badge">{t(`lang.${song.language}`)}</span>
        </div>
        <nav>
          <Link to="/vocab">{t('common.vocab')}</Link>
          <LocaleSelect />
        </nav>
      </header>

      <div className="study-layout">
        <section className="player-column">
          <div className="player-box">
            <div ref={playerContainer} className="player-frame" />
            {player.errorCode !== null && (
              <div className="player-error" role="alert">
                <p>{t('study.embedError')}</p>
                <Link to="/">{t('common.backToSearchFull')}</Link>
              </div>
            )}
          </div>
          <div className="player-controls">
            <button type="button" className="button primary" onClick={controls.toggle} disabled={!player.ready}>
              {player.playing ? t('study.pause') : t('study.play')}
            </button>
            <button
              type="button"
              className="button"
              disabled={prevTarget === null}
              onClick={() => prevTarget !== null && seekToTarget(prevTarget)}
            >
              {t('study.prevLine')}
            </button>
            <button
              type="button"
              className="button"
              disabled={nextTarget === null}
              onClick={() => nextTarget !== null && seekToTarget(nextTarget)}
            >
              {t('study.nextLine')}
            </button>
            <button
              type="button"
              className="button"
              aria-pressed={repeatOn}
              disabled={!synced}
              title={synced ? t('study.repeatTitleOn') : t('study.repeatTitleOff')}
              onClick={toggleRepeat}
            >
              {t('study.repeatLine')}
            </button>
            <label className="rate-control">
              <span className="field-label">{t('study.speed')}</span>
              <select value={rate} onChange={(e) => setRate(Number(e.target.value))}>
                {PLAYBACK_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}x
                  </option>
                ))}
              </select>
            </label>
            <span className="time-display">{formatTime(player.timeSec * 1000)}</span>
          </div>
          <WordPanel
            selection={selection}
            language={song.language}
            songId={song.id}
            onClose={() => setSelection(null)}
          />
        </section>

        <section className="lyrics-panel">
          {lyrics === null ? (
            <div className="card lyrics-empty">
              <h2>{t('study.noLyricsHeading')}</h2>
              <p className="muted">{t('study.noLyricsBody')}</p>
              <LyricsForm alternatives={alternatives} busy={lyricsBusy} error={lyricsError} onSave={saveLyrics} />
            </div>
          ) : (
            <>
              <div className="lyrics-toolbar">
                <button
                  type="button"
                  className="button"
                  aria-pressed={hideTranslations}
                  onClick={() => setHideTranslations((v) => !v)}
                >
                  {t('study.hideTranslations')}
                </button>
                <button
                  type="button"
                  className="button"
                  aria-pressed={blind}
                  onClick={() => {
                    setBlind((v) => !v);
                    setRevealedIndex(null);
                  }}
                >
                  {t('study.blindToggle')}
                </button>
              </div>

              {hasTranslationProblem && (
                <div className="banner error" role="alert">
                  {translationError ?? t('study.someTranslationsFailed')}
                  <button type="button" className="button retry-button" onClick={() => void loadTranslations()}>
                    {t('common.retry')}
                  </button>
                </div>
              )}

              <LyricsView
                lines={lines}
                language={song.language}
                activeIndex={activeIndex}
                translations={translations}
                translating={translating}
                hideTranslations={hideTranslations}
                blind={blind}
                revealedIndex={revealedIndex}
                onLineClick={handleLineClick}
                onWordClick={(word, lineText) => setSelection({ word, lineText })}
              />
              <details className="card lyrics-options">
                <summary>{t('study.lyricsOptions')}</summary>
                <LyricsForm alternatives={alternatives} busy={lyricsBusy} error={lyricsError} onSave={saveLyrics} />
              </details>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
