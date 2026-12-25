import { Hono } from 'hono';
import type { SearchResult } from '../../../shared/types';
import { HttpError } from '../http';
import type { AppDeps } from '../app';
import { YtdlpError, YtdlpUnavailableError } from '../services/ytdlp';
import { looksLikeYouTubeUrl, parseVideoId } from '../services/youtube';

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function createSearchRoutes(deps: Pick<AppDeps, 'ytdlp' | 'fetchVideoMeta'>): Hono {
  const routes = new Hono();

  routes.get('/', async (c) => {
    const q = (c.req.query('q') ?? '').trim();
    if (!q || q.length > 200) {
      throw new HttpError(400, 'VALIDATION_ERROR', '검색어를 입력해 주세요');
    }

    if (looksLikeYouTubeUrl(q) || VIDEO_ID_RE.test(q)) {
      const videoId = parseVideoId(q);
      if (!videoId) {
        throw new HttpError(400, 'VALIDATION_ERROR', '올바른 YouTube 영상 URL이 아닙니다');
      }
      const meta = await deps.fetchVideoMeta(videoId);
      const results: SearchResult[] = meta ? [{ ...meta, durationSec: null }] : [];
      return c.json({ results });
    }

    try {
      const results = await deps.ytdlp.search(q, 5);
      return c.json({ results });
    } catch (err) {
      if (err instanceof YtdlpUnavailableError) {
        throw new HttpError(
          503,
          'YTDLP_UNAVAILABLE',
          'yt-dlp가 설치되어 있지 않습니다. brew install yt-dlp 후 서버를 다시 시작해 주세요.',
        );
      }
      if (err instanceof YtdlpError) {
        throw new HttpError(502, 'YTDLP_ERROR', 'YouTube 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      }
      throw err;
    }
  });

  return routes;
}
