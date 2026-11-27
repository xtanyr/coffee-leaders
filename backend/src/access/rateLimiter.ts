export interface RateLimiter {
  isBlocked(key: string): boolean;
  recordFailure(key: string): void;
  reset(key: string): void;
  /** Number of tracked keys (expired ones may linger until the next prune). */
  size(): number;
}

interface Options {
  maxFailures: number;
  windowMs: number;
  now?: () => number;
}

const PRUNE_ABOVE = 1000;

export function createRateLimiter({ maxFailures, windowMs, now = Date.now }: Options): RateLimiter {
  const entries = new Map<string, { count: number; firstAt: number }>();

  const live = (key: string) => {
    const entry = entries.get(key);
    if (entry && now() - entry.firstAt >= windowMs) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  };

  // Keys that are never seen again would otherwise stay in the map forever.
  const pruneExpired = () => {
    const t = now();
    for (const [key, entry] of entries) {
      if (t - entry.firstAt >= windowMs) entries.delete(key);
    }
  };

  return {
    isBlocked: (key) => (live(key)?.count ?? 0) >= maxFailures,
    recordFailure: (key) => {
      if (entries.size > PRUNE_ABOVE) pruneExpired();
      const entry = live(key);
      if (entry) entry.count += 1;
      else entries.set(key, { count: 1, firstAt: now() });
    },
    reset: (key) => {
      entries.delete(key);
    },
    size: () => entries.size,
  };
}
