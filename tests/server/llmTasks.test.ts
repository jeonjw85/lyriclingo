import { describe, expect, it, vi } from 'vitest';
import { LlmError } from '../../server/src/services/llm/types';
import {
  buildTranslationPrompt,
  buildWordPrompt,
  lookupWord,
  parseTranslations,
  parseWordLookup,
  translateLines,
} from '../../server/src/services/llmTasks';

const fakeLlm = (respond: (system: string, user: string) => unknown) => {
  const completeJson = vi.fn(async (system: string, user: string) => respond(system, user));
  return { provider: 'openai' as const, model: 'fake', completeJson };
};

describe('translation task', () => {
  it('builds a prompt carrying language label and JSON lines', () => {
    const p = buildTranslationPrompt('es', ['Hola', 'Mundo']);
    expect(JSON.parse(p.user)).toEqual({ language: '스페인어', targetLanguage: '한국어', lines: ['Hola', 'Mundo'] });
    expect(p.system).toContain('translations');
    expect(p.system).toContain('한국어로');
  });

  it('translates into the requested target language', () => {
    const p = buildTranslationPrompt('es', ['Hola'], 'en');
    expect(JSON.parse(p.user).targetLanguage).toBe('영어');
    expect(p.system).toContain('영어로');
    expect(p.system).not.toContain('한국어로');

    const llm = fakeLlm((_s, u) => {
      const payload = JSON.parse(u);
      return { translations: payload.lines.map((l: string) => `${payload.targetLanguage}:${l}`) };
    });
    return expect(translateLines(llm, 'ja', ['A'], 'es')).resolves.toEqual(['스페인어:A']);
  });
  it('validates the LLM response shape strictly', () => {
    expect(parseTranslations({ translations: ['안녕', '세상'] }, 2)).toEqual(['안녕', '세상']);
    expect(() => parseTranslations({ translations: ['하나'] }, 2)).toThrow(LlmError);
    expect(() => parseTranslations({ translations: [1, 2] }, 2)).toThrow(LlmError);
    expect(() => parseTranslations(['안녕'], 1)).toThrow(LlmError);
  });
  it('translates lines through the llm and skips empty input', async () => {
    const llm = fakeLlm((_s, u) => ({ translations: JSON.parse(u).lines.map((l: string) => 'K:' + l) }));
    await expect(translateLines(llm, 'ja', ['A', 'B'])).resolves.toEqual(['K:A', 'K:B']);
    expect(llm.completeJson).toHaveBeenCalledTimes(1);
    await expect(translateLines(llm, 'ja', [])).resolves.toEqual([]);
    expect(llm.completeJson).toHaveBeenCalledTimes(1);
  });
});

describe('word lookup task', () => {
  const full = {
    word: 'x', lemma: 'casa', reading: '', partOfSpeech: '명사', meaningKo: '집',
    explanationKo: '설명', example: 'Mi casa.', exampleKo: '우리 집.', extra: 'ignored',
  };
  it('builds a prompt with word, line, language and schema keys', () => {
    const p = buildWordPrompt('ja', '走る', '走り出す', 'Song');
    expect(JSON.parse(p.user)).toEqual({
      language: '일본어', targetLanguage: '한국어', word: '走る', line: '走り出す', song: 'Song',
    });
    expect(p.system).toContain('한국어 사용자를 위한');
    expect(p.system).toContain('품사(한국어로 표기)');
    for (const key of ['lemma', 'reading', 'meaningKo', 'explanationKo', 'exampleKo']) expect(p.system).toContain(key);
  });

  it('writes word explanations for the requested target language', async () => {
    const p = buildWordPrompt('ja', '夢', '夢ならば', '', 'en');
    expect(JSON.parse(p.user).targetLanguage).toBe('영어');
    expect(p.system).toContain('영어 사용자를 위한');
    expect(p.system).not.toContain('한국어 사용자를 위한');
    expect(p.system).toContain('품사(영어로 표기)');

    const llm = fakeLlm((_s, u) => ({ ...full, meaningKo: `${JSON.parse(u).targetLanguage}:dream` }));
    const res = await lookupWord(llm, { language: 'ja', word: '夢', lineText: '夢ならば', targetLanguage: 'en' });
    expect(res.meaningKo).toBe('영어:dream');
  });
  it('normalizes fields and always keeps the clicked word', () => {
    expect(parseWordLookup(full, 'Casas')).toEqual({
      word: 'Casas', lemma: 'casa', reading: '', partOfSpeech: '명사', meaningKo: '집',
      explanationKo: '설명', example: 'Mi casa.', exampleKo: '우리 집.',
    });
    expect(parseWordLookup({ meaningKo: ' 집 ' }, 'casa').lemma).toBe('');
    expect(() => parseWordLookup({}, 'casa')).toThrow(LlmError);
    expect(() => parseWordLookup('nope', 'casa')).toThrow(LlmError);
  });
  it('lookupWord goes through the llm client', async () => {
    const llm = fakeLlm(() => full);
    const res = await lookupWord(llm, { language: 'es', word: 'casa', lineText: 'Mi casa' });
    expect(res.meaningKo).toBe('집');
    expect(res.word).toBe('casa');
  });
});
