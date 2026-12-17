import { describe, expect, it } from "vitest";
import type { NutritionFacts, Recipe } from "../types/recipe";
import {
  buildRecipeDetailFromDraft,
  formatIngredientAmount,
  getSearchMatches,
  normalizeKey,
  normalizeSearchText,
  parseServingCount,
  scaleNutrition,
} from "./recipe";

describe("recipe utility helpers", () => {
  it("normalizes keys and search text", () => {
    expect(normalizeKey("High-Protein Lunch!")).toBe("highproteinlunch");
    expect(normalizeSearchText("  Lemon, Garlic  Chicken  ")).toBe("lemon garlic chicken");
  });

  it("sorts search matches by relevance", () => {
    const recipes: Recipe[] = [
      {
        id: "r1",
        name: "Chicken Soup",
        time: "20 min",
        tag: "Comfort",
        image: "https://example.com/chicken.jpg",
        groupId: "dinner",
        detail: {
          subtitle: "",
          summary: "",
          servings: "2 servings",
          tags: [],
          creator: "Chef",
          photo: "Photo",
          intro: "",
          components: [],
          shopping: [],
          method: [],
          nutrition: { calories: 400, carbs: 20, fat: 12, protein: 30 },
        },
      },
      {
        id: "r2",
        name: "Spicy Chicken Wrap",
        time: "15 min",
        tag: "Quick",
        image: "https://example.com/wrap.jpg",
        groupId: "lunch",
        detail: {
          subtitle: "",
          summary: "",
          servings: "1 serving",
          tags: [],
          creator: "Chef",
          photo: "Photo",
          intro: "",
          components: [],
          shopping: [],
          method: [],
          nutrition: { calories: 300, carbs: 30, fat: 10, protein: 22 },
        },
      },
      {
        id: "r3",
        name: "Lemon Pasta",
        time: "25 min",
        tag: "Fresh",
        image: "https://example.com/pasta.jpg",
        groupId: "dinner",
        detail: {
          subtitle: "",
          summary: "",
          servings: "2 servings",
          tags: [],
          creator: "Chef",
          photo: "Photo",
          intro: "",
          components: [],
          shopping: [],
          method: [],
          nutrition: { calories: 500, carbs: 60, fat: 15, protein: 16 },
        },
      },
    ];

    const results = getSearchMatches(recipes, "chicken");

    expect(results.map((recipe) => recipe.id)).toEqual(["r1", "r2"]);
  });

  it("formats amounts, servings, and scaled nutrition", () => {
    expect(formatIngredientAmount(1, "cup")).toBe("1 cup");
    expect(formatIngredientAmount(2, "cup")).toBe("2 cups");

    expect(parseServingCount("4 servings")).toBe(4);
    expect(parseServingCount("N/A")).toBe(1);

    const nutrition: NutritionFacts = {
      calories: 500,
      carbs: 40,
      fat: 20,
      protein: 30,
    };

    expect(scaleNutrition(nutrition, 0.5)).toEqual({
      calories: 250,
      carbs: 20,
      fat: 10,
      protein: 15,
    });
  });

  it("builds a recipe detail from a draft with nutrition override", () => {
    const detail = buildRecipeDetailFromDraft(
      {
        name: "Greek Bowl",
        description: "High protein and easy prep",
        tip: "Marinate chicken overnight",
        servings: 3,
        tags: ["High Protein", "Meal Prep"],
        ingredients: [
          { name: "Chicken breast", amount: 2, unit: "unit" },
          { name: "Greek yogurt", amount: 0.5, unit: "cup" },
          { name: "Lemon", amount: 1, unit: "unit" },
        ],
        steps: [
          { title: "Cook chicken", body: "Cook chicken" },
          { title: "Mix yogurt sauce", body: "Mix yogurt sauce" },
          { title: "Serve with lemon", body: "Serve with lemon" },
        ],
        categories: ["lunch"],
      },
      {
        calories: 620,
        carbs: 35,
        fat: 18,
        protein: 55,
      }
    );

    expect(detail.summary).toBe("High protein and easy prep");
    expect(detail.intro).toBe("Marinate chicken overnight");
    expect(detail.servings).toBe("3 servings");
    expect(detail.tags).toEqual(["High Protein", "Meal Prep"]);
    expect(detail.method).toHaveLength(3);
    expect(detail.method[0]).toMatchObject({
      title: "Cook chicken",
      body: "Cook chicken",
    });
    expect(detail.nutrition).toEqual({
      calories: 620,
      carbs: 35,
      fat: 18,
      protein: 55,
    });
  });
});
