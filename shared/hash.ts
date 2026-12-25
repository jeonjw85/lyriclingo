import type { Language, TargetLanguage } from './types';

export function normalizeLine(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function sha1Bytes(bytes: Uint8Array): string {
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 8) >> 6) + 1) << 6;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(80);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!;
      w[i] = ((x << 1) | (x >>> 31)) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = ((((a << 5) | (a >>> 27)) >>> 0) + f + e + k + w[i]!) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  return [h0, h1, h2, h3, h4].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

/** UTF-8 기준 SHA-1(hex). 브라우저와 Node에서 동일하게 동작하는 순수 구현이다. */
export function sha1Hex(input: string): string {
  return sha1Bytes(new TextEncoder().encode(input));
}

export function lineKey(text: string): string {
  return sha1Hex(normalizeLine(text));
}

/** 번역 캐시 키. 기존 한국어 캐시와 호환되도록 ko는 접두사 없는 lineKey를 그대로 쓴다. */
export function translationCacheKey(targetLanguage: TargetLanguage, lineText: string): string {
  const key = lineKey(lineText);
  return targetLanguage === 'ko' ? key : `${targetLanguage}:${key}`;
}

/** 단어 캐시 키. 대상 언어별로 캐시를 분리한다(ko는 기존 키 형식 유지). */
export function wordCacheKey(
  language: Language,
  word: string,
  lineText: string,
  targetLanguage: TargetLanguage = 'ko',
): string {
  const base = `${language}:${sha1Hex(word.trim().toLowerCase())}:${lineKey(lineText)}`;
  return targetLanguage === 'ko' ? base : `${targetLanguage}:${base}`;
}
