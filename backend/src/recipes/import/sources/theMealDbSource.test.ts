import { describe, expect, it } from "vitest";
import { toTheMealDbCandidate } from "./theMealDbSource.js";

describe("toTheMealDbCandidate", () => {
  it("maps a TheMealDB meal into a source recipe candidate", () => {
    const candidate = toTheMealDbCandidate({
      idMeal: "1",
      strMeal: "Spicy Chickpea Stew",
      strCategory: "Vegetarian",
      strArea: "Mediterranean",
      strInstructions: "Heat oil. Add onions and chickpeas. Simmer for 20 minutes.",
      strMealThumb: "https://images.example/stew.jpg",
      strTags: "Stew,Spicy",
      strSource: "https://example.com/stew",
      strIngredient1: "chickpeas",
      strMeasure1: "2 cups",
      strIngredient2: "onion",
      strMeasure2: "1",
      strIngredient3: "olive oil",
      strMeasure3: "1 tbsp",
    });

    expect(candidate).not.toBeNull();
    expect(candidate?.source).toBe("themealdb");
    expect(candidate?.name).toBe("Spicy Chickpea Stew");
    expect(candidate?.ingredients).toEqual([
      "2 cups chickpeas",
      "1 onion",
      "1 tbsp olive oil",
    ]);
    expect(candidate?.instructions.length).toBeGreaterThan(0);
    expect(candidate?.tags).toContain("Stew");
    expect(candidate?.tags).toContain("Vegetarian");
    expect(candidate?.sourceUrl).toBe("https://example.com/stew");
  });

  it("returns null when meal name is missing", () => {
    const candidate = toTheMealDbCandidate({
      strMeal: "",
    });

    expect(candidate).toBeNull();
  });
});
