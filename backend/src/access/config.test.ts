import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAccessConfig } from './config';

const base = { ACCESS_CODE: 'кофе', COOKIE_SECRET: 'test-secret-0123456789' };

test('loads code and secret from the environment', () => {
  assert.deepEqual(loadAccessConfig(base), {
    code: 'кофе',
    secret: 'test-secret-0123456789',
    secureCookie: false,
    trustProxy: false,
  });
});

test('throws when ACCESS_CODE is missing or blank', () => {
  assert.throws(() => loadAccessConfig({ COOKIE_SECRET: base.COOKIE_SECRET }), /ACCESS_CODE is required/);
  assert.throws(() => loadAccessConfig({ ...base, ACCESS_CODE: '   ' }), /ACCESS_CODE is required/);
});

test('throws when COOKIE_SECRET is missing or blank', () => {
  assert.throws(() => loadAccessConfig({ ACCESS_CODE: base.ACCESS_CODE }), /COOKIE_SECRET is required/);
  assert.throws(() => loadAccessConfig({ ...base, COOKIE_SECRET: '' }), /COOKIE_SECRET is required/);
});

test('COOKIE_SECURE=1 turns on secure cookies', () => {
  assert.equal(loadAccessConfig({ ...base, COOKIE_SECURE: '1' }).secureCookie, true);
});

test('NODE_ENV=production alone does not make the cookie Secure (would break plain HTTP logins)', () => {
  assert.equal(loadAccessConfig({ ...base, NODE_ENV: 'production' }).secureCookie, false);
});

test('TRUST_PROXY=1 turns on proxy trust', () => {
  assert.equal(loadAccessConfig({ ...base, TRUST_PROXY: '1' }).trustProxy, true);
});

test('the code is not trimmed', () => {
  assert.equal(loadAccessConfig({ ...base, ACCESS_CODE: ' кофе ' }).code, ' кофе ');
});
