import { describe, expect, it } from 'vitest';
import { parseLrc, parseLyrics, parsePlain } from '../../shared/lrc';

describe('parseLrc', () => {
  it('parses timestamps with 0-3 fractional digits', () => {
    const lines = parseLrc('[00:12.34]Hola\n[01:02.5]Mundo\n[0:03]Ya');
    expect(lines).toEqual([
      { t: 3000, text: 'Ya' },
      { t: 12340, text: 'Hola' },
      { t: 62500, text: 'Mundo' },
    ]);
  });

  it('expands multiple timestamps on one line', () => {
    expect(parseLrc('[00:10.00][00:40.00]Coro')).toEqual([
      { t: 10000, text: 'Coro' },
      { t: 40000, text: 'Coro' },
    ]);
  });

  it('applies offset tags (positive delays, negative clamps to 0)', () => {
    expect(parseLrc('[offset:+500]\n[00:01.00]A')).toEqual([{ t: 1500, text: 'A' }]);
    expect(parseLrc('[offset:-500]\n[00:00.30]A')).toEqual([{ t: 0, text: 'A' }]);
  });

  it('ignores metadata tags, strips enhanced word timestamps, drops empty lines', () => {
    const raw = '[ar:Artist]\n[ti:Title]\n[00:01.00]\n[00:02.00]<00:02.00>Hola <00:02.50>mundo';
    expect(parseLrc(raw)).toEqual([{ t: 2000, text: 'Hola mundo' }]);
  });

  it('keeps bracket text inside lyrics untouched', () => {
    // Review Focus #1
    expect(parseLrc('[00:10.00][Chorus] La la la')).toEqual([{ t: 10000, text: '[Chorus] La la la' }]);
  });

  it('keeps colon bracket text after a timestamp as lyrics, while ignoring known metadata tags', () => {
    expect(parseLrc('[00:10.00][Chorus: La la] La la')).toEqual([{ t: 10000, text: '[Chorus: La la] La la' }]);
    expect(parseLrc('[00:10.00][Verse: 1] Line')).toEqual([{ t: 10000, text: '[Verse: 1] Line' }]);
    expect(parseLrc('[ar:Artist]\n[by:Someone]\n[ti:Title]\n[00:10.00]Hola')).toEqual([{ t: 10000, text: 'Hola' }]);
  });

  it('sorts, dedupes identical entries, keeps different text at the same timestamp', () => {
    const raw = '[00:20.00]B\n[00:10.00]A\n[00:10.00]A\n[00:10.00]A2';
    expect(parseLrc(raw)).toEqual([
      { t: 10000, text: 'A' },
      { t: 10000, text: 'A2' },
      { t: 20000, text: 'B' },
    ]);
  });

  it('returns empty array when there are no timestamps', () => {
    expect(parseLrc('just\nplain text')).toEqual([]);
  });
});

describe('parsePlain / parseLyrics', () => {
  it('drops blank lines and trims', () => {
    expect(parsePlain('  one \n\n two\n')).toEqual([{ text: 'one' }, { text: 'two' }]);
  });
  it('prefers LRC when any timestamp exists, otherwise plain', () => {
    expect(parseLyrics('[00:01.00]Hola')).toEqual({ synced: true, lines: [{ t: 1000, text: 'Hola' }] });
    expect(parseLyrics('line one\n\nline two')).toEqual({
      synced: false,
      lines: [{ text: 'line one' }, { text: 'line two' }],
    });
  });
});
