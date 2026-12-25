import { describe, expect, it } from 'vitest';
import { DAY_MS, nextReview } from '../../shared/review';

const NOW = 1_700_000_000_000;

describe('nextReview', () => {
  it('advances boxes with 1/3/7/14 day intervals and caps at box 4', () => {
    expect(nextReview(0, true, NOW)).toEqual({ box: 1, lastReviewedAt: NOW, nextReviewAt: NOW + 1 * DAY_MS });
    expect(nextReview(1, true, NOW)).toEqual({ box: 2, lastReviewedAt: NOW, nextReviewAt: NOW + 3 * DAY_MS });
    expect(nextReview(2, true, NOW)).toEqual({ box: 3, lastReviewedAt: NOW, nextReviewAt: NOW + 7 * DAY_MS });
    expect(nextReview(3, true, NOW)).toEqual({ box: 4, lastReviewedAt: NOW, nextReviewAt: NOW + 14 * DAY_MS });
    expect(nextReview(4, true, NOW)).toEqual({ box: 4, lastReviewedAt: NOW, nextReviewAt: NOW + 14 * DAY_MS });
  });
  it('resets to box 0 and due immediately when unknown', () => {
    expect(nextReview(3, false, NOW)).toEqual({ box: 0, lastReviewedAt: NOW, nextReviewAt: NOW });
  });
});
