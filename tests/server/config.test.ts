import { describe, expect, it } from 'vitest';
import { resolveServeOptions } from '../../server/src/config';

describe('resolveServeOptions', () => {
  it('binds to loopback only by default (personal local app, no auth)', () => {
    expect(resolveServeOptions({})).toEqual({ port: 8787, hostname: '127.0.0.1' });
  });
  it('respects PORT and falls back to 8787 on invalid values', () => {
    expect(resolveServeOptions({ PORT: '9000' })).toEqual({ port: 9000, hostname: '127.0.0.1' });
    expect(resolveServeOptions({ PORT: 'abc' }).port).toBe(8787);
  });
});
