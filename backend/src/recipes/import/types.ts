import { type RecipeRecord } from "../../config/types.js";

export type RecipeGroupId = "breakfast" | "lunch" | "dinner";

export type ImportSource = "themealdb" | "url_jsonld";

export type SourceRecipeCandidate = {
  source: ImportSource;
  sourceName: string;
  sourceUrl: string | null;
  licenseNote: string;
  name: string;
  image: string | null;
  timeMinutes: number | null;
  servingsText: string | null;
  summary: string | null;
  intro: string | null;
  creator: string | null;
  tags: string[];
  categoryHints: string[];
  ingredients: string[];
  instructions: string[];
};

export type ParsedIngredient = {
  raw: string;
  name: string;
  amountLabel: string;
  quantity: number | null;
  unit: string | null;
};

export type NutritionFacts = {
  calories: number;
  carbs: number;
  fat: number;
  protein: number;
};

export type NutritionEstimate = {
  nutrition: NutritionFacts;
  matchedCount: number;
  fallbackCount: number;
  confidence: "high" | "medium" | "low";
};

export type NormalizedIngredientItem = {
  name: string;
  amount: string;
  note?: string;
  tags?: string[];
};

export type NormalizedIngredientSection = {
  title: string;
  items: NormalizedIngredientItem[];
};

export type NormalizedShoppingItem = {
  name: string;
  amount: string;
};

export type NormalizedShoppingSection = {
  title: string;
  items: NormalizedShoppingItem[];
};

export type NormalizedMethodStep = {
  title: string;
  body: string;
};

export type NormalizedRecipeDetail = {
  subtitle: string;
  summary: string;
  servings: string;
  tags: string[];
  creator: string;
  photo: string;
  intro: string;
  components: NormalizedIngredientSection[];
  shopping: NormalizedShoppingSection[];
  method: NormalizedMethodStep[];
  nutrition: NutritionFacts;
};

export type NormalizedRecipeDraft = {
  source: ImportSource;
  sourceName: string;
  sourceUrl: string | null;
  licenseNote: string;
  name: string;
  time: string;
  tag: string;
  image: string;
  category: RecipeGroupId;
  groupId: RecipeGroupId;
  groupIds?: RecipeGroupId[];
  detail: NormalizedRecipeDetail;
};

export type ImportedRecipeRecord = RecipeRecord & {
  id: string;
  name: string;
  time: string;
  tag: string;
  image: string;
  category: RecipeGroupId;
  groupId: RecipeGroupId;
  groupIds?: RecipeGroupId[];
  detail: NormalizedRecipeDetail;
  authorUserId: null;
  createdAt: Date;
  updatedAt: Date;
};

export type RecipeImportMetadataRecord = {
  recipeId: string;
  importSource: ImportSource;
  sourceName: string;
  sourceUrl: string | null;
  licenseNote: string;
  importBatchId: string;
  importedAt: Date;
};

export type CategoryTemplate = {
  name: string;
  tone: string;
  images: string[];
};

export type CategoryRecord = CategoryTemplate & {
  count: number;
};

export type RecipeGroupRecord = {
  id: RecipeGroupId;
  title: string;
  description: string;
};
