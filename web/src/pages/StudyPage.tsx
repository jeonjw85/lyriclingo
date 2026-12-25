import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { findActiveLine } from '../../../shared/activeLine';
import { neighborSeek, retargetLoop, shouldLoopSeek, type LineSeekTarget } from '../../../shared/repeat';
import {
  LANGUAGE_LABELS,
  type LyricAlternative,
  type LyricLine,
  type SongView,
} from '../../../shared/types';
import { ApiError, api } from '../api';
import { LyricsView } from '../components/LyricsView';
import { WordPanel } from '../components/WordPanel';
import { useYouTubePlayer } from '../hooks/useYouTubePlayer';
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
                {alt.trackName} — {alt.artistName}
              </span>
              {alt.synced && <span className="badge">싱크</span>}
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => onSave({ lrclibId: alt.lrclibId })}
              >
                이 가사 사용
              </button>
            </li>
          ))}
        </ul>
      )}
      <label htmlFor="raw-lyrics-input" className="field-label">
        가사 직접 입력 (일반 가사 또는 LRC)
      </label>
      <textarea
        id="raw-lyrics-input"
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder={'[00:12.34]가사 한 줄\n또는 일반 텍스트'}
      />
      <button type="button" className="button primary" disabled={busy || !raw.trim()} onClick={() => onSave({ raw })}>
        가사 저장
      </button>
    </div>
  );
}

export function StudyPage() {
  const params = useParams();
  const songId = Number(params.id);

  const [view, setView] = useState<SongView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lyricsBusy, setLyricsBusy] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);

  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
  const [translationErrors, setTranslationErrors] = useState(0);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const translationReqRef = useRef(0);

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
      setLoadError(err instanceof ApiError ? err.message : '곡을 불러오지 못했습니다');
    }
  }, [songId]);

  const loadTranslations = useCallback(async () => {
    const req = ++translationReqRef.current;
    setTranslating(true);
    try {
      const r = await api.translate(songId);
      if (req !== translationReqRef.current) return;
      setTranslations(r.translations);
      setTranslationErrors(r.errors);
      setTranslationError(null);
    } catch (err) {
      if (req !== translationReqRef.current) return;
      setTranslationError(err instanceof ApiError ? err.message : '번역을 불러오지 못했습니다');
    } finally {
      if (req === translationReqRef.current) setTranslating(false);
    }
  }, [songId]);

  useEffect(() => {
    if (!Number.isInteger(songId) || songId <= 0) {
      setView(null);
      setLoadError('곡을 찾을 수 없습니다');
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
        if (!cancelled) setLoadError(err instanceof ApiError ? err.message : '곡을 불러오지 못했습니다');
      });
    return () => {
      cancelled = true;
    };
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
      setLyricsError(err instanceof ApiError ? err.message : '가사를 저장하지 못했습니다');
    } finally {
      setLyricsBusy(false);
    }
  }

  function seekToLine(index: number) {
    const t = lines[index]?.t;
    if (t === undefined) return;
    if (repeatOn) setLoopIndex(index);
    controls.seek(t / 1000);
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
            <Link to="/">검색으로 돌아가기</Link>
          </>
        ) : (
          <p className="muted">불러오는 중…</p>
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
            ← 검색
          </Link>
          <div>
            <h1>{song.title}</h1>
            <span className="muted">{song.channel}</span>
          </div>
          <span className="badge">{LANGUAGE_LABELS[song.language]}</span>
        </div>
        <nav>
          <Link to="/vocab">단어장</Link>
        </nav>
      </header>

      <div className="study-layout">
        <section className="player-column">
          <div className="player-box">
            <div ref={playerContainer} className="player-frame" />
            {player.errorCode !== null && (
              <div className="player-error" role="alert">
                <p>이 영상은 사이트에서 재생할 수 없습니다. 다른 검색 결과를 선택하세요.</p>
                <Link to="/">검색으로 돌아가기</Link>
              </div>
            )}
          </div>
          <div className="player-controls">
            <button type="button" className="button primary" onClick={controls.toggle} disabled={!player.ready}>
              {player.playing ? '일시정지' : '재생'}
            </button>
            <button
              type="button"
              className="button"
              disabled={prevTarget === null}
              onClick={() => prevTarget !== null && seekToTarget(prevTarget)}
            >
              이전 줄
            </button>
            <button
              type="button"
              className="button"
              disabled={nextTarget === null}
              onClick={() => nextTarget !== null && seekToTarget(nextTarget)}
            >
              다음 줄
            </button>
            <button
              type="button"
              className="button"
              aria-pressed={repeatOn}
              disabled={!synced}
              title={synced ? '현재 줄을 반복합니다' : '싱크 가사가 있을 때 사용할 수 있습니다'}
              onClick={toggleRepeat}
            >
              현재 줄 반복
            </button>
            <label className="rate-control">
              <span className="field-label">속도</span>
              <select
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
              >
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
              <h2>가사를 찾지 못했습니다</h2>
              <p className="muted">
                LRCLIB에서 가사를 찾지 못했거나 아직 불러오지 않았습니다. 가사를 직접 붙여넣거나 아래 후보를
                선택하세요.
              </p>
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
                  번역 숨기기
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
                  가사 가리기 (블라인드 테스트)
                </button>
              </div>

              {hasTranslationProblem && (
                <div className="banner error" role="alert">
                  {translationError ?? '일부 번역을 불러오지 못했습니다.'}
                  <button type="button" className="button retry-button" onClick={() => void loadTranslations()}>
                    다시 시도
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
                <summary>다른 가사 선택 / 직접 입력</summary>
                <LyricsForm alternatives={alternatives} busy={lyricsBusy} error={lyricsError} onSave={saveLyrics} />
              </details>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
