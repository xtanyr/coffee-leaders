import express from 'express';
import cors from 'cors';
import leadersRouter from './routes/leaders';
import coffeeShopsRouter from './routes/coffeeShops';
import auditRouter from './routes/audit';
import analyticsRouter from './routes/analytics';
import leaderChangesRouter from './routes/leaderChanges';
import { createAuthRouter, createGate } from './access/gate';
import type { AccessConfig } from './access/types';

const parseOrigins = (value?: string): string[] =>
  value
    ?.split(',')
    .map(origin => origin.trim())
    .filter(Boolean) ?? [];

const localDevOrigins = [
  'http://localhost:3100',
  'http://127.0.0.1:3100',
  'http://localhost:6001',
  'http://127.0.0.1:6001',
];

export const resolveAllowedOrigins = (env: NodeJS.ProcessEnv = process.env): string[] => {
  const configuredOrigins = parseOrigins(env.CORS_ORIGIN);
  return env.NODE_ENV === 'development'
    ? [...new Set([...configuredOrigins, ...localDevOrigins])]
    : configuredOrigins;
};

export function createApp(access: AccessConfig): express.Express {
  const app = express();

  // The API listens on loopback behind nginx, so by default trust X-Forwarded-For only from a proxy on this
  // machine ('loopback'); otherwise every visitor shares 127.0.0.1 and one person can lock everyone out.
  // TRUST_PROXY=1 is for a proxy on another machine (one hop).
  app.set('trust proxy', access.trustProxy ? 1 : 'loopback');

  const allowedOrigins = resolveAllowedOrigins();
  const corsOptions = {
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
  };
  app.use(cors(corsOptions));

  // Open without the access cookie: health check and sign-in.
  app.get('/api/health', (req: any, res: any) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
  });
  app.use('/api/auth', createAuthRouter(access));

  // Everything else under /api requires the cookie.
  app.use('/api', createGate(access));
  app.use(express.json());

  // The frontend asks this to decide whether to show the code screen.
  app.get('/api/auth/check', (_req, res) => {
    res.json({ ok: true });
  });

  // Routes
  app.use('/api/leaders', leadersRouter);
  app.use('/api/coffee-shops', coffeeShopsRouter);
  app.use('/api/audit', auditRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/leader-changes', leaderChangesRouter);

  // Error handling middleware
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    // Body-parser errors (bad JSON, body too large): a plain 4xx, no stack trace.
    if (err && err.type) {
      res.status(err.status ?? 400).json({ error: 'Bad request' });
      return;
    }
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
  });

  return app;
}
