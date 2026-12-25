import type { ProviderAdapter } from './types';

export function createGeminiAdapter(): ProviderAdapter {
  return {
    endpoint: (config) =>
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`,
    headers: (config) => ({ 'x-goog-api-key': config.apiKey }),
    body: (system, user) => ({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    }),
    extract(body) {
      const parts = (body as { candidates?: Array<{ content?: { parts?: unknown } }> } | null)?.candidates?.[0]
        ?.content?.parts;
      if (!Array.isArray(parts)) throw new Error('invalid gemini response');
      const text = parts.map((part) => (typeof (part as { text?: unknown })?.text === 'string' ? (part as { text: string }).text : '')).join('');
      if (!text) throw new Error('empty gemini response');
      return JSON.parse(text);
    },
  };
}
