const configuredOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const trustedClientOrigins = [...new Set([
  ...configuredOrigins,
  ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3001', 'http://127.0.0.1:3001']),
])];

export const clientAppUrl = process.env.CLIENT_APP_URL || configuredOrigins[0] || 'http://localhost:3000';
