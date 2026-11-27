import dotenv from 'dotenv';
import { createApp, resolveAllowedOrigins } from './app';
import { loadAccessConfig } from './access/config';
import prisma from './prisma';

dotenv.config();

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3011;
const HOST = process.env.HOST || '127.0.0.1';

if (process.env.NODE_ENV !== 'development' && resolveAllowedOrigins().length === 0) {
  console.warn(
    'CORS_ORIGIN is not set — cross-origin browser requests will be blocked. Set CORS_ORIGIN to your frontend URL(s), comma-separated.'
  );
}

// Fails fast if ACCESS_CODE or COOKIE_SECRET is missing.
const app = createApp(loadAccessConfig(process.env));

// Start server
app.listen(PORT, HOST, () => {
  console.log(`Server running on ${HOST}:${PORT}`);
});

export { prisma };
