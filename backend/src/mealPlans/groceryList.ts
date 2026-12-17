import {
  type MealPlanEntry,
  type MealPlanGroceryList,
  type MealPlanGroceryListItem,
  type RecipeRecord,
} from "../config/types.js";
import { cleanText, normalizeIngredientText, normalizeNumber } from "../shared/text.js";

const AMOUNT_PATTERN = /^([0-9]+(?:\.[0-9]+)?)\s+(.+)$/;

type RecipeShoppingItem = {
  name: string;
  amount: string;
};

type RecipeShoppingSection = {
  title: string;
  items: RecipeShoppingItem[];
};

type SectionAggregate = {
  title: string;
  directItems: MealPlanGroceryListItem[];
  aggregatedItems: Map<string, {
    name: string;
    normalizedName: string;
    unit: string;
    quantity: number;
    sourceCount: number;
  }>;
};

const toShoppingSections = (recipe: RecipeRecord): RecipeShoppingSection[] => {
  const detail = (recipe as { detail?: unknown }).detail;
  if (!detail || typeof detail !== "object") {
    return [];
  }

  const shopping = (detail as { shopping?: unknown }).shopping;
  if (!Array.isArray(shopping)) {
    return [];
  }

  return shopping
    .map((section, index) => {
      if (!section || typeof section !== "object") {
        return null;
      }

      const titleRaw = (section as { title?: unknown }).title;
      const itemsRaw = (section as { items?: unknown }).items;
      if (!Array.isArray(itemsRaw)) {
        return null;
      }

      const title =
        typeof titleRaw === "string" && cleanText(titleRaw).length > 0
          ? cleanText(titleRaw)
          : `Section ${index + 1}`;

      const items = itemsRaw
        .map((item) => {
          if (!item || typeof item !== "object") {
            return null;
          }

          const nameRaw = (item as { name?: unknown }).name;
          const amountRaw = (item as { amount?: unknown }).amount;
          if (typeof nameRaw !== "string" || typeof amountRaw !== "string") {
            return null;
          }

          const name = cleanText(nameRaw);
          const amount = cleanText(amountRaw);
          if (!name || !amount) {
            return null;
          }

          return {
            name,
            amount,
          } satisfies RecipeShoppingItem;
        })
        .filter((item): item is RecipeShoppingItem => item !== null);

      if (items.length === 0) {
        return null;
      }

      return {
        title,
        items,
      } satisfies RecipeShoppingSection;
    })
    .filter((section): section is RecipeShoppingSection => section !== null);
};

const parseAmount = (value: string) => {
  const normalizedAmount = cleanText(value);
  const match = normalizedAmount.match(AMOUNT_PATTERN);
  if (!match) {
    return {
      quantity: null,
      unit: null,
      amount: normalizedAmount,
    };
  }

  const quantity = Number.parseFloat(match[1] ?? "");
  const unit = cleanText(match[2] ?? "").toLowerCase();

  if (!Number.isFinite(quantity) || quantity <= 0 || !unit) {
    return {
      quantity: null,
      unit: null,
      amount: normalizedAmount,
    };
  }

  return {
    quantity,
    unit,
    amount: normalizedAmount,
  };
};

const formatQuantity = (value: number) => {
  const normalized = normalizeNumber(value);
  return Number.isInteger(normalized) ? String(normalized) : String(normalized);
};

const getSectionAggregate = (
  sections: Map<string, SectionAggregate>,
  title: string
) => {
  const existing = sections.get(title);
  if (existing) {
    return existing;
  }

  const created: SectionAggregate = {
    title,
    directItems: [],
    aggregatedItems: new Map(),
  };
  sections.set(title, created);
  return created;
};

type BuildMealPlanGroceryListOptions = {
  planId: string;
  entries: MealPlanEntry[];
  recipesById: Map<string, RecipeRecord>;
  excludePantry: boolean;
  pantryStaples: string[];
};

export const buildMealPlanGroceryList = (
  options: BuildMealPlanGroceryListOptions
): MealPlanGroceryList => {
  const { planId, entries, recipesById, excludePantry, pantryStaples } = options;

  const pantryLookup = new Set(pantryStaples.map((staple) => normalizeIngredientText(staple)));
  const sectionAggregates = new Map<string, SectionAggregate>();
  const excludedPantryNames = new Set<string>();

  entries.forEach((entry) => {
    const recipe = recipesById.get(entry.recipeId);
    if (!recipe) {
      return;
    }

    const shoppingSections = toShoppingSections(recipe);
    shoppingSections.forEach((section) => {
      const sectionAggregate = getSectionAggregate(sectionAggregates, section.title);

      section.items.forEach((item) => {
        const normalizedName = normalizeIngredientText(item.name);
        if (!normalizedName) {
          return;
        }

        const parsed = parseAmount(item.amount);
        if (parsed.quantity === null || parsed.unit === null) {
          sectionAggregate.directItems.push({
            name: item.name,
            amount: parsed.amount,
            unit: null,
            quantity: null,
            sourceCount: 1,
          });
          return;
        }

        const aggregateKey = `${normalizedName}::${parsed.unit}`;
        const existing = sectionAggregate.aggregatedItems.get(aggregateKey);
        if (existing) {
          existing.quantity += parsed.quantity;
          existing.sourceCount += 1;
          return;
        }

        sectionAggregate.aggregatedItems.set(aggregateKey, {
          name: item.name,
          normalizedName,
          unit: parsed.unit,
          quantity: parsed.quantity,
          sourceCount: 1,
        });
      });
    });
  });

  const sections = Array.from(sectionAggregates.values())
    .map((sectionAggregate) => {
      const aggregatedItems = Array.from(sectionAggregate.aggregatedItems.values()).map(
        (item) => ({
          name: item.name,
          amount: `${formatQuantity(item.quantity)} ${item.unit}`,
          unit: item.unit,
          quantity: normalizeNumber(item.quantity),
          sourceCount: item.sourceCount,
          normalizedName: item.normalizedName,
        })
      );

      const directItems = sectionAggregate.directItems.map((item) => ({
        ...item,
        normalizedName: normalizeIngredientText(item.name),
      }));

      const allItems = [...aggregatedItems, ...directItems]
        .filter((item) => {
          if (!excludePantry) {
            return true;
          }

          if (!pantryLookup.has(item.normalizedName)) {
            return true;
          }

          excludedPantryNames.add(item.name);
          return false;
        })
        .map(({ normalizedName: _normalizedName, ...item }) => item)
        .sort((a, b) => a.name.localeCompare(b.name));

      return {
        title: sectionAggregate.title,
        items: allItems,
      };
    })
    .filter((section) => section.items.length > 0);

  const totalItems = sections.reduce((sum, section) => sum + section.items.length, 0);
  const totalSourceItems = sections.reduce(
    (sum, section) =>
      sum + section.items.reduce((innerSum, item) => innerSum + item.sourceCount, 0),
    0
  );
  const excludedPantryItems = Array.from(excludedPantryNames).sort((a, b) =>
    a.localeCompare(b)
  );

  return {
    planId,
    sections,
    excludedPantryItems,
    summary: {
      totalSections: sections.length,
      totalItems,
      totalSourceItems,
      excludedPantryItemCount: excludedPantryItems.length,
    },
  };
};
