import { Db, MongoClient } from 'mongodb';

let client: MongoClient | undefined;
let connectPromise: Promise<MongoClient> | undefined;
let indexesPromise: Promise<void> | undefined;

function mongoClient(): MongoClient {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not configured.');
  client ??= new MongoClient(uri, {
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: 10,
    minPoolSize: 0,
  });
  return client;
}

export function authDatabase(): Db {
  return mongoClient().db(process.env.MONGODB_DB || 'lifeline');
}

export async function database(): Promise<Db> {
  const connection = mongoClient();
  connectPromise ??= connection.connect().catch((error: unknown) => {
    connectPromise = undefined;
    throw error;
  });
  await connectPromise;

  const db = connection.db(process.env.MONGODB_DB || 'lifeline');
  indexesPromise ??= createIndexes(db).catch((error: unknown) => {
    indexesPromise = undefined;
    throw error;
  });
  await indexesPromise;
  return db;
}

async function createIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('donationRequests').createIndex({ status: 1, neededAt: 1, createdAt: -1 }),
    db.collection('donationRequests').createIndex({ requesterEmail: 1, createdAt: -1 }),
    db.collection('donationRequests').createIndex({ donorEmail: 1, createdAt: -1 }),
    db.collection('user').createIndex({ role: 1, status: 1, bloodGroup: 1, district: 1, upazila: 1 }),
    db.collection('user').createIndex({ createdAt: -1 }),
    db.collection('funds').createIndex({ stripeSessionId: 1 }, { unique: true, sparse: true }),
    db.collection('funds').createIndex({ createdAt: -1 }),
  ]);
}
