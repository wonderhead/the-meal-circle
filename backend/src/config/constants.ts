import { type MealPlanDay, type MealPlanSlot, type RecipeStats } from "./types.js";

export const INGREDIENT_SOURCE = "usda_fdc_foundation";
export const INGREDIENT_SOURCES = [
  "usda_fdc_foundation",
  "usda_fdc_sr_legacy",
  "usda_fdc_survey",
] as const;
export const INGREDIENT_SOURCE_PRIORITY: Record<string, number> = {
  usda_fdc_foundation: 0,
  usda_fdc_sr_legacy: 1,
  usda_fdc_survey: 2,
};
export const DEFAULT_SUGGEST_LIMIT = 10;
export const MAX_SUGGEST_LIMIT = 20;
export const AUTH_COOKIE_NAME = "health_app_auth";
export const CSRF_COOKIE_NAME = "health_app_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";
export const AUTH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
export const AUTH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const DEFAULT_COMMENT_LIMIT = 10;
export const MAX_COMMENT_LIMIT = 40;
export const DEFAULT_REVIEW_LIMIT = 10;
export const MAX_REVIEW_LIMIT = 40;
export const DEFAULT_MEAL_PLAN_LIMIT = 10;
export const MAX_MEAL_PLAN_LIMIT = 40;
export const DEFAULT_JWT_SECRET = "health-app-dev-secret-change-me";
export const DEFAULT_CSRF_SECRET = "health-app-dev-csrf-secret-change-me";
export const DEFAULT_RECIPE_DATA_MAX_BYTES = 8 * 1024 * 1024;
const NODE_ENV = process.env.NODE_ENV ?? "development";
const IS_TEST_ENV = NODE_ENV === "test";
const AUTH_PROVIDER_MODE = process.env.AUTH_PROVIDER_MODE?.trim() ?? "dual";
const IS_CLERK_ONLY_MODE = AUTH_PROVIDER_MODE === "clerk_only";
const ALLOW_INSECURE_DEV_JWT =
  NODE_ENV !== "production" && process.env.ALLOW_INSECURE_DEV_JWT === "true";

export const PROFANITY_TERMS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "damn",
  "dick",
  "motherfucker",
];

export const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
);

const jwtSecretFromEnv = process.env.AUTH_JWT_SECRET?.trim();
if (!jwtSecretFromEnv && !IS_TEST_ENV && !ALLOW_INSECURE_DEV_JWT && !IS_CLERK_ONLY_MODE) {
  throw new Error(
    "AUTH_JWT_SECRET is required outside test mode. Set AUTH_JWT_SECRET or explicitly set ALLOW_INSECURE_DEV_JWT=true for local development only."
  );
}

if (!jwtSecretFromEnv && ALLOW_INSECURE_DEV_JWT && !IS_CLERK_ONLY_MODE) {
  console.warn(
    "AUTH_JWT_SECRET is not set. Using an insecure development fallback secret."
  );
}
export const JWT_SECRET = jwtSecretFromEnv ?? DEFAULT_JWT_SECRET;

const csrfSecretFromEnv = process.env.CSRF_SECRET?.trim();
if (!csrfSecretFromEnv && NODE_ENV === "production") {
  throw new Error("CSRF_SECRET is required in production.");
}

if (!csrfSecretFromEnv && !IS_TEST_ENV) {
  console.warn(
    "CSRF_SECRET is not set. Using an insecure development fallback secret."
  );
}
export const CSRF_SECRET = csrfSecretFromEnv ?? DEFAULT_CSRF_SECRET;

const recipeDataMaxBytesRaw = process.env.RECIPE_DATA_MAX_BYTES?.trim();
const recipeDataMaxBytesParsed = recipeDataMaxBytesRaw
  ? Number.parseInt(recipeDataMaxBytesRaw, 10)
  : Number.NaN;
export const RECIPE_DATA_MAX_BYTES =
  Number.isFinite(recipeDataMaxBytesParsed) && recipeDataMaxBytesParsed > 0
    ? recipeDataMaxBytesParsed
    : DEFAULT_RECIPE_DATA_MAX_BYTES;

export const DEFAULT_RECIPE_STATS: RecipeStats = {
  ratingAverage: null,
  ratingCount: 0,
  commentCount: 0,
};

export const UNIT_TO_GRAMS: Record<string, number> = {
  unit: 50,
  tsp: 4.2,
  tbsp: 14.3,
  cup: 240,
  "fl-oz": 30,
  oz: 28.35,
  lb: 453.6,
  g: 1,
  kg: 1000,
  ml: 1,
  l: 1000,
  pinch: 0.4,
  dash: 0.6,
  clove: 5,
  slice: 30,
  piece: 50,
  bunch: 70,
  sprig: 2,
  can: 400,
  package: 250,
  stick: 113,
  pint: 473,
  quart: 946,
  gallon: 3785,
  handful: 30,
};

export const MEAL_PLAN_DAYS = new Set<MealPlanDay>([
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
]);

export const MEAL_PLAN_SLOTS = new Set<MealPlanSlot>([
  "breakfast",
  "lunch",
  "dinner",
  "snack",
]);
