import type { MealPlanGroceryList } from "../../types/recipe";

export const normalizePantryStaple = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const dedupePantryStaples = (values: string[]) => {
  const uniqueValues: string[] = [];
  const seen = new Set<string>();

  values.forEach((value) => {
    const normalized = normalizePantryStaple(value);
    if (!normalized || seen.has(normalized)) {
      return;
    }

    seen.add(normalized);
    uniqueValues.push(normalized);
  });

  return uniqueValues;
};

export const formatGroceryListForClipboard = (groceryList: MealPlanGroceryList) => {
  const lines: string[] = [];

  groceryList.sections.forEach((section) => {
    lines.push(section.title);
    section.items.forEach((item) => {
      const sourceSuffix = item.sourceCount > 1 ? ` (x${item.sourceCount})` : "";
      lines.push(`- ${item.name}: ${item.amount}${sourceSuffix}`);
    });
    lines.push("");
  });

  if (groceryList.excludedPantryItems.length > 0) {
    lines.push(`Excluded pantry staples: ${groceryList.excludedPantryItems.join(", ")}`);
  }

  return lines.join("\n").trim();
};
