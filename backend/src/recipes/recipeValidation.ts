import { type RecipeRecord } from "../config/types.js";
import { cleanText } from "../shared/text.js";
import { isGenericMethodTitle } from "./methodStructure.js";

const MAX_RECIPE_NAME_LENGTH = 180;
const MAX_METHOD_STEPS = 12;
const MAX_METHOD_TITLE_LENGTH = 120;
const MAX_METHOD_BODY_LENGTH = 2000;

type RawRecord = Record<string, unknown>;
type ValidatedMethodStep = {
  title: string;
  body: string;
};

const validateMethodStep = (value: unknown, index: number): ValidatedMethodStep => {
  if (!value || typeof value !== "object") {
    throw new Error(`Method step ${index + 1} is invalid.`);
  }

  const rawStep = value as RawRecord;
  const title = typeof rawStep.title === "string" ? cleanText(rawStep.title) : "";
  const body = typeof rawStep.body === "string" ? cleanText(rawStep.body) : "";

  if (!title) {
    throw new Error(`Method step ${index + 1} must include a title.`);
  }

  if (isGenericMethodTitle(title)) {
    throw new Error(
      `Method step ${index + 1} needs a descriptive title (for example, "Simmer the sauce").`
    );
  }

  if (title.length > MAX_METHOD_TITLE_LENGTH) {
    throw new Error(
      `Method step ${index + 1} title must be ${MAX_METHOD_TITLE_LENGTH} characters or less.`
    );
  }

  if (!body) {
    throw new Error(`Method step ${index + 1} must include instructions.`);
  }

  if (body.length > MAX_METHOD_BODY_LENGTH) {
    throw new Error(
      `Method step ${index + 1} instructions must be ${MAX_METHOD_BODY_LENGTH} characters or less.`
    );
  }

  return { title, body };
};

export const validateCreateRecipePayload = (value: unknown): RecipeRecord => {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid recipe payload.");
  }

  const rawRecipe = value as RawRecord;
  const name = typeof rawRecipe.name === "string" ? cleanText(rawRecipe.name) : "";
  if (!name) {
    throw new Error("Recipe name is required.");
  }

  if (name.length > MAX_RECIPE_NAME_LENGTH) {
    throw new Error(`Recipe name must be ${MAX_RECIPE_NAME_LENGTH} characters or less.`);
  }

  if (!rawRecipe.detail || typeof rawRecipe.detail !== "object") {
    throw new Error("Recipe detail is required.");
  }

  const rawDetail = rawRecipe.detail as RawRecord;
  if (!Array.isArray(rawDetail.method)) {
    throw new Error("Recipe detail.method must be an array.");
  }

  if (rawDetail.method.length < 1 || rawDetail.method.length > MAX_METHOD_STEPS) {
    throw new Error(`Recipe detail.method must include between 1 and ${MAX_METHOD_STEPS} steps.`);
  }

  const method = rawDetail.method.map((step, index) => validateMethodStep(step, index));

  return {
    ...(rawRecipe as RecipeRecord),
    name,
    detail: {
      ...rawDetail,
      method,
    },
  };
};
