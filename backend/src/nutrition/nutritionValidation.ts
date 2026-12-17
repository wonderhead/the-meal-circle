import {
  type NutritionRequestIngredient,
  type ParsedNutritionIngredient,
} from "../config/types.js";
import { normalizeIngredientText } from "../shared/text.js";

export const parseNutritionIngredients = (
  body: unknown
): ParsedNutritionIngredient[] => {
  if (
    !body ||
    typeof body !== "object" ||
    !Array.isArray((body as { ingredients?: unknown }).ingredients)
  ) {
    throw new Error("Body must include an ingredients array.");
  }

  const rawIngredients = (body as { ingredients: NutritionRequestIngredient[] }).ingredients;
  if (rawIngredients.length === 0) {
    throw new Error("Add at least one ingredient.");
  }

  if (rawIngredients.length > 200) {
    throw new Error("Maximum 200 ingredients per request.");
  }

  return rawIngredients.map((ingredient, index) => {
    if (!ingredient || typeof ingredient !== "object") {
      throw new Error(`Ingredient at index ${index} is invalid.`);
    }

    const amount = Number(ingredient.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Ingredient at index ${index} has an invalid amount.`);
    }

    if (typeof ingredient.unit !== "string" || !ingredient.unit.trim()) {
      throw new Error(`Ingredient at index ${index} has an invalid unit.`);
    }

    const trimmedName = typeof ingredient.name === "string" ? ingredient.name.trim() : "";
    const parsedFdcId = Number(ingredient.fdcId);
    const fdcId = Number.isFinite(parsedFdcId) && parsedFdcId > 0 ? parsedFdcId : null;
    const name = trimmedName.length > 0 ? trimmedName : null;
    const nameNormalized = name ? normalizeIngredientText(name) : null;

    if (!fdcId && !nameNormalized) {
      throw new Error(
        `Ingredient at index ${index} must include either fdcId or name.`
      );
    }

    return {
      index,
      fdcId,
      name,
      nameNormalized,
      amount,
      unit: ingredient.unit,
    };
  });
};
