import { Db, MongoClient } from 'mongodb';
import { setServers } from 'node:dns';

// Atlas SRV lookups use Node's DNS resolver. Allow an app-scoped resolver
// override for networks whose default resolver cannot resolve SRV records.
const dnsServers = (process.env.DNS_SERVERS || '').split(',').map((server) => server.trim()).filter(Boolean);
if (dnsServers.length) setServers(dnsServers);

let client: MongoClient | undefined;
let connection: Promise<MongoClient> | undefined;
let indexesReady = false;

function getClient() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required');
  client ??= new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  return client;
}

export function authDatabase(): Db {
  return getClient().db(process.env.MONGODB_DB || 'lifeline');
}

export async function database(): Promise<Db> {
  const mongo = getClient();
  connection ??= mongo.connect().catch((error) => {
    connection = undefined;
    throw error;
  });
  await connection;
  const db = mongo.db(process.env.MONGODB_DB || 'lifeline');
  if (!indexesReady) {
    await Promise.all([
      db.collection('donationRequests').createIndex({ status: 1, createdAt: -1 }),
      db.collection('donationRequests').createIndex({ requesterEmail: 1, createdAt: -1 }),
      db.collection('funds').createIndex({ createdAt: -1 }),
    ]);
    indexesReady = true;
  }
  return db;
}
