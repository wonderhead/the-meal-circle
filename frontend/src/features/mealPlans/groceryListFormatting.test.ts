import { describe, expect, it } from "vitest";
import type { MealPlanGroceryList } from "../../types/recipe";
import { dedupePantryStaples, formatGroceryListForClipboard } from "./groceryListFormatting";

describe("groceryListFormatting", () => {
  it("deduplicates pantry staples by normalized text", () => {
    expect(dedupePantryStaples([" Olive Oil ", "olive-oil", "Salt"])).toEqual([
      "olive oil",
      "salt",
    ]);
  });

  it("formats grocery list content for clipboard copy", () => {
    const groceryList: MealPlanGroceryList = {
      planId: "plan-1",
      sections: [
        {
          title: "Produce",
          items: [
            { name: "Onion", amount: "2 cup", quantity: 2, unit: "cup", sourceCount: 2 },
            { name: "Garlic", amount: "to taste", quantity: null, unit: null, sourceCount: 1 },
          ],
        },
      ],
      excludedPantryItems: ["Olive Oil"],
      summary: {
        totalSections: 1,
        totalItems: 2,
        totalSourceItems: 3,
        excludedPantryItemCount: 1,
      },
    };

    expect(formatGroceryListForClipboard(groceryList)).toContain(
      "Excluded pantry staples: Olive Oil"
    );
    expect(formatGroceryListForClipboard(groceryList)).toContain("- Onion: 2 cup (x2)");
  });
});
