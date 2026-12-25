import { describe, expect, it } from 'vitest';
import { lineKey } from '../../shared/hash';
import { LlmError } from '../../server/src/services/llm/types';
import { makeApp, makeFakeLlm, seedSong, sendJson } from './helpers';

const echoLlm = () => makeFakeLlm((_s, u) => ({ translations: JSON.parse(u).lines.map((l: string) => 'K:' + l) }));
const lookup = {
  word: 'hola', lemma: 'hola', reading: '', partOfSpeech: '감탄사',
  meaningKo: '안녕', explanationKo: '', example: '', exampleKo: '',
};

describe('POST /api/songs/:id/translations', () => {
  it('translates unique lines once, caches them, and re-requests only on force', async () => {
    const llm = echoLlm();
    const { app, deps } = makeApp({ llm });
    const song = seedSong(deps.store, [{ t: 0, text: 'Hola' }, { t: 1000, text: 'Mundo' }, { t: 2000, text: '  hola ' }]);
    const res = await app.request(`/api/songs/${song.id}/translations`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      translations: { [lineKey('Hola')]: 'K:Hola', [lineKey('Mundo')]: 'K:Mundo' }, errors: 0,
    });
    expect(JSON.parse(llm.completeJson.mock.calls[0]![1]).lines).toEqual(['Hola', 'Mundo']);
    await app.request(`/api/songs/${song.id}/translations`, { method: 'POST' });
    expect(llm.completeJson).toHaveBeenCalledTimes(1);
    await sendJson(app, 'POST', `/api/songs/${song.id}/translations`, { force: true });
    expect(llm.completeJson).toHaveBeenCalledTimes(2);
  });

  it('splits more than 20 unique lines into batches', async () => {
    const llm = echoLlm();
    const { app, deps } = makeApp({ llm });
    const lines = Array.from({ length: 25 }, (_, i) => ({ text: `Line ${i + 1}` }));
    const song = seedSong(deps.store, lines);
    const body = await (await app.request(`/api/songs/${song.id}/translations`, { method: 'POST' })).json();
    expect(llm.completeJson).toHaveBeenCalledTimes(2);
    expect(JSON.parse(llm.completeJson.mock.calls[0]![1]).lines).toHaveLength(20);
    expect(JSON.parse(llm.completeJson.mock.calls[1]![1]).lines).toHaveLength(5);
    expect(Object.keys(body.translations)).toHaveLength(25);
    expect(body.errors).toBe(0);
  });

  it('reports failed batches and retries only the missing ones', async () => {
    let failFirst = true;
    const llm = makeFakeLlm((_s, u) => {
      if (failFirst) { failFirst = false; throw new LlmError('boom'); }
      return { translations: JSON.parse(u).lines.map((l: string) => 'K:' + l) };
    });
    const { app, deps } = makeApp({ llm });
    const lines = Array.from({ length: 25 }, (_, i) => ({ text: `Line ${i + 1}` }));
    const song = seedSong(deps.store, lines);
    const first = await (await app.request(`/api/songs/${song.id}/translations`, { method: 'POST' })).json();
    expect(first.errors).toBe(1);
    expect(Object.keys(first.translations)).toHaveLength(5);
    const second = await (await app.request(`/api/songs/${song.id}/translations`, { method: 'POST' })).json();
    expect(second.errors).toBe(0);
    expect(Object.keys(second.translations)).toHaveLength(25);
    expect(JSON.parse(llm.completeJson.mock.calls[2]![1]).lines).toHaveLength(20);
  });

  it('keeps translations per target language in separate caches and still returns bare line keys', async () => {
    const llm = makeFakeLlm((_s, u) => {
      const p = JSON.parse(u);
      return { translations: p.lines.map((l: string) => `${p.targetLanguage}:${l}`) };
    });
    const { app, deps } = makeApp({ llm });
    const song = seedSong(deps.store, [{ t: 0, text: 'Hola' }, { t: 1000, text: 'Mundo' }]);

    const en = await (await sendJson(app, 'POST', `/api/songs/${song.id}/translations`, { targetLanguage: 'en' })).json();
    expect(en).toEqual({
      translations: { [lineKey('Hola')]: '영어:Hola', [lineKey('Mundo')]: '영어:Mundo' }, errors: 0,
    });
    const ja = await (await sendJson(app, 'POST', `/api/songs/${song.id}/translations`, { targetLanguage: 'ja' })).json();
    expect(ja.translations[lineKey('Hola')]).toBe('일본어:Hola');
    const ko = await (await sendJson(app, 'POST', `/api/songs/${song.id}/translations`, {})).json();
    expect(ko.translations[lineKey('Hola')]).toBe('한국어:Hola');
    expect(llm.completeJson).toHaveBeenCalledTimes(3);

    const enAgain = await (await sendJson(app, 'POST', `/api/songs/${song.id}/translations`, { targetLanguage: 'en' })).json();
    expect(enAgain.translations[lineKey('Hola')]).toBe('영어:Hola');
    expect(llm.completeJson).toHaveBeenCalledTimes(3);
  });

  it('rejects an unsupported target language for translations', async () => {
    const { app, deps } = makeApp({ llm: echoLlm() });
    const song = seedSong(deps.store);
    const res = await sendJson(app, 'POST', `/api/songs/${song.id}/translations`, { targetLanguage: 'fr' });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
  });

  it('maps missing song, missing lyrics and missing llm', async () => {
    const { app, deps } = makeApp();
    expect((await app.request('/api/songs/999/translations', { method: 'POST' })).status).toBe(404);
    const noLyrics = deps.store.upsertSong({
      videoId: 'dQw4w9WgXcQ', title: 'S', channel: '', durationSec: null, thumbnailUrl: 't', language: 'es',
    }, 1);
    expect((await (await app.request(`/api/songs/${noLyrics.id}/translations`, { method: 'POST' })).json()).error.code)
      .toBe('NO_LYRICS');
    const song = seedSong(deps.store);
    const res = await app.request(`/api/songs/${song.id}/translations`, { method: 'POST' });
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe('LLM_NOT_CONFIGURED');
  });
});

describe('POST /api/word', () => {
  it('looks up a word once per (language, word, line) and caches it', async () => {
    const llm = makeFakeLlm(() => ({ ...lookup, lemma: ' hola ' }));
    const { app } = makeApp({ llm });
    const res = await sendJson(app, 'POST', '/api/word', { language: 'es', word: 'Hola', lineText: 'Hola amigo' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ...lookup, word: 'Hola', lemma: 'hola' });
    await sendJson(app, 'POST', '/api/word', { language: 'es', word: 'hola', lineText: 'Hola amigo' });
    expect(llm.completeJson).toHaveBeenCalledTimes(1);
    await sendJson(app, 'POST', '/api/word', { language: 'es', word: 'hola', lineText: 'Otra linea' });
    expect(llm.completeJson).toHaveBeenCalledTimes(2);
  });
  it('caches word lookups separately per target language', async () => {
    const llm = makeFakeLlm((_s, u) => {
      const p = JSON.parse(u);
      return { ...lookup, word: p.word, meaningKo: `${p.targetLanguage}:${p.word}` };
    });
    const { app } = makeApp({ llm });
    const request = async (targetLanguage?: string) => {
      const res = await sendJson(app, 'POST', '/api/word', {
        language: 'es', word: 'hola', lineText: 'Hola amigo', targetLanguage,
      });
      return res.json();
    };

    expect((await request('en')).meaningKo).toBe('영어:hola');
    expect((await request('ja')).meaningKo).toBe('일본어:hola');
    expect((await request()).meaningKo).toBe('한국어:hola');
    expect(llm.completeJson).toHaveBeenCalledTimes(3);
    expect((await request('en')).meaningKo).toBe('영어:hola');
    expect(llm.completeJson).toHaveBeenCalledTimes(3);
  });

  it('rejects an unsupported target language on word lookup', async () => {
    const { app } = makeApp({ llm: makeFakeLlm(() => lookup) });
    const res = await sendJson(app, 'POST', '/api/word', {
      language: 'es', word: 'hola', lineText: '', targetLanguage: 'fr',
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
  });

  it('validates input and maps llm failures', async () => {
    const { app } = makeApp({ llm: makeFakeLlm(() => { throw new LlmError('down'); }) });
    for (const bad of [
      { language: 'fr', word: 'a', lineText: '' },
      { language: 'es', word: '   ', lineText: '' },
      { language: 'es', word: 'a'.repeat(101), lineText: '' },
    ]) {
      expect((await sendJson(app, 'POST', '/api/word', bad)).status).toBe(400);
    }
    const failed = await sendJson(app, 'POST', '/api/word', { language: 'es', word: 'hola', lineText: '' });
    expect(failed.status).toBe(502);
    expect((await failed.json()).error.code).toBe('LLM_ERROR');
    const noLlm = makeApp();
    const r = await sendJson(noLlm.app, 'POST', '/api/word', { language: 'es', word: 'hola', lineText: '' });
    expect(r.status).toBe(503);
  });
});
