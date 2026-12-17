import "../src/loadEnv.js";
import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { categories, recipeGroups, recipes } from "../src/data/recipeSeed.js";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "health-app";

if (!uri) {
  throw new Error("MONGODB_URI is not set");
}

const client = new MongoClient(uri);

const seed = async () => {
  await client.connect();
  const db = client.db(dbName);
  const now = new Date();
  const seededRecipes = recipes.map((recipe) => ({
    ...recipe,
    id: randomUUID(),
    authorUserId: null,
    createdAt: now,
    updatedAt: now,
  }));

  await Promise.all([
    db.collection("categories").deleteMany({}),
    db.collection("recipe_groups").deleteMany({}),
    db.collection("recipes").deleteMany({}),
  ]);

  await db.collection("categories").insertMany(categories);
  await db.collection("recipe_groups").insertMany(
    recipeGroups.map(({ recipes: _recipes, ...group }) => group)
  );
  await db.collection("recipes").insertMany(seededRecipes);

  await client.close();
  console.log("Seed complete");
};

seed().catch((error) => {
  console.error("Seed failed", error);
  process.exit(1);
});
