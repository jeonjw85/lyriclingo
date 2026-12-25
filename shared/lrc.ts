import type { LyricLine } from './types';

const TAG_RE = /^\[([^\]]*)\]\s*/;
const TIMESTAMP_RE = /^(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?$/;
const OFFSET_RE = /^offset:\s*([+-]?\d+)$/i;
const WORD_TIMESTAMP_RE = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g;
// LRC 메타데이터로 인정하는 태그 키. [Chorus: ...] 같은 가사 속 대괄호 텍스트는 메타데이터가 아니다.
const METADATA_KEYS = new Set(['ar', 'ti', 'al', 'au', 'by', 're', 've', 'length', 'id', 'la', 'tool']);

function toMs(min: string, sec: string, frac: string | undefined): number {
  const fraction = frac ? Number(frac.padEnd(3, '0').slice(0, 3)) : 0;
  return Number(min) * 60_000 + Number(sec) * 1000 + fraction;
}

interface RawEntry {
  t: number;
  text: string;
}

export function parseLrc(raw: string): LyricLine[] {
  const entries: RawEntry[] = [];
  let offset = 0;

  for (const rawLine of raw.split(/\r?\n/)) {
    let rest = rawLine.trim();
    if (!rest) continue;

    const times: number[] = [];
    for (;;) {
      const m = TAG_RE.exec(rest);
      if (!m) break;
      const tag = m[1]!.trim();

      const offsetMatch = OFFSET_RE.exec(tag);
      if (offsetMatch) {
        offset = Number(offsetMatch[1]);
        rest = rest.slice(m[0].length);
        continue;
      }

      const ts = TIMESTAMP_RE.exec(tag);
      if (ts) {
        times.push(toMs(ts[1]!, ts[2]!, ts[3]));
        rest = rest.slice(m[0].length);
        continue;
      }

      const colon = tag.indexOf(':');
      if (times.length === 0 && colon > 0 && METADATA_KEYS.has(tag.slice(0, colon).trim().toLowerCase())) {
        rest = rest.slice(m[0].length);
        continue;
      }

      // Timestamp도 알려진 메타데이터도 아닌 대괄호 텍스트([Chorus], [Verse: 1] 등)는 가사 본문의 일부로 남긴다.
      break;
    }

    if (times.length === 0) continue;
    const text = rest.replace(WORD_TIMESTAMP_RE, '').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    for (const t of times) {
      entries.push({ t: Math.max(0, t + offset), text });
    }
  }

  entries.sort((a, b) => a.t - b.t);

  const seen = new Set<string>();
  const lines: LyricLine[] = [];
  for (const entry of entries) {
    const key = `${entry.t}\u0000${entry.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push({ t: entry.t, text: entry.text });
  }
  return lines;
}

export function parsePlain(raw: string): LyricLine[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((text) => ({ text }));
}

export function parseLyrics(raw: string): { synced: boolean; lines: LyricLine[] } {
  const lrc = parseLrc(raw);
  if (lrc.length > 0) return { synced: true, lines: lrc };
  return { synced: false, lines: parsePlain(raw) };
}
