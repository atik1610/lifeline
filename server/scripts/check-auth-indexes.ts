import 'dotenv/config';
import { MongoClient, MongoServerError } from 'mongodb';
import { configureMongoDns } from '../src/configure-mongo-dns.js';

configureMongoDns();

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'lifeline';

if (!uri) {
  console.error('MONGODB_URI is missing. Put it in server/.env and run this from the server workspace.');
  process.exit(1);
}

const definitions = [
  { collection: 'user', field: 'email', name: 'user_email_uidx', unique: true },
  { collection: 'session', field: 'token', name: 'session_token_uidx', unique: true },
  { collection: 'session', field: 'userId', name: 'session_userId_idx', unique: false },
  { collection: 'account', field: 'userId', name: 'account_userId_idx', unique: false },
  { collection: 'verification', field: 'identifier', name: 'verification_identifier_idx', unique: false },
] as const;

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });

function describeError(error: unknown): string {
  if (error instanceof MongoServerError) {
    return `${error.name}: ${error.message} (code=${error.code}, codeName=${error.codeName || 'unknown'})`;
  }
  if (error instanceof Error) {
    const details = error as Error & { code?: unknown; codeName?: unknown; cause?: unknown };
    const cause = details.cause instanceof Error ? `; cause=${details.cause.name}: ${details.cause.message}` : '';
    return `${error.name}: ${error.message}${details.code ? ` (code=${String(details.code)})` : ''}${cause}`;
  }
  return String(error);
}

try {
  await client.connect();
  const db = client.db(dbName);
  await db.command({ ping: 1 });
  console.log(`MongoDB connection OK. Database: ${dbName}`);
  console.log('This check only creates missing Better Auth indexes; it does not delete or modify documents.');

  let failed = 0;
  for (const definition of definitions) {
    const collection = db.collection(definition.collection);
    const label = `${definition.name} on ${definition.collection}.${definition.field}`;
    try {
      const existing = await collection.listIndexes().toArray().catch((error: unknown) => {
        const maybe = error as { code?: number };
        if (maybe?.code === 26 || maybe?.codeName === 'NamespaceNotFound') return [];
        throw error;
      });
      const sameKey = existing.filter((index) => {
        const entries = Object.entries(index.key || {});
        return entries.length === 1 && entries[0]?.[0] === definition.field && entries[0]?.[1] === 1;
      });
      const equivalent = sameKey.find((index) => Boolean(index.unique) === definition.unique);
      if (equivalent) {
        console.log(`OK   ${label} — equivalent index already exists (${equivalent.name}).`);
        continue;
      }
      if (sameKey.length) {
        console.error(`FAIL ${label} — a conflicting index already exists: ${sameKey.map((index) => `${index.name} (unique=${Boolean(index.unique)})`).join(', ')}`);
        failed++;
        continue;
      }
      await collection.createIndex(
        { [definition.field]: 1 },
        { name: definition.name, ...(definition.unique ? { unique: true } : {}) },
      );
      console.log(`OK   ${label} — created.`);
    } catch (error) {
      console.error(`FAIL ${label} — ${describeError(error)}`);
      failed++;
    }
  }

  if (failed) {
    console.error(`\n${failed} index check(s) failed. Use the exact error above to fix Atlas permissions, duplicates, or conflicting indexes.`);
    process.exitCode = 1;
  } else {
    console.log('\nAll Better Auth indexes are ready. Restart the Lifeline API.');
  }
} catch (error) {
  console.error('MongoDB connection/check failed:', describeError(error));
  process.exitCode = 1;
} finally {
  await client.close().catch(() => undefined);
}
