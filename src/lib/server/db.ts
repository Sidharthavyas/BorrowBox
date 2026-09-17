import "server-only";
import { MongoClient, type Db } from "mongodb";
import { env } from "./env";

declare global {
  // eslint-disable-next-line no-var
  var __borrowBoxMongoClient: MongoClient | undefined;
}

function createClient() {
  return new MongoClient(env.mongoUri, {
    maxPoolSize: 20,
    minPoolSize: 0,
    maxIdleTimeMS: 30_000,
    serverSelectionTimeoutMS: 5_000,
    connectTimeoutMS: 10_000,
    retryReads: true,
    retryWrites: true,
  });
}

export const mongoClient = global.__borrowBoxMongoClient ?? createClient();
if (process.env.NODE_ENV !== "production") global.__borrowBoxMongoClient = mongoClient;

export const db: Db = mongoClient.db(env.mongoDbName);

export async function pingDatabase() {
  await db.command({ ping: 1, maxTimeMS: 3_000 });
}
