import type { LyricLine } from './types';

export function findActiveLine(lines: LyricLine[], timeMs: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let result = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const t = lines[mid]!.t;
    if (t === undefined) {
      // 타임스탬프 없는 줄은 건너뛴다(싱크 가사에서는 모든 줄에 t가 있지만 방어적으로 처리).
      hi = mid - 1;
      continue;
    }
    if (t <= timeMs) {
      result = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result;
}
