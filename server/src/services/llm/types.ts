export type LlmProvider = 'openai' | 'gemini' | 'anthropic';

export interface LlmClient {
  provider: LlmProvider;
  model: string;
  completeJson(system: string, user: string): Promise<unknown>;
}

export class LlmError extends Error {}

export interface LlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey: string;
  /** OpenAI 호환 게이트웨이를 위한 선택적 base URL (openai 제공자에서만 사용). */
  baseUrl?: string;
}

export interface ProviderAdapter {
  endpoint(config: LlmConfig): string;
  headers(config: LlmConfig): Record<string, string>;
  body(system: string, user: string, config: LlmConfig): unknown;
  extract(body: unknown): unknown;
}
