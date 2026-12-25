import { Hono } from 'hono';
import { lineKey, translationCacheKey, wordCacheKey } from '../../../shared/hash';
import { isLanguage, isTargetLanguage } from '../../../shared/types';
import { HttpError, isNonEmptyString, parseIdParam, readJson, readOptionalJson } from '../http';
import type { AppDeps } from '../app';
import { LlmError } from '../services/llm/types';
import { lookupWord, TRANSLATION_BATCH_SIZE, translateLines } from '../services/llmTasks';

const LLM_NOT_CONFIGURED_MESSAGE = 'LLM API 키가 설정되지 않았습니다. .env 파일을 확인해 주세요.';

export function createStudyRoutes(deps: Pick<AppDeps, 'store' | 'llm' | 'now'>): Hono {
  const routes = new Hono();

  routes.post('/songs/:id/translations', async (c) => {
    const id = parseIdParam(c);
    const song = id !== null ? deps.store.getSong(id) : null;
    if (!song || id === null) {
      throw new HttpError(404, 'NOT_FOUND', '곡을 찾을 수 없습니다');
    }
    const lyrics = deps.store.getLyrics(id);
    if (!lyrics) {
      throw new HttpError(400, 'NO_LYRICS', '가사가 없습니다');
    }
    const llm = deps.llm;
    if (!llm) {
      throw new HttpError(503, 'LLM_NOT_CONFIGURED', LLM_NOT_CONFIGURED_MESSAGE);
    }

    const body = await readOptionalJson(c);
    const force = body.force === true;
    const targetLanguage = body.targetLanguage === undefined ? 'ko' : body.targetLanguage;
    if (!isTargetLanguage(targetLanguage)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '지원하지 않는 번역 언어입니다');
    }

    // 응답은 클라이언트가 쓰는 순수 lineKey 기준으로 주고, 저장 캐시만 대상 언어별로 분리한다.
    const unique = new Map<string, string>();
    for (const line of lyrics.lines) {
      const key = lineKey(line.text);
      if (!unique.has(key)) unique.set(key, line.text);
    }
    const allKeys = [...unique.keys()];
    const cacheKeys = allKeys.map((key) => translationCacheKey(targetLanguage, unique.get(key)!));
    const cachedEntries = deps.store.getTranslations(cacheKeys);
    const missing = allKeys.filter((_, index) => force || cachedEntries[cacheKeys[index]!] === undefined);

    let errors = 0;
    for (let i = 0; i < missing.length; i += TRANSLATION_BATCH_SIZE) {
      const chunk = missing.slice(i, i + TRANSLATION_BATCH_SIZE);
      try {
        const out = await translateLines(
          llm,
          song.language,
          chunk.map((key) => unique.get(key)!),
          targetLanguage,
        );
        const entries: Record<string, string> = {};
        chunk.forEach((key, index) => {
          entries[translationCacheKey(targetLanguage, unique.get(key)!)] = out[index]!;
        });
        deps.store.saveTranslations(entries, deps.now());
      } catch (err) {
        if (err instanceof LlmError) {
          errors++;
          continue;
        }
        throw err;
      }
    }

    const finalEntries = deps.store.getTranslations(cacheKeys);
    const translations: Record<string, string> = {};
    allKeys.forEach((key, index) => {
      const value = finalEntries[cacheKeys[index]!];
      if (value !== undefined) translations[key] = value;
    });

    return c.json({ translations, errors });
  });

  routes.post('/word', async (c) => {
    const body = await readJson(c);
    const { language, word, lineText, targetLanguage: rawTargetLanguage } = body;

    if (!isLanguage(language)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '지원하지 않는 언어입니다');
    }
    if (!isNonEmptyString(word) || word.trim().length > 100) {
      throw new HttpError(400, 'VALIDATION_ERROR', '단어가 올바르지 않습니다');
    }
    if (lineText !== undefined && typeof lineText !== 'string') {
      throw new HttpError(400, 'VALIDATION_ERROR', '가사 줄이 올바르지 않습니다');
    }
    const line = typeof lineText === 'string' ? lineText : '';
    if (line.length > 2000) {
      throw new HttpError(400, 'VALIDATION_ERROR', '가사 줄이 너무 깁니다');
    }
    const targetLanguage = rawTargetLanguage === undefined ? 'ko' : rawTargetLanguage;
    if (!isTargetLanguage(targetLanguage)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '지원하지 않는 번역 언어입니다');
    }

    const llm = deps.llm;
    if (!llm) {
      throw new HttpError(503, 'LLM_NOT_CONFIGURED', LLM_NOT_CONFIGURED_MESSAGE);
    }

    const trimmedWord = word.trim();
    const key = wordCacheKey(language, trimmedWord, line, targetLanguage);
    const cached = deps.store.getWordLookup(key);
    if (cached) return c.json(cached);

    try {
      const result = await lookupWord(llm, { language, word: trimmedWord, lineText: line, targetLanguage });
      deps.store.saveWordLookup(key, result, deps.now());
      return c.json(result);
    } catch (err) {
      if (err instanceof LlmError) {
        throw new HttpError(502, 'LLM_ERROR', '단어 설명을 불러오지 못했습니다. 다시 시도해 주세요.');
      }
      throw err;
    }
  });

  return routes;
}
