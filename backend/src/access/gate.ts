import express from 'express';
import { createRateLimiter } from './rateLimiter';
import {
  ACCESS_COOKIE_NAME,
  ACCESS_MAX_AGE_MS,
  codeMatches,
  readCookie,
  signToken,
  verifyToken,
} from './token';
import type { AccessConfig } from './types';

const DEFAULT_MAX_FAILURES = 5;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

/** Key the cookie is signed with. Includes the code, so changing ACCESS_CODE logs everyone out. */
export function signingKey(config: AccessConfig): string {
  return `${config.secret}\u0000${config.code}`;
}

/** Lets a request through only if it carries a valid access cookie. */
export function createGate(config: AccessConfig): express.RequestHandler {
  return (req, res, next) => {
    if (verifyToken(signingKey(config), readCookie(req.headers.cookie, ACCESS_COOKIE_NAME))) {
      next();
      return;
    }
    res.status(401).json({ error: 'Unauthorized' });
  };
}

/** Mounted at /api/auth. Only POST /login; stays open so people can sign in. */
export function createAuthRouter(config: AccessConfig): express.Router {
  const limiter = createRateLimiter({
    maxFailures: config.maxFailures ?? DEFAULT_MAX_FAILURES,
    windowMs: config.windowMs ?? DEFAULT_WINDOW_MS,
  });
  const router = express.Router();

  router.post('/login', express.json({ limit: '1kb' }), (req, res) => {
    const key = req.ip ?? 'unknown';
    if (limiter.isBlocked(key)) {
      res.status(429).json({ error: 'Too many attempts' });
      return;
    }
    const code = req.body?.code;
    if (typeof code !== 'string') {
      // Not a guess (wrong content type, missing or non-string code): must not count against the IP,
      // otherwise another site could make a visitor's browser lock their whole network out.
      res.status(400).json({ error: 'Bad request' });
      return;
    }
    if (!codeMatches(code, config.code)) {
      limiter.recordFailure(key);
      res.status(401).json({ error: 'Wrong code' });
      return;
    }
    limiter.reset(key);
    res.cookie(ACCESS_COOKIE_NAME, signToken(signingKey(config)), {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.secureCookie,
      maxAge: ACCESS_MAX_AGE_MS,
      path: '/',
    });
    res.json({ ok: true });
  });

  return router;
}
