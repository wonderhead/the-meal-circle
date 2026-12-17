import "./loadEnv.js";
import { MongoClient } from "mongodb";

let client: MongoClient | null = null;
let clientPromise: Promise<MongoClient> | null = null;

export const connectToDatabase = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  if (!client) {
    client = new MongoClient(uri);
  }

  if (!clientPromise) {
    clientPromise = client.connect();
  }

  await clientPromise;

  const dbName = process.env.MONGODB_DB ?? "health-app";
  return client.db(dbName);
};

export const closeDatabaseConnection = async () => {
  if (!client) {
    return;
  }

  await client.close();
  client = null;
  clientPromise = null;
};
