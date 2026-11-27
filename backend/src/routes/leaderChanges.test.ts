import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// SAFETY: point Prisma at a throw-away SQLite file BEFORE anything creates the client,
// and verify it, so these tests can never touch a real database.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'leader-changes-'));
const dbFile = path.join(tmpDir, 'test.db');
process.env.DATABASE_URL = `file:${dbFile.replace(/\\/g, '/')}`;
assert.ok(
  process.env.DATABASE_URL.includes('leader-changes-') && process.env.DATABASE_URL.endsWith('/test.db'),
  'DATABASE_URL must point to the temp test database',
);

const CODE = 'test-code';
const access = { code: CODE, secret: 'test-secret-0123456789', secureCookie: false, trustProxy: false };

let base = '';
let cookie = '';
let close: () => Promise<void> = async () => {};
let prismaClient: { $disconnect(): Promise<void> } | undefined;

before(async () => {
  assert.ok(process.env.DATABASE_URL!.includes('leader-changes-'));
  execFileSync(
    process.execPath,
    [path.join('node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'],
    { cwd: path.resolve(__dirname, '..', '..'), env: process.env, stdio: 'pipe' },
  );
  const { createApp } = await import('../app');
  const { startServer } = await import('../testServer');
  const { signingKey } = await import('../access/gate');
  const { ACCESS_COOKIE_NAME, signToken } = await import('../access/token');
  prismaClient = (await import('../prisma')).default;
  const server = await startServer(createApp(access));
  base = server.baseUrl;
  close = server.close;
  cookie = `${ACCESS_COOKIE_NAME}=${signToken(signingKey(access))}`;
});

after(async () => {
  await close();
  await prismaClient?.$disconnect();
  rmSync(tmpDir, { recursive: true, force: true });
});

const api = (method: string, url: string, body?: unknown, withCookie = true) =>
  fetch(`${base}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(withCookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const leaderBody = (over: Record<string, unknown> = {}) => ({
  name: 'Иван',
  startDate: '2025-01-01',
  birthDate: '1990-01-01',
  city: 'Омск',
  coffeeShop: 'Центр',
  ...over,
});

const changes = async (city: string) => {
  const res = await api('GET', `/api/leader-changes?city=${encodeURIComponent(city)}`);
  assert.equal(res.status, 200);
  return (await res.json()) as { id: number; city: string; createdAt: string }[];
};

test('creating a leader without tracked fields writes no entry', async () => {
  const res = await api('POST', '/api/leaders', leaderBody({ city: 'Город-А' }));
  assert.equal(res.status, 201);
  assert.deepEqual(await changes('Город-А'), []);
});

test('creating a leader with a manual attrition risk writes one entry in his city', async () => {
  const res = await api('POST', '/api/leaders', leaderBody({ city: 'Город-Б', manualAttritionRisk: 0.4 }));
  assert.equal(res.status, 201);
  const list = await changes('Город-Б');
  assert.equal(list.length, 1);
  assert.equal(list[0].city, 'Город-Б');
  assert.ok(!Number.isNaN(Date.parse(list[0].createdAt)));
});

test('update: only tracked-field edits are recorded; delete is not', async () => {
  const city = 'Город-В';
  const created = await (await api('POST', '/api/leaders', leaderBody({ city }))).json();
  const put = (over: Record<string, unknown>) =>
    api('PUT', `/api/leaders/${created.id}`, leaderBody({ city, ...over }));

  assert.equal((await put({ name: 'Другое имя' })).status, 200);
  assert.equal((await changes(city)).length, 0);

  assert.equal((await put({ manualAttritionRisk: 0.5 })).status, 200);
  assert.equal((await changes(city)).length, 1);

  assert.equal((await put({ manualAttritionRisk: 0.5, name: 'Ещё' })).status, 200);
  assert.equal((await changes(city)).length, 1, 'same value again is not a change');

  assert.equal((await put({ manualAttritionRisk: 0.5, pipName: 'PIP', pipSuccessChance: 50 })).status, 200);
  assert.equal((await changes(city)).length, 2, 'PIP fields count');

  assert.equal((await api('DELETE', `/api/leaders/${created.id}`)).status, 204);
  assert.equal((await changes(city)).length, 2, 'delete is not recorded');
});

test('moving a leader with a tracked change records the new city', async () => {
  const created = await (await api('POST', '/api/leaders', leaderBody({ city: 'Старый' }))).json();
  const res = await api('PUT', `/api/leaders/${created.id}`, leaderBody({ city: 'Новый', manualAttritionRisk12: 0.2 }));
  assert.equal(res.status, 200);
  assert.equal((await changes('Новый')).length, 1);
  assert.equal((await changes('Старый')).length, 0);
});

test('returns at most 5 entries, newest first', async () => {
  const city = 'Город-Д';
  const created = await (await api('POST', '/api/leaders', leaderBody({ city }))).json();
  for (let i = 1; i <= 7; i++) {
    const res = await api('PUT', `/api/leaders/${created.id}`, leaderBody({ city, manualAttritionRisk: i / 10 }));
    assert.equal(res.status, 200);
  }
  const list = await changes(city);
  assert.equal(list.length, 5);
  const ids = list.map((e) => e.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => b - a));
});

test('a rejected save writes no entry', async () => {
  const city = 'Город-Е';
  const res = await api('POST', '/api/leaders', leaderBody({ city, pipName: 'PIP', pipSuccessChance: 42, manualAttritionRisk: 0.3 }));
  assert.equal(res.status, 400);
  assert.deepEqual(await changes(city), []);
});

test('missing or empty city is 400, no cookie is 401', async () => {
  assert.equal((await api('GET', '/api/leader-changes')).status, 400);
  assert.equal((await api('GET', '/api/leader-changes?city=')).status, 400);
  assert.equal((await api('GET', '/api/leader-changes?city=x', undefined, false)).status, 401);
});

test('a city move without a tracked change writes no entry; omitted tracked fields keep their value', async () => {
  const created = await (await api('POST', '/api/leaders', leaderBody({ city: 'Из', manualAttritionRisk: 0.6 }))).json();
  assert.equal((await changes('Из')).length, 1);
  const res = await api('PUT', `/api/leaders/${created.id}`, leaderBody({ city: 'В' }));
  assert.equal(res.status, 200);
  assert.equal((await changes('В')).length, 0);
  assert.equal((await changes('Из')).length, 1);
  assert.equal((await res.json()).manualAttritionRisk, 0.6);
});

test('same pipEndDate in another format is not a change; clearing pipName is', async () => {
  const city = 'Город-Ж';
  const created = await (await api('POST', '/api/leaders', leaderBody({ city, pipName: 'PIP', pipSuccessChance: 50, pipEndDate: '2026-03-01' }))).json();
  const before = (await changes(city)).length;
  const put = (over: Record<string, unknown>) => api('PUT', `/api/leaders/${created.id}`, leaderBody({ city, pipName: 'PIP', pipSuccessChance: 50, ...over }));
  assert.equal((await put({ pipEndDate: '2026-03-01T00:00:00.000Z' })).status, 200);
  assert.equal((await changes(city)).length, before);
  assert.equal((await api('PUT', `/api/leaders/${created.id}`, leaderBody({ city, pipName: '', pipSuccessChance: null }))).status, 200);
  assert.equal((await changes(city)).length, before + 1);
});

test('the 5 returned entries are exactly the 5 newest', async () => {
  const city = 'Город-З';
  const created = await (await api('POST', '/api/leaders', leaderBody({ city }))).json();
  for (let i = 1; i <= 7; i++) {
    await api('PUT', `/api/leaders/${created.id}`, leaderBody({ city, manualAttritionRisk: i / 10 }));
  }
  const ids = (await changes(city)).map((e) => e.id);
  assert.equal(ids[0] - ids[4], 4);
  assert.ok(ids.every((id, i) => i === 0 || id === ids[i - 1] - 1));
});