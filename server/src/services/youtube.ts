export interface VideoMeta {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);

export function thumbnailFor(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

export function looksLikeYouTubeUrl(input: string): boolean {
  return /youtube\.com|youtu\.be/i.test(input);
}

export function parseVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (VIDEO_ID_RE.test(trimmed)) return trimmed;

  let candidate = trimmed;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    if (!looksLikeYouTubeUrl(candidate)) return null;
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  let id: string | null = null;

  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (YT_HOSTS.has(host)) {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else {
      const match = /^\/(?:shorts|embed|live)\/([^/]+)/.exec(url.pathname);
      if (match) id = match[1] ?? null;
    }
  }

  return id && VIDEO_ID_RE.test(id) ? id : null;
}

export async function fetchVideoMeta(videoId: string, fetchFn: typeof fetch = fetch): Promise<VideoMeta | null> {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`,
    )}&format=json`;
    const res = await fetchFn(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: unknown; author_name?: unknown };
    if (typeof data?.title !== 'string' || data.title === '') return null;
    return {
      videoId,
      title: data.title,
      channel: String(data.author_name ?? ''),
      thumbnailUrl: thumbnailFor(videoId),
    };
  } catch {
    return null;
  }
}
