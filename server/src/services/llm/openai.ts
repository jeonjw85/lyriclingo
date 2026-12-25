import type { ProviderAdapter } from './types';

export function createOpenAiAdapter(): ProviderAdapter {
  return {
    endpoint: (config) =>
      config.baseUrl ? `${config.baseUrl}/chat/completions` : 'https://api.openai.com/v1/chat/completions',
    headers: (config) => ({ authorization: `Bearer ${config.apiKey}` }),
    body: (system, user, config) => ({
      model: config.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    extract(body) {
      const content = (body as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices?.[0]
        ?.message?.content;
      if (typeof content !== 'string') throw new Error('invalid openai response');
      return JSON.parse(content);
    },
  };
}
