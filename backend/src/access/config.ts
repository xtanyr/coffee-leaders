import type { AccessConfig } from './types';

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(`${name} is required`);
  }
  return value;
}

export function loadAccessConfig(env: NodeJS.ProcessEnv): AccessConfig {
  return {
    code: required(env, 'ACCESS_CODE'),
    secret: required(env, 'COOKIE_SECRET'),
    secureCookie: env.COOKIE_SECURE === '1',
    trustProxy: env.TRUST_PROXY === '1',
  };
}
