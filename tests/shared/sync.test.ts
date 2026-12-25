import { describe, expect, it } from 'vitest';
import { findActiveLine } from '../../shared/activeLine';
import { MAX_LOOP_MS, loopEndFor, neighborSeek, retargetLoop, shouldLoopSeek } from '../../shared/repeat';

const L = [{ t: 1000, text: 'a' }, { t: 5000, text: 'b' }, { t: 9000, text: 'c' }];

describe('findActiveLine', () => {
  it('returns -1 before the first line and for empty/plain input', () => {
    expect(findActiveLine(L, 999)).toBe(-1);
    expect(findActiveLine([], 5000)).toBe(-1);
    expect(findActiveLine([{ text: 'plain' }], 5000)).toBe(-1);
  });
  it('returns the last line whose t <= timeMs', () => {
    expect(findActiveLine(L, 1000)).toBe(0);
    expect(findActiveLine(L, 4999)).toBe(0);
    expect(findActiveLine(L, 5000)).toBe(1);
    expect(findActiveLine(L, 999999)).toBe(2);
  });
});

describe('loopEndFor', () => {
  it('ends at the next line start when within 15s', () => {
    expect(loopEndFor(L, 0, 200_000)).toBe(5000);
    expect(loopEndFor(L, 1, 200_000)).toBe(9000);
  });
  it('caps the loop at 15s when the gap is long and for the last line', () => {
    const far = [{ t: 0, text: 'a' }, { t: 40_000, text: 'b' }];
    expect(loopEndFor(far, 0, 100_000)).toBe(MAX_LOOP_MS);
    expect(loopEndFor(L, 2, 100_000)).toBe(9000 + MAX_LOOP_MS);
    expect(loopEndFor(L, 2, 20_000)).toBe(20_000);
    expect(loopEndFor(L, 2, 0)).toBe(9000 + MAX_LOOP_MS);
  });
  it('never returns a zero-length loop for same-timestamp lines', () => {
    // Review Focus #2
    const same = [{ t: 1000, text: 'a' }, { t: 1000, text: 'a2' }, { t: 6000, text: 'b' }];
    expect(loopEndFor(same, 0, 60_000)).toBe(6000);
    expect(loopEndFor(same, 1, 60_000)).toBe(6000);
    expect(loopEndFor([{ t: 1000, text: 'a' }, { t: 1000, text: 'a2' }], 0, 60_000)).toBe(1000 + MAX_LOOP_MS);
  });
  it('returns null for invalid index or untimed line', () => {
    expect(loopEndFor(L, -1, 10_000)).toBeNull();
    expect(loopEndFor(L, 3, 10_000)).toBeNull();
    expect(loopEndFor([{ text: 'plain' }], 0, 10_000)).toBeNull();
  });
});

describe('neighborSeek', () => {
  it('returns the previous line target and clamps at the beginning of the track', () => {
    expect(neighborSeek(L, -1, 1)).toEqual({ t: 1000, index: 0 });
    expect(neighborSeek(L, -1, -1)).toEqual({ t: 0, index: null });
    expect(neighborSeek(L, 0, -1)).toEqual({ t: 0, index: null });
    expect(neighborSeek(L, 1, -1)).toEqual({ t: 1000, index: 0 });
    expect(neighborSeek(L, 2, -1)).toEqual({ t: 5000, index: 1 });
  });
  it('returns the next line target and null after the last line', () => {
    expect(neighborSeek(L, 0, 1)).toEqual({ t: 5000, index: 1 });
    expect(neighborSeek(L, 2, 1)).toBeNull();
    expect(neighborSeek([{ text: 'plain' }], -1, 1)).toBeNull();
  });
});

describe('retargetLoop', () => {
  it('moves the loop target to a new active line after an external seek', () => {
    expect(retargetLoop(L, 1, 2, 9000)).toBe(2);
    expect(retargetLoop(L, 2, 0, 1000)).toBe(0);
  });
  it('falls back to the first timed line when an external seek lands before the first line', () => {
    // 또 다른 마이너: 반복 켜진 상태에서 0:00으로 시크하면 반복 대상이 첫 줄로 이동해야 한다.
    expect(retargetLoop(L, 2, -1, 0)).toBe(0);
    expect(retargetLoop([{ text: 'plain' }], 2, -1, 0)).toBeNull();
  });
  it('ignores a self-seek that reports a time just before the loop line start', () => {
    // 반복 시크 직후 YouTube가 줄 시작보다 아주 살짝 앞선 시각(예: 13.36초 줄에 13.24초)을 보고해도 대상 유지
    expect(retargetLoop(L, 2, 1, 9000 - 120)).toBe(2);
    // 800ms보다 더 앞이면 사용자가 실제로 이동한 것으로 보고 새 줄로 옮긴다
    expect(retargetLoop(L, 2, 1, 9000 - 1500)).toBe(1);
  });
});

describe('shouldLoopSeek', () => {
  it('seeks while playing when the loop end is reached', () => {
    expect(shouldLoopSeek(L, 0, { playing: true, ended: false, timeMs: 5000, videoDurationMs: 200_000 })).toBe(true);
    expect(shouldLoopSeek(L, 0, { playing: true, ended: false, timeMs: 4999, videoDurationMs: 200_000 })).toBe(false);
  });
  it('keeps repeating the last line even when YouTube already reported ended', () => {
    // 영상 길이 60초, 마지막 줄 시작 58초 → 반복 끝 = 60초. 영상 끝(ENDED)에서 playing=false가 되어도 다시 시크해야 한다.
    const lines = [{ t: 0, text: 'a' }, { t: 58_000, text: 'c' }];
    expect(shouldLoopSeek(lines, 1, { playing: false, ended: true, timeMs: 60_000, videoDurationMs: 60_000 })).toBe(true);
  });
  it('does not seek when paused or when there is no loop target', () => {
    expect(shouldLoopSeek(L, 0, { playing: false, ended: false, timeMs: 6000, videoDurationMs: 200_000 })).toBe(false);
    expect(shouldLoopSeek(L, null, { playing: true, ended: false, timeMs: 6000, videoDurationMs: 200_000 })).toBe(false);
    expect(shouldLoopSeek([{ text: 'plain' }], 0, { playing: true, ended: false, timeMs: 6000, videoDurationMs: 200_000 }))
      .toBe(false);
  });
});
