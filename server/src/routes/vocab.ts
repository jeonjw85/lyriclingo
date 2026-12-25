import { Hono } from 'hono';
import { nextReview } from '../../../shared/review';
import { isLanguage, type NewVocabInput } from '../../../shared/types';
import { HttpError, isNonEmptyString, parseIdParam, readJson } from '../http';
import type { AppDeps } from '../app';

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function createVocabRoutes(deps: Pick<AppDeps, 'store' | 'now'>): Hono {
  const routes = new Hono();

  routes.get('/', (c) => {
    const language = c.req.query('language');
    if (language !== undefined && !isLanguage(language)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '지원하지 않는 언어입니다');
    }
    const now = deps.now();
    const items = deps.store.listVocab(language);
    const dueCount = items.filter((item) => item.nextReviewAt <= now).length;
    return c.json({ items, dueCount });
  });

  routes.post('/', async (c) => {
    const body = await readJson(c);
    const { language, word, songId } = body;

    if (!isLanguage(language)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '지원하지 않는 언어입니다');
    }
    if (!isNonEmptyString(word)) {
      throw new HttpError(400, 'VALIDATION_ERROR', '단어가 필요합니다');
    }

    let validatedSongId: number | null = null;
    if (songId !== undefined && songId !== null) {
      if (typeof songId !== 'number' || !Number.isInteger(songId) || songId <= 0 || !deps.store.getSong(songId)) {
        throw new HttpError(400, 'VALIDATION_ERROR', '존재하지 않는 곡입니다');
      }
      validatedSongId = songId;
    }

    const input: NewVocabInput = {
      language,
      word: word.trim(),
      lemma: str(body.lemma),
      reading: str(body.reading),
      partOfSpeech: str(body.partOfSpeech),
      meaningKo: str(body.meaningKo),
      explanationKo: str(body.explanationKo),
      example: str(body.example),
      exampleKo: str(body.exampleKo),
      songId: validatedSongId,
      lineText: typeof body.lineText === 'string' ? body.lineText : '',
    };

    return c.json(deps.store.addVocab(input, deps.now()));
  });

  routes.delete('/:id', (c) => {
    const id = parseIdParam(c);
    if (id === null || !deps.store.deleteVocab(id)) {
      throw new HttpError(404, 'NOT_FOUND', '단어를 찾을 수 없습니다');
    }
    return c.json({ ok: true });
  });

  routes.post('/:id/review', async (c) => {
    const id = parseIdParam(c);
    const item = id !== null ? deps.store.getVocab(id) : null;
    if (!item || id === null) {
      throw new HttpError(404, 'NOT_FOUND', '단어를 찾을 수 없습니다');
    }
    const body = await readJson(c);
    if (typeof body.known !== 'boolean') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'known(boolean)이 필요합니다');
    }
    const result = nextReview(item.box, body.known, deps.now());
    const updated = deps.store.saveVocabReview(id, result);
    if (!updated) {
      throw new HttpError(404, 'NOT_FOUND', '단어를 찾을 수 없습니다');
    }
    return c.json({ item: updated });
  });

  return routes;
}
