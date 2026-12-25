import type { LyricLine } from './types';

export const MAX_LOOP_MS = 15_000;

export function loopEndFor(lines: LyricLine[], index: number, videoDurationMs: number): number | null {
  const line = lines[index];
  if (!line || line.t === undefined) return null;

  const start = line.t;
  const hardEnd = start + MAX_LOOP_MS;

  let nextStart: number | null = null;
  for (let i = index + 1; i < lines.length; i++) {
    const t = lines[i]!.t;
    if (t !== undefined && t > start) {
      nextStart = t;
      break;
    }
  }

  let end: number;
  if (nextStart !== null) {
    end = Math.min(nextStart, hardEnd);
  } else {
    const hasDuration = Number.isFinite(videoDurationMs) && videoDurationMs > start;
    end = hasDuration ? Math.min(videoDurationMs, hardEnd) : hardEnd;
  }
  return end;
}

export interface LoopPlaybackState {
  playing: boolean;
  ended: boolean;
  timeMs: number;
  videoDurationMs: number;
}

/**
 * 반복 대상 줄을 다시 시작 지점으로 되감아야 하는지 판단한다.
 * 마지막 줄의 반복 끝이 영상 길이와 같으면 YouTube가 ENDED(playing=false)를 먼저 보내므로
 * ended 상태에서도 되감기를 허용한다(호출부는 이때 play()도 다시 호출해야 한다).
 */
export function shouldLoopSeek(lines: LyricLine[], loopIndex: number | null, state: LoopPlaybackState): boolean {
  if (loopIndex === null) return false;
  if (!state.playing && !state.ended) return false;
  const end = loopEndFor(lines, loopIndex, state.videoDurationMs);
  if (end === null) return false;
  return state.ended || state.timeMs >= end;
}

const SELF_SEEK_TOLERANCE_MS = 800;

/**
 * 외부 시크(YouTube 컨트롤, 처음으로 되감기 등)를 감지했을 때 반복 대상을 다시 정한다.
 * - 새 활성 줄이 있으면 그 줄로 이동
 * - 첫 줄 이전(activeIndex -1)이면 첫 타임드 줄로 이동
 * - 방금 우리가 실행한 반복 시크가 줄 시작보다 아주 살짝 앞선 시각으로 보고되면(직전 줄로 보이면) 대상을 유지
 */
export function retargetLoop(
  lines: LyricLine[],
  loopIndex: number | null,
  activeIndex: number,
  timeMs: number,
): number | null {
  if (activeIndex >= 0) {
    const current = loopIndex !== null ? lines[loopIndex] : undefined;
    if (
      loopIndex !== null &&
      current?.t !== undefined &&
      activeIndex === loopIndex - 1 &&
      current.t - timeMs >= 0 &&
      current.t - timeMs <= SELF_SEEK_TOLERANCE_MS
    ) {
      return loopIndex;
    }
    return activeIndex;
  }
  const firstTimed = lines.findIndex((line) => line.t !== undefined);
  return firstTimed >= 0 ? firstTimed : null;
}

export interface LineSeekTarget {
  t: number;
  index: number | null;
}

/** 이전/다음 줄 이동 대상. 곡 처음 이전이면 index null과 t=0을 돌려준다. */
export function neighborSeek(lines: LyricLine[], activeIndex: number, dir: -1 | 1): LineSeekTarget | null {
  const timed = lines
    .map((line, index) => ({ line, index }))
    .filter((entry) => entry.line.t !== undefined);
  if (timed.length === 0) return null;

  if (dir === -1) {
    for (let i = timed.length - 1; i >= 0; i--) {
      const entry = timed[i]!;
      if (entry.index < activeIndex) return { t: entry.line.t!, index: entry.index };
    }
    return { t: 0, index: null };
  }

  const next = timed.find((entry) => entry.index > activeIndex);
  return next ? { t: next.line.t!, index: next.index } : null;
}
