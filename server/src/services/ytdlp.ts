import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { SearchResult } from '../../../shared/types';
import { thumbnailFor } from './youtube';

export class YtdlpUnavailableError extends Error {}
export class YtdlpError extends Error {}

export interface YtdlpRunner {
  isAvailable(): Promise<boolean>;
  search(query: string, limit?: number): Promise<SearchResult[]>;
}

export interface YtdlpOptions {
  bin?: string;
  execFileFn?: (file: string, args: string[], options: { timeout: number; maxBuffer: number }) => Promise<{ stdout: string }>;
}

const execFileAsync = promisify(execFile) as unknown as (
  file: string,
  args: string[],
  options: { timeout: number; maxBuffer: number; encoding: 'utf8' },
) => Promise<{ stdout: string; stderr: string }>;

async function defaultExecFile(
  file: string,
  args: string[],
  options: { timeout: number; maxBuffer: number },
): Promise<{ stdout: string }> {
  const { stdout } = await execFileAsync(file, args, { ...options, encoding: 'utf8' });
  return { stdout };
}

function isEnoent(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  return e?.code === 'ENOENT' || (typeof e?.message === 'string' && e.message.includes('ENOENT'));
}

export function parseYtdlpSearch(stdout: string): SearchResult[] {
  let data: unknown;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new YtdlpError('yt-dlp 출력을 해석할 수 없습니다');
  }
  const entries = (data as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries)) throw new YtdlpError('yt-dlp 검색 결과 형식이 올바르지 않습니다');

  const results: SearchResult[] = [];
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    if (typeof entry.id !== 'string' || entry.id === '') continue;
    results.push({
      videoId: entry.id,
      title: String(entry.title ?? ''),
      channel: String(entry.channel ?? entry.uploader ?? ''),
      durationSec:
        typeof entry.duration === 'number' && Number.isFinite(entry.duration) ? entry.duration : null,
      thumbnailUrl: thumbnailFor(entry.id),
    });
  }
  return results;
}

export function createYtdlpRunner(opts: YtdlpOptions = {}): YtdlpRunner {
  const bin = opts.bin || 'yt-dlp';
  const exec = opts.execFileFn ?? defaultExecFile;

  return {
    async isAvailable() {
      try {
        await exec(bin, ['--version'], { timeout: 5000, maxBuffer: 1024 * 1024 });
        return true;
      } catch {
        return false;
      }
    },

    async search(query, limit = 5) {
      const args = [
        `ytsearch${limit}:${query}`,
        '--flat-playlist',
        '--dump-single-json',
        '--no-warnings',
        '--skip-download',
      ];
      let stdout: string;
      try {
        ({ stdout } = await exec(bin, args, { timeout: 20_000, maxBuffer: 20 * 1024 * 1024 }));
      } catch (err) {
        if (isEnoent(err)) throw new YtdlpUnavailableError('yt-dlp를 찾을 수 없습니다');
        throw new YtdlpError(`yt-dlp 검색 실패: ${err instanceof Error ? err.message : String(err)}`);
      }
      return parseYtdlpSearch(stdout);
    },
  };
}
