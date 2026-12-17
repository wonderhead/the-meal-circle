import { type Document } from "mongodb";

export type UserRole = "member" | "admin";
export type AuthProvider = "legacy" | "clerk";
export type CommunitySort = "top" | "newest";
export type CommentDepth = 0 | 1;
export type MealPlanVisibility = "public" | "private";
export type MealPlanDay =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";
export type MealPlanSlot = "breakfast" | "lunch" | "dinner" | "snack";

export type IngredientNutrients = {
  caloriesKcal: number | null;
  carbsG: number | null;
  fatG: number | null;
  proteinG: number | null;
};

export type IngredientRecord = {
  fdcId: number;
  name: string;
  nameNormalized: string;
  source: string;
  nutrientsPer100g: IngredientNutrients;
};

export type NutritionRequestIngredient = {
  fdcId?: number;
  name?: string;
  amount?: number;
  unit?: string;
};

export type ParsedNutritionIngredient = {
  index: number;
  fdcId: number | null;
  name: string | null;
  nameNormalized: string | null;
  amount: number;
  unit: string;
};

export type SessionClaims = {
  sub: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
};

export type UserRecord = {
  id: string;
  email: string;
  passwordHash?: string | null;
  displayName: string;
  displayNameNormalized: string;
  role: UserRole;
  authProvider?: AuthProvider;
  clerkUserId?: string | null;
  emailVerified?: boolean;
  migratedFromLegacyAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthWebhookEventRecord = {
  id: string;
  type: string;
  processedAt: Date | null;
  receivedAt: Date;
  attempts: number;
  lastAttemptAt: Date;
};

export type RecipeRecord = Document & {
  id?: string;
  authorUserId?: string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

export type RecipeReviewRecord = {
  id: string;
  recipeId: string;
  userId: string;
  rating: number;
  body: string;
  isHidden: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type RecipeCommentRecord = {
  id: string;
  recipeId: string;
  userId: string;
  body: string;
  parentCommentId: string | null;
  depth: CommentDepth;
  isHidden: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type MealPlanEntry = {
  day: MealPlanDay;
  mealSlot: MealPlanSlot;
  recipeId: string;
};

export type MealPlanRecord = {
  id: string;
  ownerUserId: string;
  title: string;
  description: string;
  weekStartDate: string;
  entries: MealPlanEntry[];
  visibility: MealPlanVisibility;
  createdAt: Date;
  updatedAt: Date;
};

export type PantryProfileRecord = {
  userId: string;
  staples: string[];
  createdAt: Date;
  updatedAt: Date;
};

export type MealPlanTemplateSource = "curated" | "community";
export type MealPlanTemplateGroupHint = "breakfast" | "lunch" | "dinner";

export type MealPlanTemplateSlot = {
  day: MealPlanDay;
  mealSlot: MealPlanSlot;
  groupHint: MealPlanTemplateGroupHint;
  tagHints: string[];
};

export type MealPlanTemplate = {
  id: string;
  name: string;
  description: string;
  source: MealPlanTemplateSource;
  slots: MealPlanTemplateSlot[];
};

export type MealPlanGroceryListItem = {
  name: string;
  amount: string;
  unit: string | null;
  quantity: number | null;
  sourceCount: number;
};

export type MealPlanGroceryListSection = {
  title: string;
  items: MealPlanGroceryListItem[];
};

export type MealPlanGroceryListSummary = {
  totalSections: number;
  totalItems: number;
  totalSourceItems: number;
  excludedPantryItemCount: number;
};

export type MealPlanGroceryList = {
  planId: string;
  sections: MealPlanGroceryListSection[];
  excludedPantryItems: string[];
  summary: MealPlanGroceryListSummary;
};

export type RecipeStats = {
  ratingAverage: number | null;
  ratingCount: number;
  commentCount: number;
};

export type RateBucket = {
  count: number;
  resetAt: number;
};
