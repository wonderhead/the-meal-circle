import { type Db } from "mongodb";
import { UNIT_TO_GRAMS } from "../../../config/constants.js";
import { type IngredientRecord } from "../../../config/types.js";
import { choosePreferredIngredient } from "../../../nutrition/ingredientSelection.js";
import { escapeRegex, normalizeIngredientText, normalizeNumber } from "../../../shared/text.js";
import { type NutritionEstimate, type ParsedIngredient } from "../types.js";

type IngredientNutrientProfile = {
  caloriesKcal: number;
  carbsG: number;
  fatG: number;
  proteinG: number;
};

export type IngredientLookup = (
  normalizedName: string
) => Promise<IngredientRecord | null>;

const DEFAULT_INGREDIENT_WEIGHT_GRAMS = 80;
const DEFAULT_NUTRITION_PROFILE: IngredientNutrientProfile = {
  caloriesKcal: 120,
  carbsG: 12,
  fatG: 5,
  proteinG: 5,
};

const PROFILE_RULES: Array<{
  keywords: string[];
  profile: IngredientNutrientProfile;
}> = [
  {
    keywords: ["chicken", "beef", "pork", "fish", "salmon", "tofu", "egg", "shrimp"],
    profile: {
      caloriesKcal: 200,
      carbsG: 2,
      fatG: 11,
      proteinG: 21,
    },
  },
  {
    keywords: ["rice", "pasta", "potato", "bread", "oat", "flour", "noodle", "bean"],
    profile: {
      caloriesKcal: 145,
      carbsG: 28,
      fatG: 1.5,
      proteinG: 4,
    },
  },
  {
    keywords: ["oil", "butter", "mayo", "cream"],
    profile: {
      caloriesKcal: 780,
      carbsG: 2,
      fatG: 84,
      proteinG: 1,
    },
  },
  {
    keywords: ["lettuce", "spinach", "broccoli", "pepper", "carrot", "onion", "tomato"],
    profile: {
      caloriesKcal: 32,
      carbsG: 6,
      fatG: 0.4,
      proteinG: 1.8,
    },
  },
];

const normalizeUnit = (value: string | null) => {
  if (!value) {
    return null;
  }

  const normalized = normalizeIngredientText(value);
  if (!normalized) {
    return null;
  }

  const aliases: Record<string, string> = {
    tablespoon: "tbsp",
    tablespoons: "tbsp",
    teaspoon: "tsp",
    teaspoons: "tsp",
    cups: "cup",
    ounces: "oz",
    pound: "lb",
    pounds: "lb",
    grams: "g",
    kilogram: "kg",
    kilograms: "kg",
    milliliter: "ml",
    milliliters: "ml",
    liter: "l",
    liters: "l",
    pinch: "pinch",
    pinches: "pinch",
    dash: "dash",
    dashes: "dash",
    cloves: "clove",
    slices: "slice",
    pieces: "piece",
    bunches: "bunch",
    sprigs: "sprig",
    cans: "can",
    packages: "package",
    sticks: "stick",
    pints: "pint",
    quarts: "quart",
    gallons: "gallon",
    handfuls: "handful",
  };

  return aliases[normalized] ?? normalized;
};

const estimateIngredientWeight = (ingredient: ParsedIngredient) => {
  const unit = normalizeUnit(ingredient.unit);
  const quantity = ingredient.quantity;

  if (unit && Number.isFinite(quantity)) {
    const gramsPerUnit = UNIT_TO_GRAMS[unit];
    if (Number.isFinite(gramsPerUnit) && gramsPerUnit > 0) {
      return Math.max(5, Math.min(3000, (quantity as number) * gramsPerUnit));
    }
  }

  if (Number.isFinite(quantity)) {
    return Math.max(5, Math.min(3000, (quantity as number) * 50));
  }

  return DEFAULT_INGREDIENT_WEIGHT_GRAMS;
};

const findFallbackProfile = (normalizedIngredientName: string): IngredientNutrientProfile => {
  for (const rule of PROFILE_RULES) {
    if (rule.keywords.some((keyword) => normalizedIngredientName.includes(keyword))) {
      return rule.profile;
    }
  }

  return DEFAULT_NUTRITION_PROFILE;
};

const toSafeNutrient = (value: number | null | undefined) => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return value;
};

const accumulateNutrition = (
  totals: IngredientNutrientProfile,
  profile: IngredientNutrientProfile,
  grams: number
) => {
  const factor = grams / 100;
  totals.caloriesKcal += profile.caloriesKcal * factor;
  totals.carbsG += profile.carbsG * factor;
  totals.fatG += profile.fatG * factor;
  totals.proteinG += profile.proteinG * factor;
};

export const estimateNutritionFromIngredients = async (
  ingredients: ParsedIngredient[],
  lookupIngredient: IngredientLookup
): Promise<NutritionEstimate> => {
  const totals: IngredientNutrientProfile = {
    caloriesKcal: 0,
    carbsG: 0,
    fatG: 0,
    proteinG: 0,
  };

  let matchedCount = 0;
  let fallbackCount = 0;

  for (const ingredient of ingredients) {
    const normalizedName = normalizeIngredientText(ingredient.name);
    if (!normalizedName) {
      continue;
    }

    const grams = estimateIngredientWeight(ingredient);
    const matchedIngredient = await lookupIngredient(normalizedName);

    if (matchedIngredient) {
      matchedCount += 1;
      accumulateNutrition(
        totals,
        {
          caloriesKcal: toSafeNutrient(matchedIngredient.nutrientsPer100g.caloriesKcal),
          carbsG: toSafeNutrient(matchedIngredient.nutrientsPer100g.carbsG),
          fatG: toSafeNutrient(matchedIngredient.nutrientsPer100g.fatG),
          proteinG: toSafeNutrient(matchedIngredient.nutrientsPer100g.proteinG),
        },
        grams
      );
      continue;
    }

    fallbackCount += 1;
    accumulateNutrition(totals, findFallbackProfile(normalizedName), grams);
  }

  const ingredientCount = ingredients.length;
  const confidenceRatio = ingredientCount === 0 ? 0 : matchedCount / ingredientCount;
  const confidence: NutritionEstimate["confidence"] =
    confidenceRatio >= 0.6 ? "high" : confidenceRatio >= 0.3 ? "medium" : "low";

  return {
    nutrition: {
      calories: normalizeNumber(totals.caloriesKcal),
      carbs: normalizeNumber(totals.carbsG),
      fat: normalizeNumber(totals.fatG),
      protein: normalizeNumber(totals.proteinG),
    },
    matchedCount,
    fallbackCount,
    confidence,
  };
};

const selectCandidateNames = (normalizedName: string) => {
  const tokens = normalizedName.split(" ").filter(Boolean);
  const candidates = new Set<string>([normalizedName]);

  if (tokens.length > 1) {
    candidates.add(tokens.slice(0, 2).join(" "));
    candidates.add(tokens[tokens.length - 1]);
  }

  return Array.from(candidates);
};

const pickPreferredIngredient = (candidates: IngredientRecord[]) => {
  let preferred: IngredientRecord | null = null;

  for (const candidate of candidates) {
    preferred = preferred ? choosePreferredIngredient(preferred, candidate) : candidate;
  }

  return preferred;
};

export const createDbIngredientLookup = (db: Db): IngredientLookup => {
  const cache = new Map<string, Promise<IngredientRecord | null>>();

  return async (normalizedName: string) => {
    if (!normalizedName) {
      return null;
    }

    const cached = cache.get(normalizedName);
    if (cached) {
      return cached;
    }

    const lookupPromise = (async () => {
      const collection = db.collection<IngredientRecord>("ingredients");

      const exact = pickPreferredIngredient(
        await collection
          .find({
            nameNormalized: normalizedName,
          })
          .toArray()
      );
      if (exact) {
        return exact;
      }

      const candidateNames = selectCandidateNames(normalizedName);
      for (const candidate of candidateNames) {
        const fuzzy = pickPreferredIngredient(
          await collection
            .find({
              nameNormalized: {
                $regex: `^${escapeRegex(candidate)}\\b`,
              },
            })
            .toArray()
        );
        if (fuzzy) {
          return fuzzy;
        }
      }

      return null;
    })();

    cache.set(normalizedName, lookupPromise);
    return lookupPromise;
  };
};

export const createNullIngredientLookup = (): IngredientLookup => async () => null;
