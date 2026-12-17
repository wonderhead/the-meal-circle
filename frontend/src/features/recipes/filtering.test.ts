import { describe, expect, it } from "vitest";
import type { Recipe } from "../../types/recipe";
import {
  buildAvailableTags,
  buildHeaderTags,
  filterRecipesByActiveFilter,
} from "./filtering";

const recipes: Recipe[] = [
  {
    id: "r1",
    name: "Lemon Chicken",
    time: "25 min",
    tag: "High Protein",
    image: "",
    category: "dinner",
    groupId: "dinner",
    detail: {
      subtitle: "",
      summary: "",
      servings: "2",
      tags: ["Citrus", "Quick"],
      creator: "Chef",
      photo: "",
      intro: "",
      components: [],
      shopping: [],
      method: [],
      nutrition: { calories: 400, carbs: 20, fat: 15, protein: 35 },
    },
  },
  {
    id: "r2",
    name: "Berry Oats",
    time: "10 min",
    tag: "Breakfast",
    image: "",
    category: "breakfast",
    groupId: "breakfast",
    detail: {
      subtitle: "",
      summary: "",
      servings: "1",
      tags: ["Quick"],
      creator: "Chef",
      photo: "",
      intro: "",
      components: [],
      shopping: [],
      method: [],
      nutrition: { calories: 300, carbs: 45, fat: 8, protein: 12 },
    },
  },
];

describe("recipe filtering helpers", () => {
  it("returns curated add-recipe tag list", () => {
    expect(buildAvailableTags(recipes)).toEqual([
      "Batch-cook",
      "Classic",
      "Comfort",
      "Family",
      "Feel good",
      "Fiber rich",
      "High protein",
      "Light",
      "Meal prep",
      "No-cook",
      "Omega-3",
      "One-pan",
      "Under 1 hour",
      "Under 30 min",
      "Veggie",
      "Weeknight",
    ]);
  });

  it("filters by search and category", () => {
    const searchResults = filterRecipesByActiveFilter(recipes, {
      kind: "search",
      value: "lemon",
      label: "Search",
    });

    const categoryResults = filterRecipesByActiveFilter(recipes, {
      kind: "category",
      value: "breakfast",
      label: "Breakfast",
    });

    expect(searchResults.map((recipe) => recipe.id)).toEqual(["r1"]);
    expect(categoryResults.map((recipe) => recipe.id)).toEqual(["r2"]);
  });

  it("builds distinct detail header tags from curated tag set only", () => {
    expect(buildHeaderTags(recipes[0], recipes[0].detail)).toEqual([
      "High Protein",
    ]);

    expect(buildHeaderTags(recipes[1], recipes[1].detail)).toEqual([]);
  });
});
