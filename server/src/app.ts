import { Hono } from 'hono';
import type { LlmClient } from './services/llm/types';
import type { LrclibClient } from './services/lrclib';
import type { YtdlpRunner } from './services/ytdlp';
import type { VideoMeta } from './services/youtube';
import type { Store } from './store';
import { HttpError } from './http';
import { createHealthRoutes } from './routes/health';
import { createSearchRoutes } from './routes/search';
import { createSongRoutes } from './routes/songs';
import { createStudyRoutes } from './routes/study';
import { createVocabRoutes } from './routes/vocab';

export interface AppDeps {
  store: Store;
  ytdlp: YtdlpRunner;
  lrclib: LrclibClient;
  llm: LlmClient | null;
  fetchVideoMeta: (videoId: string) => Promise<VideoMeta | null>;
  now: () => number;
}

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: { code: err.code, message: err.message } }, err.status as 400);
    }
    console.error(err);
    return c.json({ error: { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다' } }, 500);
  });

  app.notFound((c) =>
    c.json({ error: { code: 'NOT_FOUND', message: '요청한 경로를 찾을 수 없습니다' } }, 404),
  );

  app.route('/api', createHealthRoutes(deps));
  app.route('/api/search', createSearchRoutes(deps));
  app.route('/api/songs', createSongRoutes(deps));
  app.route('/api', createStudyRoutes(deps));
  app.route('/api/vocab', createVocabRoutes(deps));

  return app;
}
