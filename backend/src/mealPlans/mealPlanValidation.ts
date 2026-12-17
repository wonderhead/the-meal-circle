import { type Db } from "mongodb";
import { MEAL_PLAN_DAYS, MEAL_PLAN_SLOTS } from "../config/constants.js";
import {
  type MealPlanEntry,
  type MealPlanRecord,
  type MealPlanDay,
  type MealPlanSlot,
  type MealPlanVisibility,
  type RecipeRecord,
} from "../config/types.js";
import { cleanText } from "../shared/text.js";

export const validateWeekStartDate = (value: unknown) => {
  if (typeof value !== "string") {
    throw new Error("weekStartDate is required.");
  }

  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error("weekStartDate must use YYYY-MM-DD format.");
  }

  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime())) {
    throw new Error("weekStartDate is invalid.");
  }

  return trimmed;
};

export const validateMealPlanEntries = (value: unknown) => {
  if (!Array.isArray(value)) {
    throw new Error("entries must be an array.");
  }

  if (!value.length) {
    throw new Error("Add at least one meal plan entry.");
  }

  if (value.length > 50) {
    throw new Error("Meal plan can include up to 50 entries.");
  }

  const entries: MealPlanEntry[] = [];

  value.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`Entry at index ${index} is invalid.`);
    }

    const day = (entry as { day?: unknown }).day;
    const mealSlot = (entry as { mealSlot?: unknown }).mealSlot;
    const recipeId = (entry as { recipeId?: unknown }).recipeId;

    if (typeof day !== "string" || !MEAL_PLAN_DAYS.has(day as MealPlanDay)) {
      throw new Error(`Entry at index ${index} has an invalid day.`);
    }

    if (
      typeof mealSlot !== "string" ||
      !MEAL_PLAN_SLOTS.has(mealSlot as MealPlanSlot)
    ) {
      throw new Error(`Entry at index ${index} has an invalid meal slot.`);
    }

    if (typeof recipeId !== "string" || !recipeId.trim()) {
      throw new Error(`Entry at index ${index} has an invalid recipeId.`);
    }

    entries.push({
      day: day as MealPlanDay,
      mealSlot: mealSlot as MealPlanSlot,
      recipeId: recipeId.trim(),
    });
  });

  return entries;
};

export const validateMealPlanVisibility = (value: unknown): MealPlanVisibility => {
  if (value === "public") {
    return "public";
  }

  return "private";
};

export const validateMealPlanPayload = (body: unknown, partial = false) => {
  if (!body || typeof body !== "object") {
    throw new Error("Body must include meal plan fields.");
  }

  const titleRaw = (body as { title?: unknown }).title;
  const descriptionRaw = (body as { description?: unknown }).description;
  const weekStartDateRaw = (body as { weekStartDate?: unknown }).weekStartDate;
  const entriesRaw = (body as { entries?: unknown }).entries;
  const visibilityRaw = (body as { visibility?: unknown }).visibility;

  const hasTitle = titleRaw !== undefined;
  const hasDescription = descriptionRaw !== undefined;
  const hasWeekStartDate = weekStartDateRaw !== undefined;
  const hasEntries = entriesRaw !== undefined;
  const hasVisibility = visibilityRaw !== undefined;

  if (!partial && !hasTitle) {
    throw new Error("title is required.");
  }

  if (!partial && !hasWeekStartDate) {
    throw new Error("weekStartDate is required.");
  }

  if (!partial && !hasEntries) {
    throw new Error("entries are required.");
  }

  const nextValues: {
    title?: string;
    description?: string;
    weekStartDate?: string;
    entries?: MealPlanEntry[];
    visibility?: MealPlanVisibility;
  } = {};

  if (hasTitle) {
    if (typeof titleRaw !== "string") {
      throw new Error("title must be a string.");
    }

    const title = cleanText(titleRaw);
    if (!title.length) {
      throw new Error("title must not be empty.");
    }

    if (title.length > 120) {
      throw new Error("title must be 120 characters or less.");
    }

    nextValues.title = title;
  }

  if (hasDescription) {
    if (typeof descriptionRaw !== "string") {
      throw new Error("description must be a string.");
    }

    const description = cleanText(descriptionRaw);
    if (description.length > 800) {
      throw new Error("description must be 800 characters or less.");
    }

    nextValues.description = description;
  }

  if (hasWeekStartDate) {
    nextValues.weekStartDate = validateWeekStartDate(weekStartDateRaw);
  }

  if (hasEntries) {
    nextValues.entries = validateMealPlanEntries(entriesRaw);
  }

  if (hasVisibility) {
    nextValues.visibility = validateMealPlanVisibility(visibilityRaw);
  }

  return nextValues;
};

const uniqueMealPlanRecipeIds = (entries: MealPlanEntry[]) =>
  Array.from(new Set(entries.map((entry) => entry.recipeId)));

export const assertMealPlanRecipesOwnedByUser = async (
  db: Db,
  ownerUserId: string,
  entries: MealPlanEntry[]
) => {
  const recipeIds = uniqueMealPlanRecipeIds(entries);
  if (!recipeIds.length) {
    return;
  }

  const recipes = await db
    .collection<RecipeRecord>("recipes")
    .find({
      id: { $in: recipeIds },
      authorUserId: ownerUserId,
    })
    .project({ id: 1 })
    .toArray();

  const matched = new Set(recipes.map((recipe) => recipe.id).filter(Boolean));

  const missing = recipeIds.filter((recipeId) => !matched.has(recipeId));
  if (missing.length > 0) {
    throw new Error(
      "Meal plans can only include recipes created by the meal-plan owner."
    );
  }
};

export type MealPlanPatchValues = Partial<MealPlanRecord>;
