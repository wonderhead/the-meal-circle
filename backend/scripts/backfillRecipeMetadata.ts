import "../src/loadEnv.js";
import { randomUUID } from "node:crypto";
import { MongoClient, ObjectId, type Document } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "health-app";

if (!uri) {
  throw new Error("MONGODB_URI is not set");
}

const client = new MongoClient(uri);

const toSeedDate = (documentId: unknown) => {
  if (documentId instanceof ObjectId) {
    return documentId.getTimestamp();
  }

  return new Date();
};

const run = async () => {
  await client.connect();
  const db = client.db(dbName);
  const recipes = db.collection<Document>("recipes");

  await recipes.createIndex({ id: 1 }, { unique: true, sparse: true });

  const cursor = recipes.find({});
  const operations: Array<{
    updateOne: {
      filter: { _id: unknown };
      update: { $set: Record<string, unknown> };
    };
  }> = [];

  let seen = 0;
  while (await cursor.hasNext()) {
    const recipe = await cursor.next();
    if (!recipe) {
      continue;
    }

    seen += 1;
    const updates: Record<string, unknown> = {};

    if (typeof recipe.id !== "string" || !recipe.id.trim()) {
      updates.id = randomUUID();
    }

    if (!(recipe.createdAt instanceof Date) && typeof recipe.createdAt !== "string") {
      updates.createdAt = toSeedDate(recipe._id);
    }

    if (!(recipe.updatedAt instanceof Date) && typeof recipe.updatedAt !== "string") {
      updates.updatedAt =
        updates.createdAt instanceof Date ? updates.createdAt : toSeedDate(recipe._id);
    }

    if (
      !("authorUserId" in recipe) ||
      (recipe.authorUserId !== null && typeof recipe.authorUserId !== "string")
    ) {
      updates.authorUserId = null;
    }

    if (Object.keys(updates).length === 0) {
      continue;
    }

    operations.push({
      updateOne: {
        filter: { _id: recipe._id },
        update: { $set: updates },
      },
    });

    if (operations.length >= 500) {
      await recipes.bulkWrite(operations);
      operations.length = 0;
    }
  }

  if (operations.length) {
    await recipes.bulkWrite(operations);
  }

  await client.close();
  console.log(`Recipe metadata backfill complete. Scanned ${seen} recipes.`);
};

run().catch((error) => {
  console.error("Recipe metadata backfill failed", error);
  process.exit(1);
});
