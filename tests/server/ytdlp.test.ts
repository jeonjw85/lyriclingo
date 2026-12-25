import { describe, expect, it } from 'vitest';
import { YtdlpError, YtdlpUnavailableError, createYtdlpRunner, parseYtdlpSearch } from '../../server/src/services/ytdlp';

const sample = JSON.stringify({
  entries: [
    { id: 'dQw4w9WgXcQ', title: 'Song', duration: 212, channel: 'Artist' },
    { id: 'aaaaaaaaaaa', title: 'No duration', uploader: 'Uploader' },
    { title: 'no id' },
  ],
});

describe('parseYtdlpSearch', () => {
  it('maps flat playlist entries and skips entries without id', () => {
    expect(parseYtdlpSearch(sample)).toEqual([
      {
        videoId: 'dQw4w9WgXcQ', title: 'Song', channel: 'Artist', durationSec: 212,
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
      },
      {
        videoId: 'aaaaaaaaaaa', title: 'No duration', channel: 'Uploader', durationSec: null,
        thumbnailUrl: 'https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg',
      },
    ]);
    expect(() => parseYtdlpSearch('not json')).toThrow(YtdlpError);
    expect(() => parseYtdlpSearch('{}')).toThrow(YtdlpError);
  });
});

describe('createYtdlpRunner', () => {
  it('builds the ytsearch args and returns parsed results', async () => {
    const calls: Array<{ file: string; args: string[] }> = [];
    const runner = createYtdlpRunner({
      execFileFn: async (file, args) => { calls.push({ file, args }); return { stdout: sample }; },
    });
    const res = await runner.search('despacito', 3);
    expect(calls[0]!.file).toBe('yt-dlp');
    expect(calls[0]!.args.slice(0, 2)).toEqual(['ytsearch3:despacito', '--flat-playlist']);
    expect(calls[0]!.args).toContain('--dump-single-json');
    expect(res).toHaveLength(2);
  });
  it('distinguishes missing binary from other failures', async () => {
    const enoent = Object.assign(new Error('spawn yt-dlp ENOENT'), { code: 'ENOENT' });
    const missing = createYtdlpRunner({ execFileFn: async () => { throw enoent; } });
    await expect(missing.search('x')).rejects.toBeInstanceOf(YtdlpUnavailableError);
    await expect(missing.isAvailable()).resolves.toBe(false);
    const broken = createYtdlpRunner({ execFileFn: async () => { throw new Error('boom'); } });
    await expect(broken.search('x')).rejects.toBeInstanceOf(YtdlpError);
    const ok = createYtdlpRunner({ execFileFn: async () => ({ stdout: '2026.01.01' }) });
    await expect(ok.isAvailable()).resolves.toBe(true);
  });
});
