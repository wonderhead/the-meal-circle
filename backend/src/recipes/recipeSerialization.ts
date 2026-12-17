import { randomUUID } from "node:crypto";
import { ObjectId, type Db, type Document } from "mongodb";
import { type RecipeRecord, type RecipeStats } from "../config/types.js";
import { toIsoString } from "../shared/text.js";

export const buildRecipeIdFilter = (recipeId: string) => {
  const trimmed = recipeId.trim();
  const filters: Document[] = [{ id: trimmed }];

  if (ObjectId.isValid(trimmed)) {
    filters.push({ _id: new ObjectId(trimmed) });
  }

  if (filters.length === 1) {
    return filters[0];
  }

  return { $or: filters };
};

export const resolvePublicRecipeId = (recipe: RecipeRecord) => {
  if (typeof recipe.id === "string" && recipe.id.trim()) {
    return recipe.id;
  }

  const documentId = (recipe as { _id?: unknown })._id;
  if (documentId) {
    return String(documentId);
  }

  return randomUUID();
};

export const sanitizeRecipeRecord = (recipe: RecipeRecord, stats: RecipeStats) => {
  const now = new Date();
  const { _id: _ignoredId, ...rest } = recipe;

  return {
    ...rest,
    id: resolvePublicRecipeId(recipe),
    authorUserId:
      typeof recipe.authorUserId === "string" && recipe.authorUserId.trim()
        ? recipe.authorUserId
        : null,
    createdAt: toIsoString(recipe.createdAt, now),
    updatedAt: toIsoString(recipe.updatedAt, now),
    ratingAverage: stats.ratingAverage,
    ratingCount: stats.ratingCount,
    commentCount: stats.commentCount,
  };
};

export const findRecipeById = async (db: Db, recipeId: string) =>
  db.collection<RecipeRecord>("recipes").findOne(buildRecipeIdFilter(recipeId));
