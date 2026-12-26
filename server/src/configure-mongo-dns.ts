import { setServers } from 'node:dns';

/**
 * Optional workaround for environments where Node's default DNS resolver
 * cannot resolve MongoDB Atlas SRV records. Set MONGODB_DNS_SERVERS to a
 * comma-separated list such as "8.8.8.8,8.8.4.4".
 *
 * Call this before importing modules that initialize Better Auth or before
 * creating/connecting a MongoClient.
 */
export function configureMongoDns(): void {
  const configured = process.env.MONGODB_DNS_SERVERS?.trim();
  if (!configured) return;

  const servers = configured
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);

  if (servers.length === 0) {
    throw new Error('MONGODB_DNS_SERVERS is set but contains no valid DNS servers.');
  }

  setServers(servers);
  console.info(`MongoDB SRV DNS resolver override enabled: ${servers.join(', ')}`);
}
