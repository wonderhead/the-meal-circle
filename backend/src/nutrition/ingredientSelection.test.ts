import { describe, expect, it } from "vitest";
import {
  buildPreferredIngredientMapById,
  buildPreferredIngredientMapByName,
  compareIngredientPreference,
  dedupeAndRankIngredientSuggestions,
} from "./ingredientSelection.js";

const foundationBagel = {
  fdcId: 101,
  source: "usda_fdc_foundation",
  name: "Bagel",
  nameNormalized: "bagel",
  nutrientsPer100g: {
    caloriesKcal: 250,
    carbsG: 50,
    fatG: 1,
    proteinG: 9,
  },
};

const surveyBagelVerbose = {
  fdcId: 201,
  source: "usda_fdc_survey",
  name: "Bagel, wheat, plain, toasted",
  nameNormalized: "bagel",
  nutrientsPer100g: {
    caloriesKcal: 255,
    carbsG: 49,
    fatG: 1.2,
    proteinG: 9.2,
  },
};

describe("ingredient source ranking", () => {
  it("prefers foundation over survey for same normalized name", () => {
    expect(compareIngredientPreference(foundationBagel, surveyBagelVerbose)).toBeLessThan(0);
  });

  it("dedupes by nameNormalized and keeps preferred candidate", () => {
    const suggestions = dedupeAndRankIngredientSuggestions(
      [
        { ...surveyBagelVerbose, searchStage: 1 as const },
        { ...foundationBagel, searchStage: 1 as const },
      ],
      8
    );

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.name).toBe("Bagel");
    expect(suggestions[0]?.fdcId).toBe(101);
  });

  it("demotes complex combo dishes for simple ingredient queries", () => {
    const suggestions = dedupeAndRankIngredientSuggestions(
      [
        {
          fdcId: 301,
          source: "usda_fdc_survey",
          name: "Restaurant, Mexican, soft taco with ground beef, cheese and lettuce",
          nameNormalized: "restaurant mexican soft taco with ground beef cheese and lettuce",
          nutrientsPer100g: {
            caloriesKcal: 220,
            carbsG: 18,
            fatG: 11,
            proteinG: 10,
          },
          searchStage: 2 as const,
        },
        {
          fdcId: 302,
          source: "usda_fdc_foundation",
          name: "Beef, ground, 93% lean meat / 7% fat, raw",
          nameNormalized: "beef ground 93 lean meat 7 fat raw",
          nutrientsPer100g: {
            caloriesKcal: 170,
            carbsG: 0,
            fatG: 8,
            proteinG: 20,
          },
          searchStage: 2 as const,
        },
        {
          fdcId: 303,
          source: "usda_fdc_sr_legacy",
          name: "Beef, ground, 90% lean meat / 10% fat, raw",
          nameNormalized: "beef ground 90 lean meat 10 fat raw",
          nutrientsPer100g: {
            caloriesKcal: 185,
            carbsG: 0,
            fatG: 10,
            proteinG: 19,
          },
          searchStage: 2 as const,
        },
      ],
      8,
      "ground beef"
    );

    expect(suggestions.map((suggestion) => suggestion.name)).toEqual([
      "Beef, ground, 93% lean meat / 7% fat, raw",
      "Beef, ground, 90% lean meat / 10% fat, raw",
    ]);
  });

  it("builds preferred lookup maps for id and name", () => {
    const duplicateIdRows = [
      {
        ...surveyBagelVerbose,
        fdcId: 400,
      },
      {
        ...foundationBagel,
        fdcId: 400,
      },
    ];

    const byId = buildPreferredIngredientMapById(duplicateIdRows as any);
    expect(byId.get(400)?.source).toBe("usda_fdc_foundation");

    const byName = buildPreferredIngredientMapByName(
      [surveyBagelVerbose, foundationBagel] as any
    );
    expect(byName.get("bagel")?.source).toBe("usda_fdc_foundation");
  });
});
