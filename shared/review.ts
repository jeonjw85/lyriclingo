export const DAY_MS = 86_400_000;

export const REVIEW_INTERVAL_DAYS = [0, 1, 3, 7, 14] as const;

export interface ReviewResult {
  box: number;
  lastReviewedAt: number;
  nextReviewAt: number;
}

export function nextReview(box: number, known: boolean, now: number): ReviewResult {
  if (!known) {
    return { box: 0, lastReviewedAt: now, nextReviewAt: now };
  }
  const newBox = Math.min(Math.max(box, 0) + 1, 4);
  return {
    box: newBox,
    lastReviewedAt: now,
    nextReviewAt: now + REVIEW_INTERVAL_DAYS[newBox]! * DAY_MS,
  };
}
