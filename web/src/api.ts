import type {
  HealthInfo,
  Language,
  LyricsSet,
  NewSongInput,
  SearchResult,
  Song,
  SongView,
  TargetLanguage,
  VocabItem,
  WordLookup,
} from '../../shared/types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

export interface SaveVocabInput extends WordLookup {
  language: Language;
  songId?: number | null;
  lineText?: string;
}

interface ApiErrorBodyShape {
  error?: { code?: unknown; message?: unknown };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (init.body !== undefined) headers['content-type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError('서버에 연결할 수 없습니다', 0, 'NETWORK_ERROR');
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const error = (body as ApiErrorBodyShape | null)?.error;
    const message = typeof error?.message === 'string' ? error.message : `요청 실패 (${res.status})`;
    const code = typeof error?.code === 'string' ? error.code : 'HTTP_ERROR';
    throw new ApiError(message, res.status, code);
  }

  return body as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

export const api = {
  health: () => request<HealthInfo>('/api/health'),

  search: (q: string) => request<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(q)}`),

  createSong: (input: NewSongInput) => request<SongView>('/api/songs', jsonInit('POST', input)),

  listSongs: () => request<{ songs: Song[] }>('/api/songs'),

  getSong: (id: number) => request<SongView>(`/api/songs/${id}`),

  putLyrics: (id: number, body: { raw: string } | { lrclibId: number }) =>
    request<{ lyrics: LyricsSet }>(`/api/songs/${id}/lyrics`, jsonInit('PUT', body)),

  translate: (id: number, force = false, targetLanguage: TargetLanguage = 'ko') =>
    request<{ translations: Record<string, string>; errors: number }>(
      `/api/songs/${id}/translations`,
      jsonInit('POST', { force, targetLanguage }),
    ),

  lookupWord: (input: { language: Language; word: string; lineText: string; targetLanguage?: TargetLanguage }) =>
    request<WordLookup>('/api/word', jsonInit('POST', input)),

  listVocab: (language?: Language) =>
    request<{ items: VocabItem[]; dueCount: number }>(language ? `/api/vocab?language=${language}` : '/api/vocab'),

  saveVocab: (input: SaveVocabInput) =>
    request<{ item: VocabItem; duplicate: boolean }>('/api/vocab', jsonInit('POST', input)),

  deleteVocab: (id: number) => request<{ ok: true }>(`/api/vocab/${id}`, { method: 'DELETE' }),

  reviewVocab: (id: number, known: boolean) =>
    request<{ item: VocabItem }>(`/api/vocab/${id}/review`, jsonInit('POST', { known })),
};
