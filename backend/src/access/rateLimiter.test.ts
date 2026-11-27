import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from './rateLimiter';

const WINDOW = 15 * 60 * 1000;

function setup(maxFailures = 5) {
  let t = 1_000_000;
  const limiter = createRateLimiter({ maxFailures, windowMs: WINDOW, now: () => t });
  return { limiter, advance: (ms: number) => (t += ms) };
}

test('blocks a key after maxFailures failures, not before', () => {
  const { limiter } = setup(3);
  limiter.recordFailure('a');
  limiter.recordFailure('a');
  assert.equal(limiter.isBlocked('a'), false);
  limiter.recordFailure('a');
  assert.equal(limiter.isBlocked('a'), true);
});

test('does not affect other keys', () => {
  const { limiter } = setup(1);
  limiter.recordFailure('a');
  assert.equal(limiter.isBlocked('b'), false);
});

test('unblocks once the window since the first failure has passed', () => {
  const { limiter, advance } = setup(2);
  limiter.recordFailure('a');
  advance(WINDOW - 1);
  limiter.recordFailure('a');
  assert.equal(limiter.isBlocked('a'), true);
  advance(1);
  assert.equal(limiter.isBlocked('a'), false);
});

test('starts a fresh series after the window expired', () => {
  const { limiter, advance } = setup(2);
  limiter.recordFailure('a');
  advance(WINDOW);
  limiter.recordFailure('a');
  assert.equal(limiter.isBlocked('a'), false);
});

test('expired entries of keys never seen again are dropped, so memory stays bounded', () => {
  const { limiter, advance } = setup(5);
  for (let i = 0; i < 1500; i++) limiter.recordFailure(`ip-${i}`);
  assert.ok(limiter.size() >= 1500);
  advance(WINDOW);
  limiter.recordFailure('fresh');
  assert.equal(limiter.size(), 1);
});

test('reset clears the counter for a key', () => {
  const { limiter } = setup(2);
  limiter.recordFailure('a');
  limiter.reset('a');
  limiter.recordFailure('a');
  assert.equal(limiter.isBlocked('a'), false);
});
