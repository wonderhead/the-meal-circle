import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { type Db, type Document } from "mongodb";
import {
  type CategoryRecord,
  type ImportedRecipeRecord,
  type NormalizedRecipeDraft,
  type RecipeGroupId,
  type RecipeGroupRecord,
  type RecipeImportMetadataRecord,
} from "./types.js";
import { CATEGORY_TEMPLATES, RECIPE_GROUPS } from "./transform/groupMapping.js";

export const RESET_COLLECTION_NAMES = [
  "recipes",
  "categories",
  "recipe_groups",
  "meal_plans",
  "recipe_reviews",
  "recipe_comments",
  "recipe_import_metadata",
] as const;

export type PersistImportedRecipesPayload = {
  drafts: NormalizedRecipeDraft[];
  importBatchId: string;
};

export type PersistImportedRecipesOptions = {
  apply: boolean;
  db?: Db;
  backupFilePath?: string | null;
  now?: Date;
};

export type PersistImportedRecipesSummary = {
  mode: "dry-run" | "apply";
  recipeCount: number;
  metadataCount: number;
  categories: CategoryRecord[];
  groups: RecipeGroupRecord[];
  sampleRecipeNames: string[];
  backupFilePath: string | null;
};

export type PreparedImportRecords = {
  recipes: ImportedRecipeRecord[];
  metadata: RecipeImportMetadataRecord[];
  categories: CategoryRecord[];
  groups: RecipeGroupRecord[];
};

const GROUP_ORDER: RecipeGroupId[] = ["breakfast", "lunch", "dinner"];

const countRecipesByGroup = (recipes: ImportedRecipeRecord[]) => {
  const counts: Record<RecipeGroupId, number> = {
    breakfast: 0,
    lunch: 0,
    dinner: 0,
  };

  for (const recipe of recipes) {
    counts[recipe.groupId] += 1;
  }

  return counts;
};

const buildCategoryRecords = (recipes: ImportedRecipeRecord[]): CategoryRecord[] => {
  const counts = countRecipesByGroup(recipes);

  return GROUP_ORDER.map((groupId) => {
    const template = CATEGORY_TEMPLATES[groupId];

    return {
      ...template,
      count: counts[groupId],
    };
  });
};

export const prepareImportRecords = (
  payload: PersistImportedRecipesPayload,
  now: Date = new Date()
): PreparedImportRecords => {
  const sharedTimestamp = new Date(now);

  const recipes: ImportedRecipeRecord[] = payload.drafts.map((draft) => ({
    ...draft,
    id: randomUUID(),
    authorUserId: null,
    createdAt: sharedTimestamp,
    updatedAt: sharedTimestamp,
  }));

  const metadata: RecipeImportMetadataRecord[] = recipes.map((recipe, index) => ({
    recipeId: recipe.id,
    importSource: payload.drafts[index]?.source ?? "themealdb",
    sourceName: payload.drafts[index]?.sourceName ?? "unknown",
    sourceUrl: payload.drafts[index]?.sourceUrl ?? null,
    licenseNote: payload.drafts[index]?.licenseNote ?? "",
    importBatchId: payload.importBatchId,
    importedAt: sharedTimestamp,
  }));

  return {
    recipes,
    metadata,
    categories: buildCategoryRecords(recipes),
    groups: RECIPE_GROUPS,
  };
};

const readCollectionSnapshot = async (db: Db, collectionName: string) => {
  const documents = await db.collection<Document>(collectionName).find({}).toArray();
  return documents;
};

const writeBackupSnapshot = async (
  db: Db,
  backupFilePath: string,
  importBatchId: string
): Promise<string> => {
  const absolutePath = path.resolve(backupFilePath);
  const directory = path.dirname(absolutePath);

  const [recipes, categories, recipeGroups, mealPlans, recipeReviews, recipeComments, metadata] =
    await Promise.all([
      readCollectionSnapshot(db, "recipes"),
      readCollectionSnapshot(db, "categories"),
      readCollectionSnapshot(db, "recipe_groups"),
      readCollectionSnapshot(db, "meal_plans"),
      readCollectionSnapshot(db, "recipe_reviews"),
      readCollectionSnapshot(db, "recipe_comments"),
      readCollectionSnapshot(db, "recipe_import_metadata"),
    ]);

  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(
    absolutePath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        importBatchId,
        collections: {
          recipes,
          categories,
          recipe_groups: recipeGroups,
          meal_plans: mealPlans,
          recipe_reviews: recipeReviews,
          recipe_comments: recipeComments,
          recipe_import_metadata: metadata,
        },
      },
      null,
      2
    )
  );

  return absolutePath;
};

const applyImportRecords = async (db: Db, records: PreparedImportRecords) => {
  await Promise.all(
    RESET_COLLECTION_NAMES.map((collectionName) =>
      db.collection(collectionName).deleteMany({})
    )
  );

  if (records.categories.length > 0) {
    await db.collection<CategoryRecord>("categories").insertMany(records.categories);
  }

  if (records.groups.length > 0) {
    await db.collection<RecipeGroupRecord>("recipe_groups").insertMany(records.groups);
  }

  if (records.recipes.length > 0) {
    await db.collection<ImportedRecipeRecord>("recipes").insertMany(records.recipes);
  }

  if (records.metadata.length > 0) {
    await db
      .collection<RecipeImportMetadataRecord>("recipe_import_metadata")
      .insertMany(records.metadata);
  }

  await Promise.all([
    db.collection<RecipeImportMetadataRecord>("recipe_import_metadata").createIndex(
      { recipeId: 1 },
      { unique: true }
    ),
    db
      .collection<RecipeImportMetadataRecord>("recipe_import_metadata")
      .createIndex({ importBatchId: 1 }),
    db.collection<ImportedRecipeRecord>("recipes").createIndex(
      { id: 1 },
      { unique: true, sparse: true }
    ),
  ]);
};

export const persistImportedRecipes = async (
  payload: PersistImportedRecipesPayload,
  options: PersistImportedRecipesOptions
): Promise<PersistImportedRecipesSummary> => {
  const records = prepareImportRecords(payload, options.now);

  let backupFilePath: string | null = null;
  if (options.apply) {
    if (!options.db) {
      throw new Error("Database connection is required when running with --apply.");
    }

    if (options.backupFilePath) {
      backupFilePath = await writeBackupSnapshot(
        options.db,
        options.backupFilePath,
        payload.importBatchId
      );
    }

    await applyImportRecords(options.db, records);
  }

  return {
    mode: options.apply ? "apply" : "dry-run",
    recipeCount: records.recipes.length,
    metadataCount: records.metadata.length,
    categories: records.categories,
    groups: records.groups,
    sampleRecipeNames: records.recipes.slice(0, 8).map((recipe) => recipe.name),
    backupFilePath,
  };
};
