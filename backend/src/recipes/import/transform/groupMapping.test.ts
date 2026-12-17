import { describe, expect, it } from "vitest";
import { mapRecipeGroup } from "./groupMapping.js";

describe("mapRecipeGroup", () => {
  it("maps breakfast recipes using breakfast keywords", () => {
    const groupId = mapRecipeGroup({
      name: "Banana Pancakes",
      tags: ["Brunch", "Sweet"],
      ingredients: ["2 eggs", "1 cup oats"],
    });

    expect(groupId).toBe("breakfast");
  });

  it("maps lunch recipes using lunch keywords", () => {
    const groupId = mapRecipeGroup({
      name: "Chicken Caesar Salad Wrap",
      categoryHints: ["Lunch"],
      ingredients: ["romaine lettuce", "grilled chicken"],
    });

    expect(groupId).toBe("lunch");
  });

  it("falls back to dinner when no breakfast/lunch keywords are present", () => {
    const groupId = mapRecipeGroup({
      name: "Braised Lamb Shank",
      tags: ["Comfort"],
      ingredients: ["lamb shank", "red wine", "stock"],
    });

    expect(groupId).toBe("dinner");
  });
});
