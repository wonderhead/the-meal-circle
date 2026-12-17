import { describe, expect, it } from "vitest";
import type { MealPlanTemplate, Recipe } from "../../types/recipe";
import { buildTemplatePrefill } from "./templateMatching";

const buildRecipe = (overrides: Partial<Recipe>): Recipe => ({
  id: "recipe-1",
  name: "Recipe",
  time: "20 min",
  tag: "Balanced",
  image: "https://example.com/image.jpg",
  groupId: "lunch",
  detail: {
    subtitle: "",
    summary: "",
    servings: "2 servings",
    tags: [],
    creator: "Chef",
    photo: "",
    intro: "",
    components: [],
    shopping: [],
    method: [],
    nutrition: {
      calories: 400,
      carbs: 30,
      fat: 15,
      protein: 25,
    },
  },
  ...overrides,
});

describe("buildTemplatePrefill", () => {
  it("matches recipes by group and scores tag overlap first", () => {
    const template: MealPlanTemplate = {
      id: "template-1",
      name: "Template",
      description: "Template",
      source: "curated",
      slots: [
        {
          day: "monday",
          mealSlot: "lunch",
          groupHint: "lunch",
          tagHints: ["protein"],
        },
        {
          day: "tuesday",
          mealSlot: "lunch",
          groupHint: "lunch",
          tagHints: ["protein"],
        },
      ],
    };

    const result = buildTemplatePrefill(template, [
      buildRecipe({
        id: "recipe-a",
        name: "Protein Bowl",
        tag: "Protein",
        ratingAverage: 3,
      }),
      buildRecipe({
        id: "recipe-b",
        name: "Salad Bowl",
        tag: "Balanced",
        ratingAverage: 5,
      }),
    ]);

    expect(result.entries).toEqual([
      { day: "monday", mealSlot: "lunch", recipeId: "recipe-a" },
      { day: "tuesday", mealSlot: "lunch", recipeId: "recipe-b" },
    ]);
    expect(result.missingSlots).toHaveLength(0);
  });

  it("reports missing slots when no candidate matches", () => {
    const template: MealPlanTemplate = {
      id: "template-2",
      name: "Template",
      description: "Template",
      source: "curated",
      slots: [
        {
          day: "monday",
          mealSlot: "dinner",
          groupHint: "dinner",
          tagHints: ["quick"],
        },
      ],
    };

    const result = buildTemplatePrefill(template, [
      buildRecipe({
        id: "recipe-breakfast",
        groupId: "breakfast",
      }),
    ]);

    expect(result.entries).toHaveLength(0);
    expect(result.missingSlots).toHaveLength(1);
    expect(result.missingSlots[0]).toMatchObject({
      day: "monday",
      mealSlot: "dinner",
      groupHint: "dinner",
    });
  });
});
