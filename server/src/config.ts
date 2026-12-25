export interface ServeOptions {
  port: number;
  hostname: string;
}

/**
 * 인증이 없는 개인용 로컬 앱이므로 기본적으로 루프백(127.0.0.1)에만 바인딩한다.
 */
export function resolveServeOptions(env: Record<string, string | undefined>): ServeOptions {
  const raw = Number(env.PORT ?? 8787);
  const port = Number.isInteger(raw) && raw > 0 && raw < 65536 ? raw : 8787;
  return { port, hostname: '127.0.0.1' };
}
