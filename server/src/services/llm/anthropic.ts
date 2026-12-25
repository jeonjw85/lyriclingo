import type { ProviderAdapter } from './types';

export function createAnthropicAdapter(): ProviderAdapter {
  return {
    endpoint: () => 'https://api.anthropic.com/v1/messages',
    headers: (config) => ({ 'x-api-key': config.apiKey, 'anthropic-version': '2023-06-01' }),
    body: (system, user, config) => ({
      model: config.model,
      max_tokens: 4096,
      system,
      tools: [
        {
          name: 'respond',
          description: 'Return the structured result.',
          input_schema: { type: 'object', additionalProperties: true },
        },
      ],
      tool_choice: { type: 'tool', name: 'respond' },
      messages: [{ role: 'user', content: user }],
    }),
    extract(body) {
      const content = (body as { content?: unknown } | null)?.content;
      if (!Array.isArray(content)) throw new Error('invalid anthropic response');
      const block = content.find(
        (b) => (b as { type?: unknown })?.type === 'tool_use' && (b as { name?: unknown })?.name === 'respond',
      ) as { input?: unknown } | undefined;
      if (!block || block.input === undefined) throw new Error('missing tool_use');
      return block.input;
    },
  };
}
