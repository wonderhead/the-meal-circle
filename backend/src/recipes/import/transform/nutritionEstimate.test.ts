import { describe, expect, it } from "vitest";
import {
  createDbIngredientLookup,
  estimateNutritionFromIngredients,
  type IngredientLookup,
} from "./nutritionEstimate.js";

describe("estimateNutritionFromIngredients", () => {
  it("uses matched ingredient nutrients when lookup succeeds", async () => {
    const lookup: IngredientLookup = async (name) => {
      if (name === "chicken breast") {
        return {
          fdcId: 1,
          name: "Chicken breast",
          nameNormalized: "chicken breast",
          source: "test",
          nutrientsPer100g: {
            caloriesKcal: 165,
            carbsG: 0,
            fatG: 3.6,
            proteinG: 31,
          },
        };
      }

      return null;
    };

    const result = await estimateNutritionFromIngredients(
      [
        {
          raw: "100 g chicken breast",
          name: "chicken breast",
          amountLabel: "100 g",
          quantity: 100,
          unit: "g",
        },
      ],
      lookup
    );

    expect(result.matchedCount).toBe(1);
    expect(result.fallbackCount).toBe(0);
    expect(result.confidence).toBe("high");
    expect(result.nutrition.calories).toBe(165);
    expect(result.nutrition.protein).toBe(31);
  });

  it("falls back deterministically when no lookup matches", async () => {
    const lookup: IngredientLookup = async () => null;

    const result = await estimateNutritionFromIngredients(
      [
        {
          raw: "2 tbsp olive oil",
          name: "olive oil",
          amountLabel: "2 tbsp",
          quantity: 2,
          unit: "tbsp",
        },
        {
          raw: "1 onion",
          name: "onion",
          amountLabel: "1 unit",
          quantity: 1,
          unit: null,
        },
      ],
      lookup
    );

    expect(result.matchedCount).toBe(0);
    expect(result.fallbackCount).toBe(2);
    expect(result.confidence).toBe("low");
    expect(result.nutrition.calories).toBeGreaterThan(0);
    expect(result.nutrition.fat).toBeGreaterThan(0);
  });
});

describe("createDbIngredientLookup", () => {
  const createMockDb = (records: Array<Record<string, unknown>>) =>
    ({
      collection: () => ({
        find: (query: {
          nameNormalized:
            | string
            | RegExp
            | {
                $regex: string;
              };
        }) => ({
          toArray: async () => {
            const matcher = query.nameNormalized;
            return records.filter((record) => {
              const normalizedName = String(record.nameNormalized ?? "");
              if (typeof matcher === "string") {
                return normalizedName === matcher;
              }

              if (matcher instanceof RegExp) {
                return matcher.test(normalizedName);
              }

              const normalizedPattern = matcher.$regex
                .replace(/^\^/, "")
                .replace(/\\b$/, "")
                .replace(/\\(.)/g, "$1");

              return (
                normalizedName === normalizedPattern ||
                normalizedName.startsWith(`${normalizedPattern} `)
              );
            });
          },
        }),
      }),
    }) as any;

  it("chooses the preferred exact match deterministically", async () => {
    const lookup = createDbIngredientLookup(
      createMockDb([
        {
          fdcId: 9001,
          name: "Bagel, wheat, plain, toasted",
          nameNormalized: "bagel",
          source: "usda_fdc_survey",
          nutrientsPer100g: {
            caloriesKcal: 255,
            carbsG: 49,
            fatG: 1.2,
            proteinG: 9.2,
          },
        },
        {
          fdcId: 1001,
          name: "Bagel",
          nameNormalized: "bagel",
          source: "usda_fdc_foundation",
          nutrientsPer100g: {
            caloriesKcal: 250,
            carbsG: 50,
            fatG: 1,
            proteinG: 9,
          },
        },
      ])
    );

    const result = await lookup("bagel");
    expect(result?.fdcId).toBe(1001);
    expect(result?.source).toBe("usda_fdc_foundation");
  });

  it("chooses the preferred fuzzy match deterministically", async () => {
    const lookup = createDbIngredientLookup(
      createMockDb([
        {
          fdcId: 9101,
          name: "Bagel, wheat, plain, toasted",
          nameNormalized: "bagel",
          source: "usda_fdc_survey",
          nutrientsPer100g: {
            caloriesKcal: 255,
            carbsG: 49,
            fatG: 1.2,
            proteinG: 9.2,
          },
        },
        {
          fdcId: 1101,
          name: "Bagel",
          nameNormalized: "bagel",
          source: "usda_fdc_foundation",
          nutrientsPer100g: {
            caloriesKcal: 250,
            carbsG: 50,
            fatG: 1,
            proteinG: 9,
          },
        },
      ])
    );

    const result = await lookup("whole grain bagel");
    expect(result?.fdcId).toBe(1101);
    expect(result?.source).toBe("usda_fdc_foundation");
  });
});
