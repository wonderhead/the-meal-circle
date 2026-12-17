import { connectToDatabase } from "../db.js";
import { ADMIN_EMAILS } from "../config/constants.js";
import {
  type AuthWebhookEventRecord,
  type MealPlanRecord,
  type PantryProfileRecord,
  type RecipeCommentRecord,
  type RecipeRecord,
  type RecipeReviewRecord,
  type UserRecord,
} from "../config/types.js";

export const createDatabaseAccess = () => {
  let databaseSetupPromise: Promise<void> | null = null;

  const ensureDatabaseSetup = async () => {
    if (!databaseSetupPromise) {
      databaseSetupPromise = (async () => {
        const db = await connectToDatabase();

        await Promise.all([
          db.collection<UserRecord>("users").createIndex({ id: 1 }, { unique: true }),
          db.collection<UserRecord>("users").createIndex({ email: 1 }, { unique: true }),
          db
            .collection<UserRecord>("users")
            .createIndex({ displayNameNormalized: 1 }, { unique: true }),
          db
            .collection<UserRecord>("users")
            .createIndex({ clerkUserId: 1 }, { unique: true, sparse: true }),
          db
            .collection<UserRecord>("users")
            .createIndex({ authProvider: 1 }),
          db
            .collection<RecipeRecord>("recipes")
            .createIndex({ id: 1 }, { unique: true, sparse: true }),
          db
            .collection<RecipeReviewRecord>("recipe_reviews")
            .createIndex({ id: 1 }, { unique: true }),
          db
            .collection<RecipeReviewRecord>("recipe_reviews")
            .createIndex({ recipeId: 1, userId: 1 }, { unique: true }),
          db
            .collection<RecipeReviewRecord>("recipe_reviews")
            .createIndex({ recipeId: 1, createdAt: -1 }),
          db
            .collection<RecipeReviewRecord>("recipe_reviews")
            .createIndex({ recipeId: 1, rating: -1, createdAt: -1 }),
          db
            .collection<RecipeCommentRecord>("recipe_comments")
            .createIndex({ id: 1 }, { unique: true }),
          db
            .collection<RecipeCommentRecord>("recipe_comments")
            .createIndex({ recipeId: 1, depth: 1, createdAt: -1 }),
          db
            .collection<RecipeCommentRecord>("recipe_comments")
            .createIndex({ parentCommentId: 1, createdAt: 1 }),
          db
            .collection<RecipeCommentRecord>("recipe_comments")
            .createIndex({ recipeId: 1, parentCommentId: 1, depth: 1, createdAt: 1 }),
          db
            .collection<MealPlanRecord>("meal_plans")
            .createIndex({ id: 1 }, { unique: true }),
          db
            .collection<MealPlanRecord>("meal_plans")
            .createIndex({ ownerUserId: 1, createdAt: -1 }),
          db
            .collection<MealPlanRecord>("meal_plans")
            .createIndex({ visibility: 1, createdAt: -1 }),
          db
            .collection<PantryProfileRecord>("pantry_profiles")
            .createIndex({ userId: 1 }, { unique: true }),
          db
            .collection<AuthWebhookEventRecord>("auth_webhook_events")
            .createIndex({ id: 1 }, { unique: true }),
        ]);

        if (ADMIN_EMAILS.size > 0) {
          await db.collection<UserRecord>("users").updateMany(
            {
              email: { $in: Array.from(ADMIN_EMAILS) },
            },
            {
              $set: { role: "admin" },
            }
          );
        }
      })().catch((error) => {
        databaseSetupPromise = null;
        throw error;
      });
    }

    await databaseSetupPromise;
  };

  const getDatabase = async () => {
    await ensureDatabaseSetup();
    return connectToDatabase();
  };

  return {
    ensureDatabaseSetup,
    getDatabase,
  };
};
