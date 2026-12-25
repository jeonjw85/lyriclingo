import { createAnthropicAdapter } from './anthropic';
import { createGeminiAdapter } from './gemini';
import { createOpenAiAdapter } from './openai';
import { LlmError, type LlmClient, type LlmConfig, type LlmProvider, type ProviderAdapter } from './types';

export { LlmError } from './types';
export type { LlmClient, LlmConfig, LlmProvider } from './types';

export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
  anthropic: 'claude-haiku-4-5',
};

const KEY_ENV: Record<LlmProvider, string> = {
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
};

const ADAPTERS: Record<LlmProvider, () => ProviderAdapter> = {
  openai: createOpenAiAdapter,
  gemini: createGeminiAdapter,
  anthropic: createAnthropicAdapter,
};

function isProvider(value: string): value is LlmProvider {
  return value === 'openai' || value === 'gemini' || value === 'anthropic';
}

export function resolveLlmConfig(env: Record<string, string | undefined>): LlmConfig | null {
  const provider = (env.LLM_PROVIDER ?? '').trim().toLowerCase();
  if (!isProvider(provider)) return null;
  const apiKey = (env[KEY_ENV[provider]] ?? '').trim();
  if (!apiKey) return null;
  const model = (env.LLM_MODEL ?? '').trim() || DEFAULT_MODELS[provider];
  const config: LlmConfig = { provider, model, apiKey };
  const baseUrl = (env.LLM_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (provider === 'openai' && baseUrl) config.baseUrl = baseUrl;
  return config;
}

export function createLlmClient(config: LlmConfig, fetchFn: typeof fetch = fetch): LlmClient {
  const adapter = ADAPTERS[config.provider]();

  return {
    provider: config.provider,
    model: config.model,

    async completeJson(system: string, user: string): Promise<unknown> {
      for (let attempt = 0; attempt < 2; attempt++) {
        let res: Response;
        try {
          res = await fetchFn(adapter.endpoint(config), {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...adapter.headers(config) },
            body: JSON.stringify(adapter.body(system, user, config)),
            signal: AbortSignal.timeout(60_000),
          });
        } catch {
          throw new LlmError('LLM 네트워크 오류');
        }
        if (!res.ok) throw new LlmError(`${config.provider} 요청 실패 (${res.status})`);
        try {
          return adapter.extract(await res.json());
        } catch {
          // 응답을 해석하지 못하면 한 번 더 시도한다.
        }
      }
      throw new LlmError('LLM 응답을 해석할 수 없습니다');
    },
  };
}
