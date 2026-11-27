import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app';
import { startServer } from '../testServer';
import { signingKey } from './gate';
import { ACCESS_COOKIE_NAME, ACCESS_MAX_AGE_MS, signToken } from './token';
import type { AccessConfig } from './types';

const CODE = 'кофе';
const SECRET = 'test-secret-0123456789';

const baseConfig: AccessConfig = {
  code: CODE,
  secret: SECRET,
  secureCookie: false,
  trustProxy: false,
};

async function withServer(
  fn: (base: string) => Promise<void>,
  config: Partial<AccessConfig> = {},
) {
  const server = await startServer(createApp({ ...baseConfig, ...config }));
  try {
    await fn(server.baseUrl);
  } finally {
    await server.close();
  }
}

const login = (base: string, body: unknown, raw = false) =>
  fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: raw ? (body as string) : JSON.stringify(body),
  });

const cookieFrom = (res: Response) => (res.headers.getSetCookie()[0] ?? '').split(';')[0];
const flipLastChar = (s: string) => s.slice(0, -1) + (s.endsWith('0') ? '1' : '0');
const validCookie = () => `${ACCESS_COOKIE_NAME}=${signToken(signingKey(baseConfig))}`;

test('API without cookie is 401 JSON, in any letter case and method', () =>
  withServer(async (base) => {
    for (const [method, url] of [
      ['GET', '/api/leaders'],
      ['GET', '/API/leaders'],
      ['GET', '/api/analytics/attrition'],
      ['GET', '/api/auth/check'],
      ['POST', '/api/leaders'],
      ['PUT', '/api/leaders/1'],
      ['DELETE', '/api/leaders/1'],
    ]) {
      const res = await fetch(`${base}${url}`, { method });
      assert.equal(res.status, 401, `${method} ${url}`);
      assert.deepEqual(await res.json(), { error: 'Unauthorized' });
    }
  }));

test('malformed JSON to a protected API without cookie is still 401', () =>
  withServer(async (base) => {
    const res = await fetch(`${base}/api/leaders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{broken',
    });
    assert.equal(res.status, 401);
  }));

test('GET /api/health is open', () =>
  withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
  }));

test('correct code sets a one-year httpOnly cookie', () =>
  withServer(async (base) => {
    const res = await login(base, { code: CODE });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    const set = res.headers.getSetCookie()[0];
    assert.ok(set.startsWith(`${ACCESS_COOKIE_NAME}=`));
    assert.match(set, /HttpOnly/i);
    assert.match(set, /SameSite=Lax/i);
    assert.match(set, /Max-Age=31536000/);
    assert.doesNotMatch(set, /Secure/i);
  }));

test('cookie is Secure when secureCookie is on', () =>
  withServer(
    async (base) => {
      const res = await login(base, { code: CODE });
      assert.match(res.headers.getSetCookie()[0], /Secure/i);
    },
    { secureCookie: true },
  ));

test('with the cookie /api/auth/check passes the gate', () =>
  withServer(async (base) => {
    const cookie = cookieFrom(await login(base, { code: CODE }));
    const res = await fetch(`${base}/api/auth/check`, { headers: { cookie } });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  }));

test('wrong or empty string codes are 401', () =>
  withServer(
    async (base) => {
      for (const body of [{ code: 'кофе!' }, { code: '' }]) {
        const res = await login(base, body);
        assert.equal(res.status, 401, JSON.stringify(body));
        assert.deepEqual(await res.json(), { error: 'Wrong code' });
        assert.equal(res.headers.getSetCookie().length, 0);
      }
    },
    { maxFailures: 100 },
  ));

test('requests that are not a code guess are 400, not 500', () =>
  withServer(async (base) => {
    for (const body of [{}, { code: 123 }, { code: null }, { code: ['кофе'] }]) {
      const res = await login(base, body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.deepEqual(await res.json(), { error: 'Bad request' });
      assert.equal(res.headers.getSetCookie().length, 0);
    }
    const noBody = await fetch(`${base}/api/auth/login`, { method: 'POST' });
    assert.equal(noBody.status, 400);
  }));

test('requests that are not a code guess do not count toward the limit', () =>
  withServer(async (base) => {
    for (let i = 0; i < 10; i++) {
      // A cross-site page can make a visitor's browser send these (text/plain needs no CORS preflight).
      await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: '{"code":"нет"}',
      });
      await login(base, { code: 123 });
      await login(base, {});
    }
    assert.equal((await login(base, { code: CODE })).status, 200);
  }));

test('behind a local proxy each client IP from X-Forwarded-For has its own attempt counter', () =>
  withServer(async (base) => {
    const loginAs = (ip: string, code: string) =>
      fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
        body: JSON.stringify({ code }),
      });
    for (let i = 0; i < 5; i++) {
      assert.equal((await loginAs('203.0.113.1', 'нет')).status, 401);
    }
    assert.equal((await loginAs('203.0.113.1', CODE)).status, 429);
    assert.equal((await loginAs('203.0.113.2', CODE)).status, 200);
  }));

test('malformed JSON on login is 400 JSON', () =>
  withServer(async (base) => {
    const res = await login(base, '{broken', true);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'Bad request' });
  }));

test('oversized login body is rejected as JSON without leaking a stack trace', () =>
  withServer(async (base) => {
    const res = await login(base, { code: 'x'.repeat(5000) });
    assert.equal(res.status, 413);
    assert.match(res.headers.get('content-type') ?? '', /application\/json/);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { error: 'Bad request' });
    assert.ok(!text.includes('node_modules'));
  }));

test('forged, expired and wrong-secret cookies are treated as not logged in', () =>
  withServer(async (base) => {
    const forged = [
      `${ACCESS_COOKIE_NAME}=${signToken('other-secret-0123456789')}`,
      `${ACCESS_COOKIE_NAME}=${flipLastChar(signToken(signingKey(baseConfig)))}`,
      `${ACCESS_COOKIE_NAME}=garbage`,
      `${ACCESS_COOKIE_NAME}=%E0%A4%A; ${ACCESS_COOKIE_NAME}=x`,
      `${ACCESS_COOKIE_NAME}=${signToken(signingKey(baseConfig), Date.now() - ACCESS_MAX_AGE_MS - 1000)}`,
    ];
    for (const cookie of forged) {
      const res = await fetch(`${base}/api/auth/check`, { headers: { cookie } });
      assert.equal(res.status, 401, cookie);
    }
  }));

test('changing ACCESS_CODE invalidates cookies issued under the old code', async () => {
  let cookie = '';
  await withServer(async (base) => {
    cookie = cookieFrom(await login(base, { code: CODE }));
    assert.equal((await fetch(`${base}/api/auth/check`, { headers: { cookie } })).status, 200);
  });
  await withServer(
    async (base) => {
      assert.equal((await fetch(`${base}/api/auth/check`, { headers: { cookie } })).status, 401);
    },
    { code: 'другое слово' },
  );
});

test('a valid cookie is accepted', () =>
  withServer(async (base) => {
    const res = await fetch(`${base}/api/auth/check`, { headers: { cookie: validCookie() } });
    assert.equal(res.status, 200);
  }));

test('five wrong codes block the IP, even for the correct code', () =>
  withServer(async (base) => {
    for (let i = 0; i < 5; i++) {
      assert.equal((await login(base, { code: 'нет' })).status, 401);
    }
    const res = await login(base, { code: CODE });
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { error: 'Too many attempts' });
    assert.equal(res.headers.getSetCookie().length, 0);
  }));

test('successful login resets the failure counter', () =>
  withServer(
    async (base) => {
      assert.equal((await login(base, { code: 'нет' })).status, 401);
      assert.equal((await login(base, { code: CODE })).status, 200);
      assert.equal((await login(base, { code: 'нет' })).status, 401);
      assert.equal((await login(base, { code: CODE })).status, 200);
    },
    { maxFailures: 2 },
  ));
