import { randomUUID } from "node:crypto";
import { type Express } from "express";
import { ObjectId, type Db, type Document } from "mongodb";
import {
  getAuthUser,
  requireAuthUser,
} from "../auth/authSession.js";
import {
  DEFAULT_MEAL_PLAN_LIMIT,
  MAX_MEAL_PLAN_LIMIT,
} from "../config/constants.js";
import {
  type MealPlanEntry,
  type MealPlanRecord,
  type PantryProfileRecord,
  type RecipeRecord,
  type UserRecord,
} from "../config/types.js";
import { validateMealPlanVisibility, validateMealPlanPayload, assertMealPlanRecipesOwnedByUser } from "./mealPlanValidation.js";
import { validatePantryProfilePayload } from "./pantryValidation.js";
import { serializeMealPlan } from "./mealPlanSerialization.js";
import { buildMealPlanGroceryList } from "./groceryList.js";
import { listMealPlanTemplates } from "./templateService.js";
import { parseLimit, parseOffsetCursor } from "../shared/query.js";
import { enforceRateLimit } from "../shared/rateLimit.js";

type GetDatabase = () => Promise<Db>;
const shouldExcludePantry = (value: unknown) => value === "true";

export const registerMealPlanRoutes = (app: Express, getDatabase: GetDatabase) => {
  app.post("/api/meal-plans", async (req, res) => {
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
          "meal-plans-create",
          30,
          60 * 60 * 1000,
          authUser.id
        ))
      ) {
        return;
      }

      const payload = validateMealPlanPayload(req.body, false);
      const now = new Date();

      const mealPlan: MealPlanRecord = {
        id: randomUUID(),
        ownerUserId: authUser.id,
        title: payload.title as string,
        description: payload.description ?? "",
        weekStartDate: payload.weekStartDate as string,
        entries: payload.entries as MealPlanEntry[],
        visibility: payload.visibility ?? "private",
        createdAt: now,
        updatedAt: now,
      };

      await assertMealPlanRecipesOwnedByUser(db, authUser.id, mealPlan.entries);

      await db.collection<MealPlanRecord>("meal_plans").insertOne(mealPlan);

      res.status(201).json({
        plan: serializeMealPlan(mealPlan, authUser.displayName, authUser),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create meal plan.";
      const isBadRequest =
        message.includes("title") ||
        message.includes("entries") ||
        message.includes("weekStartDate") ||
        message.includes("Meal plans");

      if (!isBadRequest) {
        console.error("Failed to create meal plan", error);
      }

      res.status(isBadRequest ? 400 : 500).json({ error: message });
    }
  });

  app.get("/api/pantry-profile", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const profile = await db.collection<PantryProfileRecord>("pantry_profiles").findOne({
        userId: authUser.id,
      });

      res.json({
        pantryProfile: {
          staples: profile?.staples ?? [],
          updatedAt: profile?.updatedAt.toISOString() ?? null,
        },
      });
    } catch (error) {
      console.error("Failed to load pantry profile", error);
      res.status(500).json({ error: "Failed to load pantry profile." });
    }
  });

  app.put("/api/pantry-profile", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const payload = validatePantryProfilePayload(req.body);
      const now = new Date();

      await db.collection<PantryProfileRecord>("pantry_profiles").updateOne(
        { userId: authUser.id },
        {
          $set: {
            staples: payload.staples,
            updatedAt: now,
          },
          $setOnInsert: {
            userId: authUser.id,
            createdAt: now,
          },
        },
        { upsert: true }
      );

      res.json({
        pantryProfile: {
          staples: payload.staples,
          updatedAt: now.toISOString(),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update pantry profile.";
      const isBadRequest = message.includes("staple") || message.includes("staples");

      if (!isBadRequest) {
        console.error("Failed to update pantry profile", error);
      }

      res.status(isBadRequest ? 400 : 500).json({ error: message });
    }
  });

  app.get("/api/meal-plan-templates", async (_req, res) => {
    try {
      const db = await getDatabase();
      const templates = await listMealPlanTemplates(db);

      res.json({
        templates,
      });
    } catch (error) {
      console.error("Failed to load meal-plan templates", error);
      res.status(500).json({ error: "Failed to load meal-plan templates." });
    }
  });

  app.get("/api/meal-plans", async (req, res) => {
    try {
      const db = await getDatabase();
      const viewer = await getAuthUser(req, db);

      const scope = req.query.scope === "mine" ? "mine" : "public";
      const visibility = validateMealPlanVisibility(req.query.visibility);
      const limit = parseLimit(req.query.limit, DEFAULT_MEAL_PLAN_LIMIT, MAX_MEAL_PLAN_LIMIT);
      const offset = parseOffsetCursor(req.query.cursor);

      let filter: Document;
      if (scope === "mine") {
        if (!viewer) {
          res.status(401).json({ error: "Authentication required." });
          return;
        }
        filter = { ownerUserId: viewer.id };
      } else {
        filter = { visibility };
      }

      const rows = await db
        .collection<MealPlanRecord>("meal_plans")
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit + 1)
        .toArray();

      const hasMore = rows.length > limit;
      const plans = hasMore ? rows.slice(0, limit) : rows;

      const ownerIds = Array.from(new Set(plans.map((plan) => plan.ownerUserId)));
      const owners = ownerIds.length
        ? await db
            .collection<UserRecord>("users")
            .find({ id: { $in: ownerIds } })
            .project({ id: 1, displayName: 1 })
            .toArray()
        : [];

      const ownerMap = new Map(owners.map((owner) => [owner.id, owner.displayName]));

      const serialized = plans.map((plan) =>
        serializeMealPlan(plan, ownerMap.get(plan.ownerUserId) ?? "Unknown chef", viewer)
      );

      res.json({
        plans: serialized,
        nextCursor: hasMore ? String(offset + limit) : null,
      });
    } catch (error) {
      console.error("Failed to list meal plans", error);
      res.status(500).json({ error: "Failed to list meal plans." });
    }
  });

  app.get("/api/meal-plans/:planId", async (req, res) => {
    try {
      const db = await getDatabase();
      const viewer = await getAuthUser(req, db);

      const plan = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: req.params.planId,
      });

      if (!plan) {
        res.status(404).json({ error: "Meal plan not found." });
        return;
      }

      const canViewPrivate =
        Boolean(viewer) &&
        (viewer?.role === "admin" || viewer?.id === plan.ownerUserId);

      if (plan.visibility === "private" && !canViewPrivate) {
        res.status(403).json({ error: "This meal plan is private." });
        return;
      }

      const owner = await db.collection<UserRecord>("users").findOne({ id: plan.ownerUserId });

      res.json({
        plan: serializeMealPlan(plan, owner?.displayName ?? "Unknown chef", viewer),
      });
    } catch (error) {
      console.error("Failed to load meal plan", error);
      res.status(500).json({ error: "Failed to load meal plan." });
    }
  });

  app.get("/api/meal-plans/:planId/grocery-list", async (req, res) => {
    try {
      const db = await getDatabase();
      const viewer = await getAuthUser(req, db);
      const excludePantry = shouldExcludePantry(req.query.excludePantry);

      const plan = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: req.params.planId,
      });

      if (!plan) {
        res.status(404).json({ error: "Meal plan not found." });
        return;
      }

      const canViewPrivate =
        Boolean(viewer) &&
        (viewer?.role === "admin" || viewer?.id === plan.ownerUserId);

      if (plan.visibility === "private" && !canViewPrivate) {
        res.status(403).json({ error: "This meal plan is private." });
        return;
      }

      const recipeIds = Array.from(new Set(plan.entries.map((entry) => entry.recipeId)));
      const objectIds = recipeIds
        .filter((recipeId) => ObjectId.isValid(recipeId))
        .map((recipeId) => new ObjectId(recipeId));

      const recipeFilters: Document[] = [{ id: { $in: recipeIds } }];
      if (objectIds.length > 0) {
        recipeFilters.push({ _id: { $in: objectIds } });
      }

      const recipeQuery = recipeFilters.length === 1 ? recipeFilters[0] : { $or: recipeFilters };
      const recipes = recipeIds.length
        ? await db.collection<RecipeRecord>("recipes").find(recipeQuery).toArray()
        : [];

      const recipesById = new Map<string, RecipeRecord>();
      recipes.forEach((recipe) => {
        if (typeof recipe.id === "string" && recipe.id.trim()) {
          recipesById.set(recipe.id, recipe);
        }

        const rawObjectId = (recipe as { _id?: unknown })._id;
        if (rawObjectId) {
          recipesById.set(String(rawObjectId), recipe);
        }
      });

      const pantryProfile =
        excludePantry && viewer
          ? await db.collection<PantryProfileRecord>("pantry_profiles").findOne({
              userId: viewer.id,
            })
          : null;

      const groceryList = buildMealPlanGroceryList({
        planId: plan.id,
        entries: plan.entries,
        recipesById,
        excludePantry,
        pantryStaples: pantryProfile?.staples ?? [],
      });

      res.json(groceryList);
    } catch (error) {
      console.error("Failed to generate grocery list", error);
      res.status(500).json({ error: "Failed to generate grocery list." });
    }
  });

  app.patch("/api/meal-plans/:planId", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const existing = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: req.params.planId,
      });

      if (!existing) {
        res.status(404).json({ error: "Meal plan not found." });
        return;
      }

      const canEdit = authUser.role === "admin" || authUser.id === existing.ownerUserId;
      if (!canEdit) {
        res.status(403).json({ error: "You cannot edit this meal plan." });
        return;
      }

      const patch = validateMealPlanPayload(req.body, true);

      if (patch.entries) {
        await assertMealPlanRecipesOwnedByUser(db, existing.ownerUserId, patch.entries);
      }

      const nextValues: Partial<MealPlanRecord> = {
        ...patch,
        updatedAt: new Date(),
      };

      await db.collection<MealPlanRecord>("meal_plans").updateOne(
        {
          id: existing.id,
        },
        {
          $set: nextValues,
        }
      );

      const updated = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: existing.id,
      });

      if (!updated) {
        res.status(500).json({ error: "Failed to update meal plan." });
        return;
      }

      const owner = await db.collection<UserRecord>("users").findOne({ id: updated.ownerUserId });

      res.json({
        plan: serializeMealPlan(updated, owner?.displayName ?? "Unknown chef", authUser),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update meal plan.";
      const isBadRequest =
        message.includes("title") ||
        message.includes("entries") ||
        message.includes("weekStartDate") ||
        message.includes("Meal plans");

      if (!isBadRequest) {
        console.error("Failed to update meal plan", error);
      }

      res.status(isBadRequest ? 400 : 500).json({ error: message });
    }
  });

  app.delete("/api/meal-plans/:planId", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const existing = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: req.params.planId,
      });

      if (!existing) {
        res.status(404).json({ error: "Meal plan not found." });
        return;
      }

      const canDelete = authUser.role === "admin" || authUser.id === existing.ownerUserId;
      if (!canDelete) {
        res.status(403).json({ error: "You cannot delete this meal plan." });
        return;
      }

      await db.collection<MealPlanRecord>("meal_plans").deleteOne({
        id: existing.id,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error("Failed to delete meal plan", error);
      res.status(500).json({ error: "Failed to delete meal plan." });
    }
  });

  app.post("/api/meal-plans/:planId/publish", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const existing = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: req.params.planId,
      });

      if (!existing) {
        res.status(404).json({ error: "Meal plan not found." });
        return;
      }

      const canPublish = authUser.role === "admin" || authUser.id === existing.ownerUserId;
      if (!canPublish) {
        res.status(403).json({ error: "You cannot publish this meal plan." });
        return;
      }

      await db.collection<MealPlanRecord>("meal_plans").updateOne(
        {
          id: existing.id,
        },
        {
          $set: {
            visibility: "public",
            updatedAt: new Date(),
          },
        }
      );

      const updated = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: existing.id,
      });

      if (!updated) {
        res.status(500).json({ error: "Failed to publish meal plan." });
        return;
      }

      const owner = await db.collection<UserRecord>("users").findOne({ id: updated.ownerUserId });

      res.json({
        plan: serializeMealPlan(updated, owner?.displayName ?? "Unknown chef", authUser),
      });
    } catch (error) {
      console.error("Failed to publish meal plan", error);
      res.status(500).json({ error: "Failed to publish meal plan." });
    }
  });

  app.post("/api/meal-plans/:planId/unpublish", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const existing = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: req.params.planId,
      });

      if (!existing) {
        res.status(404).json({ error: "Meal plan not found." });
        return;
      }

      const canUnpublish = authUser.role === "admin" || authUser.id === existing.ownerUserId;
      if (!canUnpublish) {
        res.status(403).json({ error: "You cannot unpublish this meal plan." });
        return;
      }

      await db.collection<MealPlanRecord>("meal_plans").updateOne(
        {
          id: existing.id,
        },
        {
          $set: {
            visibility: "private",
            updatedAt: new Date(),
          },
        }
      );

      const updated = await db.collection<MealPlanRecord>("meal_plans").findOne({
        id: existing.id,
      });

      if (!updated) {
        res.status(500).json({ error: "Failed to unpublish meal plan." });
        return;
      }

      const owner = await db.collection<UserRecord>("users").findOne({ id: updated.ownerUserId });

      res.json({
        plan: serializeMealPlan(updated, owner?.displayName ?? "Unknown chef", authUser),
      });
    } catch (error) {
      console.error("Failed to unpublish meal plan", error);
      res.status(500).json({ error: "Failed to unpublish meal plan." });
    }
  });
};
