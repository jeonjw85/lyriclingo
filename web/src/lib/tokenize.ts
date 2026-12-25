import type { Language } from '../../../shared/types';

export interface WordToken {
  text: string;
  isWord: boolean;
}

const segmenters = new Map<Language, Intl.Segmenter>();

function getSegmenter(language: Language): Intl.Segmenter {
  let segmenter = segmenters.get(language);
  if (!segmenter) {
    segmenter = new Intl.Segmenter(language, { granularity: 'word' });
    segmenters.set(language, segmenter);
  }
  return segmenter;
}

export function tokenizeLine(text: string, language: Language): WordToken[] {
  const segmenter = getSegmenter(language);
  return Array.from(segmenter.segment(text), (segment) => ({
    text: segment.segment,
    isWord: Boolean(segment.isWordLike) && /\S/.test(segment.segment),
  }));
}
