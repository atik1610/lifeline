const configuredOrigins = [
  process.env.CLIENT_ORIGIN,
  process.env.BETTER_AUTH_URL,
  process.env.CLIENT_APP_URL,
]
  .flatMap((value) => (value || '').split(','))
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

export const trustedClientOrigins = [...new Set([
  ...configuredOrigins,
  'http://localhost:3000',
  'http://127.0.0.1:3000',
])];

export const appUrl = (process.env.CLIENT_APP_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000').replace(/\/$/, '');
