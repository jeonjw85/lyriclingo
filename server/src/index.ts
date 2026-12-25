import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp, type AppDeps } from './app';
import { resolveServeOptions } from './config';
import { openDb } from './db';
import { createLlmClient, resolveLlmConfig } from './services/llm/index';
import { createLrclibClient } from './services/lrclib';
import { createYtdlpRunner } from './services/ytdlp';
import { fetchVideoMeta } from './services/youtube';
import { createStore } from './store';

try {
  process.loadEnvFile();
} catch {
  // .env 파일이 없으면 환경 변수만 사용한다.
}

const llmConfig = resolveLlmConfig(process.env);

const deps: AppDeps = {
  store: createStore(openDb(process.env.DATABASE_PATH ?? 'data/app.db')),
  ytdlp: createYtdlpRunner({ bin: process.env.YTDLP_BIN || 'yt-dlp' }),
  lrclib: createLrclibClient(),
  llm: llmConfig ? createLlmClient(llmConfig) : null,
  fetchVideoMeta: (videoId) => fetchVideoMeta(videoId),
  now: () => Date.now(),
};

const app = createApp(deps);

const staticFiles = serveStatic({ root: './web/dist' });
const indexHtml = serveStatic({ path: './web/dist/index.html' });

app.use('*', async (c, next) => (c.req.path.startsWith('/api/') ? next() : staticFiles(c, next)));
app.get('*', async (c, next) => (c.req.path.startsWith('/api/') ? next() : indexHtml(c, next)));

const { port, hostname } = resolveServeOptions(process.env);

serve({ fetch: app.fetch, port, hostname }, (info) => {
  const llmLabel = llmConfig ? `${llmConfig.provider}/${llmConfig.model}` : 'LLM 미설정';
  console.log(`learn-language: http://${hostname}:${info.port} (${llmLabel})`);
});
