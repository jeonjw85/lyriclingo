import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../../web/src/api';

afterEach(() => vi.unstubAllGlobals());
const mockFetch = (body: unknown, status = 200, raw = false) =>
  vi.fn(async (_path: string, _init?: RequestInit) =>
    new Response(raw ? String(body) : JSON.stringify(body), { status }));

describe('api client', () => {
  it('parses successful JSON responses and encodes the search query', async () => {
    const fetchMock = mockFetch({ results: [] });
    vi.stubGlobal('fetch', fetchMock);
    expect(await api.search('despacito')).toEqual({ results: [] });
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/search?q=despacito');
  });
  it('throws ApiError with server code and message', async () => {
    vi.stubGlobal('fetch', mockFetch({ error: { code: 'LLM_NOT_CONFIGURED', message: '키 없음' } }, 503));
    const err = await api.lookupWord({ language: 'es', word: 'hola', lineText: '' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 503, code: 'LLM_NOT_CONFIGURED', message: '키 없음' });
  });
  it('handles non-JSON error bodies and network failures', async () => {
    vi.stubGlobal('fetch', mockFetch('bad gateway', 502, true));
    await expect(api.health()).rejects.toMatchObject({ status: 502, code: 'HTTP_ERROR' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('net'); }));
    await expect(api.health()).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
  it('posts JSON bodies for word lookup', async () => {
    const fetchMock = mockFetch({ word: 'hola' });
    vi.stubGlobal('fetch', fetchMock);
    await api.lookupWord({ language: 'es', word: 'hola', lineText: 'Hola amigo' });
    const [path, init] = fetchMock.mock.calls[0]!;
    expect(path).toBe('/api/word');
    expect(init!.method).toBe('POST');
    expect((init!.headers as Record<string, string>)['content-type']).toBe('application/json');
    expect(JSON.parse(String(init!.body))).toEqual({ language: 'es', word: 'hola', lineText: 'Hola amigo' });
  });
  it('sends the target language with translation and word lookup requests', async () => {
    const fetchMock = mockFetch({});
    vi.stubGlobal('fetch', fetchMock);
    await api.translate(5, false, 'en');
    expect(String(fetchMock.mock.calls[0]![0])).toBe('/api/songs/5/translations');
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ force: false, targetLanguage: 'en' });
    await api.lookupWord({ language: 'ja', word: '夢', lineText: '夢ならば', targetLanguage: 'ja' });
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body))).toEqual({
      language: 'ja', word: '夢', lineText: '夢ならば', targetLanguage: 'ja',
    });
  });
});
