import { Hono } from 'hono';
import type { HealthInfo } from '../../../shared/types';
import type { AppDeps } from '../app';

export function createHealthRoutes(deps: Pick<AppDeps, 'ytdlp' | 'llm'>): Hono {
  const routes = new Hono();

  routes.get('/health', async (c) => {
    const health: HealthInfo = {
      ytdlp: await deps.ytdlp.isAvailable(),
      llm: deps.llm
        ? { configured: true, provider: deps.llm.provider, model: deps.llm.model }
        : { configured: false, provider: null, model: null },
    };
    return c.json(health);
  });

  return routes;
}
