import "../src/loadEnv.js";
import { MongoClient } from "mongodb";
import { type UserRecord } from "../src/config/types.js";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "health-app";

if (!uri) {
  throw new Error("MONGODB_URI is not set");
}

const client = new MongoClient(uri);

const run = async () => {
  await client.connect();
  const db = client.db(dbName);
  const users = db.collection<UserRecord>("users");
  const now = new Date();

  const result = await users.updateMany(
    {
      $or: [{ authProvider: { $exists: false } }, { authProvider: null }],
    },
    {
      $set: {
        authProvider: "legacy",
        updatedAt: now,
      },
    }
  );

  await client.close();
  console.log(
    `Auth provider backfill complete. Matched ${result.matchedCount}, modified ${result.modifiedCount}.`
  );
};

run().catch((error) => {
  console.error("Auth provider backfill failed.", error);
  process.exit(1);
});
