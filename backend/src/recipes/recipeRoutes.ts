import { randomUUID } from "node:crypto";
import { type Express } from "express";
import { type Db } from "mongodb";
import { requireAuthUser } from "../auth/authSession.js";
import { DEFAULT_RECIPE_STATS, RECIPE_DATA_MAX_BYTES } from "../config/constants.js";
import { type RecipeRecord } from "../config/types.js";
import { enforceRateLimit } from "../shared/rateLimit.js";
import { buildRecipeStatsMap } from "./recipeStats.js";
import { resolvePublicRecipeId, sanitizeRecipeRecord } from "./recipeSerialization.js";
import { validateCreateRecipePayload } from "./recipeValidation.js";

type GetDatabase = () => Promise<Db>;

export const registerRecipeRoutes = (app: Express, getDatabase: GetDatabase) => {
  app.get("/api/recipe-data", async (_req, res) => {
    try {
      const db = await getDatabase();
      const [categories, groups, recipes, statsMap] = await Promise.all([
        db.collection("categories").find().toArray(),
        db.collection("recipe_groups").find().toArray(),
        db.collection<RecipeRecord>("recipes").find().toArray(),
        buildRecipeStatsMap(db),
      ]);

      const normalizedRecipes = recipes.map((recipe) => {
        const recipeId = resolvePublicRecipeId(recipe);
        const stats = statsMap.get(recipeId) ?? DEFAULT_RECIPE_STATS;
        return sanitizeRecipeRecord(recipe, stats);
      });

      const payload = { categories, groups, recipes: normalizedRecipes };
      const payloadBytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
      if (payloadBytes > RECIPE_DATA_MAX_BYTES) {
        res.status(413).json({
          error:
            "Recipe dataset is too large to send in a single response. Reduce dataset size or add server-side pagination.",
        });
        return;
      }

      res.json(payload);
    } catch (error) {
      console.error("Failed to load recipe data", error);
      res.status(500).json({ error: "Failed to load recipe data" });
    }
  });

  app.post("/api/recipes", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      if (
        !(await enforceRateLimit(
          req,
          res,
          "recipes-create",
          30,
          60 * 60 * 1000,
          authUser.id
        ))
      ) {
        return;
      }

      let recipe: RecipeRecord;
      try {
        recipe = validateCreateRecipePayload(req.body);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid recipe payload";
        res.status(400).json({ error: message });
        return;
      }

      const now = new Date();
      const recipeToInsert: RecipeRecord = {
        ...recipe,
        id: randomUUID(),
        authorUserId: authUser.id,
        createdAt: now,
        updatedAt: now,
      };

      await db.collection<RecipeRecord>("recipes").insertOne(recipeToInsert);

      res.status(201).json(sanitizeRecipeRecord(recipeToInsert, DEFAULT_RECIPE_STATS));
    } catch (error) {
      console.error("Failed to create recipe", error);
      res.status(500).json({ error: "Failed to create recipe" });
    }
  });
};
