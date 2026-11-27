import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const ACCESS_COOKIE_NAME = 'access';
export const ACCESS_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

const FUTURE_SKEW_MS = 60_000;

function sign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function signToken(secret: string, now: number = Date.now()): string {
  const payload = `v1.${now}`;
  return `${payload}.${sign(secret, payload)}`;
}

export function verifyToken(secret: string, token: unknown, now: number = Date.now()): boolean {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [version, issuedAt, signature] = parts;
  if (version !== 'v1' || !/^\d+$/.test(issuedAt)) return false;

  const expected = Buffer.from(sign(secret, `${version}.${issuedAt}`));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return false;

  const age = now - Number(issuedAt);
  return age <= ACCESS_MAX_AGE_MS && age >= -FUTURE_SKEW_MS;
}

const sha256 = (value: string): Buffer => createHash('sha256').update(value, 'utf8').digest();

export function codeMatches(input: unknown, expected: string): boolean {
  if (typeof input !== 'string') return false;
  return timingSafeEqual(sha256(input), sha256(expected));
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}
