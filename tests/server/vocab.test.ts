import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../shared/review';
import { makeApp, NOW, seedSong, sendJson } from './helpers';

const item = {
  language: 'es', word: 'Casas', lemma: 'casa', reading: '', partOfSpeech: '명사', meaningKo: '집',
  explanationKo: '', example: '', exampleKo: '', lineText: 'las casas',
};

describe('vocab API', () => {
  it('saves, dedupes, lists with language filter and dueCount', async () => {
    const { app } = makeApp();
    const res = await sendJson(app, 'POST', '/api/vocab', item);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.duplicate).toBe(false);
    expect(body.item).toMatchObject({ language: 'es', lemma: 'casa', box: 0, nextReviewAt: NOW });
    const dup = await (await sendJson(app, 'POST', '/api/vocab', { ...item, lemma: 'CASA', word: 'casas' })).json();
    expect(dup).toMatchObject({ duplicate: true, item: { id: body.item.id } });
    await sendJson(app, 'POST', '/api/vocab', { ...item, language: 'ja', word: 'いえ', lemma: 'いえ' });
    const es = await (await app.request('/api/vocab?language=es')).json();
    expect(es.items).toHaveLength(1);
    expect(es.dueCount).toBe(1);
    const all = await (await app.request('/api/vocab')).json();
    expect(all.items).toHaveLength(2);
    expect(all.dueCount).toBe(2);
    expect((await app.request('/api/vocab?language=fr')).status).toBe(400);
  });

  it('reviews with the shared schedule and updates dueCount', async () => {
    let clock = NOW;
    const { app } = makeApp({ now: () => clock });
    const created = await (await sendJson(app, 'POST', '/api/vocab', item)).json();
    const known = await (await sendJson(app, 'POST', `/api/vocab/${created.item.id}/review`, { known: true })).json();
    expect(known.item).toMatchObject({ box: 1, lastReviewedAt: NOW, nextReviewAt: NOW + DAY_MS });
    expect((await (await app.request('/api/vocab')).json()).dueCount).toBe(0);
    clock = NOW + DAY_MS;
    expect((await (await app.request('/api/vocab')).json()).dueCount).toBe(1);
    const again = await (await sendJson(app, 'POST', `/api/vocab/${created.item.id}/review`, { known: true })).json();
    expect(again.item).toMatchObject({ box: 2, nextReviewAt: NOW + 4 * DAY_MS });
    const forgot = await (await sendJson(app, 'POST', `/api/vocab/${created.item.id}/review`, { known: false })).json();
    expect(forgot.item).toMatchObject({ box: 0, nextReviewAt: NOW + DAY_MS });
  });

  it('rejects an unknown songId with 400 instead of a foreign key 500, and accepts an existing song', async () => {
    const { app } = makeApp();
    const bad = await sendJson(app, 'POST', '/api/vocab', { ...item, songId: 999 });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe('VALIDATION_ERROR');

    const second = makeApp();
    const song = seedSong(second.deps.store);
    const ok = await sendJson(second.app, 'POST', '/api/vocab', { ...item, songId: song.id });
    expect(ok.status).toBe(200);
    expect((await ok.json()).item.songId).toBe(song.id);
  });

  it('validates input, handles unknown ids and deletes', async () => {
    const { app } = makeApp();
    expect((await sendJson(app, 'POST', '/api/vocab', { ...item, language: 'fr' })).status).toBe(400);
    expect((await sendJson(app, 'POST', '/api/vocab', { ...item, word: '  ' })).status).toBe(400);
    expect((await sendJson(app, 'POST', '/api/vocab/999/review', { known: true })).status).toBe(404);
    const created = await (await sendJson(app, 'POST', '/api/vocab', item)).json();
    expect((await sendJson(app, 'POST', `/api/vocab/${created.item.id}/review`, {})).status).toBe(400);
    expect(await (await app.request(`/api/vocab/${created.item.id}`, { method: 'DELETE' })).json()).toEqual({ ok: true });
    expect((await app.request(`/api/vocab/${created.item.id}`, { method: 'DELETE' })).status).toBe(404);
  });
});
