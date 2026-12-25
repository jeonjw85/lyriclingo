import type { Context } from 'hono';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '';
}

export async function readJson(c: Context): Promise<Record<string, unknown>> {
  const text = await c.req.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', '요청 본문이 올바른 JSON이 아닙니다');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'VALIDATION_ERROR', '요청 본문은 JSON 객체여야 합니다');
  }
  return parsed as Record<string, unknown>;
}

export async function readOptionalJson(c: Context): Promise<Record<string, unknown>> {
  const text = await c.req.text();
  if (!text.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', '요청 본문이 올바른 JSON이 아닙니다');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'VALIDATION_ERROR', '요청 본문은 JSON 객체여야 합니다');
  }
  return parsed as Record<string, unknown>;
}

export function parseIdParam(c: Context, param = 'id'): number | null {
  const raw = c.req.param(param);
  if (!raw || !/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
