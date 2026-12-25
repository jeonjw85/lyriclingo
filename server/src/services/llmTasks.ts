import {
  LANGUAGE_LABELS,
  TARGET_LANGUAGE_LABELS,
  type Language,
  type TargetLanguage,
  type WordLookup,
} from '../../../shared/types';
import type { LlmClient } from './llm/types';
import { LlmError } from './llm/types';

export const TRANSLATION_BATCH_SIZE = 20;

export function buildTranslationPrompt(
  language: Language,
  lines: string[],
  targetLanguage: TargetLanguage = 'ko',
): { system: string; user: string } {
  const target = TARGET_LANGUAGE_LABELS[targetLanguage];
  const system =
    `너는 ${LANGUAGE_LABELS[language]} 노래 가사를 ${target}로 번역해 주는 언어 학습 도우미다. ` +
    `입력으로 받은 각 줄을 문맥에 맞는 자연스러운 ${target}로 1:1 번역하라. ` +
    '줄 수와 순서를 그대로 유지하고, 번역 외의 설명이나 해설은 덧붙이지 마라. ' +
    '반드시 다른 텍스트 없이 {"translations": ["번역1", "번역2", ...]} 형식의 JSON 객체만 반환하라.';
  const user = JSON.stringify({ language: LANGUAGE_LABELS[language], targetLanguage: target, lines });
  return { system, user };
}

export function parseTranslations(result: unknown, expectedCount: number): string[] {
  const translations = (result as { translations?: unknown } | null)?.translations;
  if (
    !translations ||
    !Array.isArray(translations) ||
    translations.length !== expectedCount ||
    !translations.every((item) => typeof item === 'string')
  ) {
    throw new LlmError('번역 응답 형식이 올바르지 않습니다');
  }
  return translations as string[];
}

export async function translateLines(
  llm: LlmClient,
  language: Language,
  lines: string[],
  targetLanguage: TargetLanguage = 'ko',
): Promise<string[]> {
  if (lines.length === 0) return [];
  const { system, user } = buildTranslationPrompt(language, lines, targetLanguage);
  const result = await llm.completeJson(system, user);
  return parseTranslations(result, lines.length);
}

export function buildWordPrompt(
  language: Language,
  word: string,
  lineText: string,
  songTitle?: string,
  targetLanguage: TargetLanguage = 'ko',
): { system: string; user: string } {
  const target = TARGET_LANGUAGE_LABELS[targetLanguage];
  const system =
    `너는 ${target} 사용자를 위한 ${LANGUAGE_LABELS[language]} 언어 학습 사전이다. ` +
    '주어진 단어를 가사 줄의 문맥 안에서 설명하라. ' +
    '설명 없이 JSON 객체 하나만 반환하라. 키는 word, lemma, reading, partOfSpeech, meaningKo, explanationKo, example, exampleKo 이다. ' +
    'lemma는 사전 원형(스페인어 원형 동사, 일본어 사전형 등), reading은 일본어 가나 읽기 등 발음 참고(불필요하면 빈 문자열), ' +
    `partOfSpeech는 품사(${target}로 표기), meaningKo는 ${target} 뜻, explanationKo는 이 문맥에서의 의미와 활용·문법을 설명하는 ${target} 1~2문장, ` +
    `example은 학습 언어 예문, exampleKo는 그 예문의 ${target} 번역이다.`;
  const user = JSON.stringify({
    language: LANGUAGE_LABELS[language],
    targetLanguage: target,
    word,
    line: lineText,
    song: songTitle ?? '',
  });
  return { system, user };
}

const WORD_FIELDS = [
  'lemma',
  'reading',
  'partOfSpeech',
  'meaningKo',
  'explanationKo',
  'example',
  'exampleKo',
] as const;

export function parseWordLookup(result: unknown, word: string): WordLookup {
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new LlmError('단어 설명을 해석할 수 없습니다');
  }
  const raw = result as Record<string, unknown>;
  const out: WordLookup = {
    word,
    lemma: '',
    reading: '',
    partOfSpeech: '',
    meaningKo: '',
    explanationKo: '',
    example: '',
    exampleKo: '',
  };
  for (const field of WORD_FIELDS) {
    const value = raw[field];
    out[field] = typeof value === 'string' ? value.trim() : '';
  }
  const hasAny = WORD_FIELDS.some((field) => out[field] !== '');
  if (!hasAny) throw new LlmError('단어 설명을 해석할 수 없습니다');
  return out;
}

export async function lookupWord(
  llm: LlmClient,
  input: {
    language: Language;
    word: string;
    lineText: string;
    songTitle?: string;
    targetLanguage?: TargetLanguage;
  },
): Promise<WordLookup> {
  const { system, user } = buildWordPrompt(
    input.language,
    input.word,
    input.lineText,
    input.songTitle,
    input.targetLanguage ?? 'ko',
  );
  const result = await llm.completeJson(system, user);
  return parseWordLookup(result, input.word);
}
