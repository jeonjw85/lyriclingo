import { describe, expect, it } from 'vitest';
import { createLlmClient, DEFAULT_MODELS, resolveLlmConfig } from '../../server/src/services/llm/index';
import { LlmError } from '../../server/src/services/llm/types';

const config = (provider: 'openai' | 'gemini' | 'anthropic') => ({ provider, model: 'test-model', apiKey: 'secret-key' });

describe('resolveLlmConfig', () => {
  it('resolves provider, key and default/overridden model', () => {
    expect(resolveLlmConfig({ LLM_PROVIDER: ' OpenAI ', OPENAI_API_KEY: 'k' }))
      .toEqual({ provider: 'openai', model: DEFAULT_MODELS.openai, apiKey: 'k' });
    expect(resolveLlmConfig({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', LLM_MODEL: ' custom ' }))
      .toEqual({ provider: 'gemini', model: 'custom', apiKey: 'g' });
  });
  it('returns null when provider or matching key is missing/unknown', () => {
    expect(resolveLlmConfig({})).toBeNull();
    expect(resolveLlmConfig({ LLM_PROVIDER: 'openai', GEMINI_API_KEY: 'g' })).toBeNull();
    expect(resolveLlmConfig({ LLM_PROVIDER: 'mistral', OPENAI_API_KEY: 'k' })).toBeNull();
  });
  it('supports an OpenAI-compatible base URL (LLM_BASE_URL) for the openai provider only', () => {
    expect(resolveLlmConfig({ LLM_PROVIDER: 'openai', OPENAI_API_KEY: 'k', LLM_BASE_URL: ' https://gw.example/v1/ ' }))
      .toEqual({ provider: 'openai', model: DEFAULT_MODELS.openai, apiKey: 'k', baseUrl: 'https://gw.example/v1' });
    expect(resolveLlmConfig({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', LLM_BASE_URL: 'https://gw.example/v1' }))
      .toEqual({ provider: 'gemini', model: DEFAULT_MODELS.gemini, apiKey: 'g' });
  });
});

describe('createLlmClient adapters', () => {
  const okFetch = (payload: unknown) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fn = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify(payload), { status: 200 });
    }) as typeof fetch;
    return { fn, calls };
  };

  it('openai: posts JSON mode chat completion and parses content', async () => {
    const { fn, calls } = okFetch({ choices: [{ message: { content: '{"ok":true}' } }] });
    await expect(createLlmClient(config('openai'), fn).completeJson('sys', 'usr')).resolves.toEqual({ ok: true });
    expect(calls[0]!.url).toBe('https://api.openai.com/v1/chat/completions');
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer secret-key');
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.messages[0]).toEqual({ role: 'system', content: 'sys' });
  });

  it('openai: uses LLM_BASE_URL as an OpenAI-compatible endpoint when provided', async () => {
    const { fn, calls } = okFetch({ choices: [{ message: { content: '{"ok":true}' } }] });
    await expect(
      createLlmClient({ ...config('openai'), baseUrl: 'https://gw.example/v1' }, fn).completeJson('s', 'u'),
    ).resolves.toEqual({ ok: true });
    expect(calls[0]!.url).toBe('https://gw.example/v1/chat/completions');
  });

  it('gemini: uses generateContent with JSON mime type and joins text parts', async () => {
    const { fn, calls } = okFetch({ candidates: [{ content: { parts: [{ text: '{"ok":' }, { text: 'true}' }] } }] });
    await expect(createLlmClient(config('gemini'), fn).completeJson('sys', 'usr')).resolves.toEqual({ ok: true });
    expect(calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
    expect((calls[0]!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-key');
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.systemInstruction.parts[0].text).toBe('sys');
  });

  it('anthropic: forces tool use and returns the tool input', async () => {
    const { fn, calls } = okFetch({ content: [{ type: 'tool_use', name: 'respond', input: { ok: true } }] });
    await expect(createLlmClient(config('anthropic'), fn).completeJson('sys', 'usr')).resolves.toEqual({ ok: true });
    expect(calls[0]!.url).toBe('https://api.anthropic.com/v1/messages');
    expect((calls[0]!.init.headers as Record<string, string>)['anthropic-version']).toBe('2023-06-01');
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body.tool_choice).toEqual({ type: 'tool', name: 'respond' });
    expect(body.system).toBe('sys');
  });

  it('retries once on unparseable output, then throws LlmError', async () => {
    let n = 0;
    const flaky = (async () => {
      n++;
      return new Response(JSON.stringify({ choices: [{ message: { content: n === 1 ? 'not json' : '{"ok":1}' } }] }), { status: 200 });
    }) as typeof fetch;
    await expect(createLlmClient(config('openai'), flaky).completeJson('s', 'u')).resolves.toEqual({ ok: 1 });
    expect(n).toBe(2);
    const alwaysBad = (async () => new Response(JSON.stringify({ choices: [{ message: { content: 'nope' } }] }), { status: 200 })) as typeof fetch;
    await expect(createLlmClient(config('openai'), alwaysBad).completeJson('s', 'u')).rejects.toBeInstanceOf(LlmError);
  });

  it('does not retry HTTP errors or network failures', async () => {
    let n = 0;
    const err500 = (async () => { n++; return new Response('err', { status: 500 }); }) as typeof fetch;
    await expect(createLlmClient(config('openai'), err500).completeJson('s', 'u')).rejects.toBeInstanceOf(LlmError);
    expect(n).toBe(1);
    const offline = (async () => { throw new TypeError('net'); }) as typeof fetch;
    await expect(createLlmClient(config('gemini'), offline).completeJson('s', 'u')).rejects.toBeInstanceOf(LlmError);
  });
});
