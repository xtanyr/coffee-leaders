import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCESS_MAX_AGE_MS,
  codeMatches,
  readCookie,
  signToken,
  verifyToken,
} from './token';

const SECRET = 'test-secret-0123456789';
const NOW = 1_800_000_000_000;

test('verifyToken accepts a token signed with the same secret', () => {
  assert.equal(verifyToken(SECRET, signToken(SECRET, NOW), NOW), true);
});

test('verifyToken rejects a token signed with another secret', () => {
  assert.equal(verifyToken(SECRET, signToken('other-secret-0123456789', NOW), NOW), false);
});

test('verifyToken rejects a tampered signature', () => {
  const token = signToken(SECRET, NOW);
  const last = token.slice(-1) === '0' ? '1' : '0';
  assert.equal(verifyToken(SECRET, token.slice(0, -1) + last, NOW), false);
});

test('verifyToken rejects a tampered timestamp', () => {
  const [v, ts, sig] = signToken(SECRET, NOW).split('.');
  assert.equal(verifyToken(SECRET, `${v}.${Number(ts) + 1}.${sig}`, NOW), false);
});

test('verifyToken rejects malformed values', () => {
  for (const bad of [undefined, null, '', 'v1.abc', 'garbage', 123, {}, 'v1..', 'v1.1.2.3']) {
    assert.equal(verifyToken(SECRET, bad, NOW), false, String(bad));
  }
});

test('verifyToken expires tokens after one year, inclusive at the boundary', () => {
  const token = signToken(SECRET, NOW);
  assert.equal(verifyToken(SECRET, token, NOW + ACCESS_MAX_AGE_MS), true);
  assert.equal(verifyToken(SECRET, token, NOW + ACCESS_MAX_AGE_MS + 1), false);
});

test('verifyToken rejects tokens issued in the future beyond one minute', () => {
  const token = signToken(SECRET, NOW + 61_000);
  assert.equal(verifyToken(SECRET, token, NOW), false);
  assert.equal(verifyToken(SECRET, signToken(SECRET, NOW + 59_000), NOW), true);
});

test('codeMatches compares exactly, including Cyrillic', () => {
  assert.equal(codeMatches('кофе', 'кофе'), true);
  assert.equal(codeMatches('Кофе', 'кофе'), false);
});

test('codeMatches rejects wrong length and non-string input without throwing', () => {
  for (const bad of ['кофе!', 'коф', '', undefined, null, 123, {}, ['кофе']]) {
    assert.equal(codeMatches(bad, 'кофе'), false, String(bad));
  }
});

test('readCookie finds a named cookie', () => {
  assert.equal(readCookie('a=1; access=xyz; b=2', 'access'), 'xyz');
});

test('readCookie returns undefined for missing or garbage headers', () => {
  assert.equal(readCookie('a=1', 'access'), undefined);
  assert.equal(readCookie(undefined, 'access'), undefined);
  assert.equal(readCookie('access', 'access'), undefined);
  assert.equal(readCookie('=; ;;', 'access'), undefined);
});

test('readCookie takes the first value when the name repeats', () => {
  assert.equal(readCookie('access=one; access=two', 'access'), 'one');
});

test('readCookie does not throw on bad percent-encoding', () => {
  assert.equal(readCookie('access=%E0%A4%A', 'access'), '%E0%A4%A');
});
