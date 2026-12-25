import { describe, expect, it } from 'vitest';
import { formatTime } from '../../web/src/lib/format';

describe('formatTime', () => {
  it('formats milliseconds as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(75_000)).toBe('1:15');
    expect(formatTime(600_000)).toBe('10:00');
    expect(formatTime(59_999)).toBe('0:59');
  });
  it('handles invalid input', () => {
    expect(formatTime(-5)).toBe('0:00');
    expect(formatTime(Number.NaN)).toBe('0:00');
  });
});
