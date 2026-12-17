import { cleanText, normalizeIngredientText } from "../shared/text.js";

export const MAX_PANTRY_STAPLES = 200;
export const MAX_PANTRY_STAPLE_LENGTH = 60;

const normalizePantryStaple = (value: string) =>
  normalizeIngredientText(cleanText(value));

export const validatePantryStaples = (value: unknown) => {
  if (!Array.isArray(value)) {
    throw new Error("staples must be an array.");
  }

  if (value.length > MAX_PANTRY_STAPLES) {
    throw new Error(`staples can include up to ${MAX_PANTRY_STAPLES} items.`);
  }

  const uniqueStaples: string[] = [];
  const seen = new Set<string>();

  value.forEach((entry, index) => {
    if (typeof entry !== "string") {
      throw new Error(`staple at index ${index} must be a string.`);
    }

    const normalized = normalizePantryStaple(entry);
    if (!normalized) {
      throw new Error(`staple at index ${index} must not be empty.`);
    }

    if (normalized.length > MAX_PANTRY_STAPLE_LENGTH) {
      throw new Error(
        `staple at index ${index} must be ${MAX_PANTRY_STAPLE_LENGTH} characters or less.`
      );
    }

    if (!seen.has(normalized)) {
      seen.add(normalized);
      uniqueStaples.push(normalized);
    }
  });

  return uniqueStaples;
};

export const validatePantryProfilePayload = (body: unknown) => {
  if (!body || typeof body !== "object") {
    throw new Error("Body must include pantry profile fields.");
  }

  if (!("staples" in body)) {
    throw new Error("staples are required.");
  }

  const staples = validatePantryStaples((body as { staples?: unknown }).staples);
  return {
    staples,
  };
};
