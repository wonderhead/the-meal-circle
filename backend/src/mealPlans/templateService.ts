import { type Db } from "mongodb";
import {
  type MealPlanDay,
  type MealPlanRecord,
  type MealPlanSlot,
  type MealPlanTemplate,
  type MealPlanTemplateGroupHint,
  type RecipeRecord,
} from "../config/types.js";
import { cleanText, normalizeIngredientText } from "../shared/text.js";
import { CURATED_MEAL_PLAN_TEMPLATES } from "./templateDefinitions.js";

const DAY_ORDER: MealPlanDay[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const SLOT_ORDER: MealPlanSlot[] = ["breakfast", "lunch", "dinner", "snack"];

const COMMUNITY_TEMPLATE_PLAN_LIMIT = 40;
const COMMUNITY_TEMPLATE_OUTPUT_LIMIT = 5;
const COMMUNITY_TEMPLATE_MIN_ENTRIES = 5;
const COMMUNITY_TEMPLATE_SLOT_LIMIT = 14;

const GROUP_HINTS: MealPlanTemplateGroupHint[] = ["breakfast", "lunch", "dinner"];

const DAY_INDEX = new Map(DAY_ORDER.map((day, index) => [day, index]));
const SLOT_INDEX = new Map(SLOT_ORDER.map((slot, index) => [slot, index]));

const toGroupHint = (value: unknown): MealPlanTemplateGroupHint | null => {
  if (typeof value !== "string") {
    return null;
  }

  return GROUP_HINTS.includes(value as MealPlanTemplateGroupHint)
    ? (value as MealPlanTemplateGroupHint)
    : null;
};

const fallbackGroupHintForSlot = (mealSlot: MealPlanSlot): MealPlanTemplateGroupHint => {
  if (mealSlot === "breakfast") {
    return "breakfast";
  }

  if (mealSlot === "lunch") {
    return "lunch";
  }

  return "dinner";
};

const extractRecipeGroupHints = (recipe: RecipeRecord): MealPlanTemplateGroupHint[] => {
  const hints: MealPlanTemplateGroupHint[] = [];

  const groupId = toGroupHint((recipe as { groupId?: unknown }).groupId);
  if (groupId) {
    hints.push(groupId);
  }

  const groupIdsRaw = (recipe as { groupIds?: unknown }).groupIds;
  if (Array.isArray(groupIdsRaw)) {
    groupIdsRaw.forEach((groupIdRaw) => {
      const groupHint = toGroupHint(groupIdRaw);
      if (groupHint && !hints.includes(groupHint)) {
        hints.push(groupHint);
      }
    });
  }

  return hints;
};

const extractRecipeTagHints = (recipe: RecipeRecord) => {
  const tags: string[] = [];

  const topTag = (recipe as { tag?: unknown }).tag;
  if (typeof topTag === "string") {
    const normalizedTag = normalizeIngredientText(topTag);
    if (normalizedTag) {
      tags.push(normalizedTag);
    }
  }

  const detail = (recipe as { detail?: unknown }).detail;
  if (detail && typeof detail === "object") {
    const detailTags = (detail as { tags?: unknown }).tags;
    if (Array.isArray(detailTags)) {
      detailTags.forEach((tag) => {
        if (typeof tag !== "string") {
          return;
        }

        const normalizedTag = normalizeIngredientText(tag);
        if (normalizedTag) {
          tags.push(normalizedTag);
        }
      });
    }
  }

  return Array.from(new Set(tags)).slice(0, 4);
};

const compareEntries = (
  first: { day: MealPlanDay; mealSlot: MealPlanSlot },
  second: { day: MealPlanDay; mealSlot: MealPlanSlot }
) => {
  const dayDiff = (DAY_INDEX.get(first.day) ?? 0) - (DAY_INDEX.get(second.day) ?? 0);
  if (dayDiff !== 0) {
    return dayDiff;
  }

  return (SLOT_INDEX.get(first.mealSlot) ?? 0) - (SLOT_INDEX.get(second.mealSlot) ?? 0);
};

const toCommunityTemplateName = (title: string) => {
  const cleanedTitle = cleanText(title);
  if (!cleanedTitle) {
    return "Community Weekly Template";
  }

  return cleanedTitle.slice(0, 80);
};

const toCommunityTemplateDescription = (description: string) => {
  const cleanedDescription = cleanText(description);
  if (!cleanedDescription) {
    return "Derived from a recently shared community meal plan.";
  }

  return cleanedDescription.slice(0, 200);
};

export const deriveCommunityMealPlanTemplates = (
  plans: MealPlanRecord[],
  recipesById: Map<string, RecipeRecord>
) => {
  const templates: MealPlanTemplate[] = [];
  const seenSignatures = new Set<string>();

  plans.forEach((plan) => {
    if (!Array.isArray(plan.entries) || plan.entries.length < COMMUNITY_TEMPLATE_MIN_ENTRIES) {
      return;
    }

    const slots = [...plan.entries]
      .sort(compareEntries)
      .slice(0, COMMUNITY_TEMPLATE_SLOT_LIMIT)
      .map((entry) => {
        const recipe = recipesById.get(entry.recipeId);
        const groupHints = recipe ? extractRecipeGroupHints(recipe) : [];
        const groupHint = groupHints[0] ?? fallbackGroupHintForSlot(entry.mealSlot);
        const tagHints = recipe ? extractRecipeTagHints(recipe) : [];

        return {
          day: entry.day,
          mealSlot: entry.mealSlot,
          groupHint,
          tagHints,
        };
      });

    if (slots.length < COMMUNITY_TEMPLATE_MIN_ENTRIES) {
      return;
    }

    const signature = slots
      .map(
        (slot) =>
          `${slot.day}:${slot.mealSlot}:${slot.groupHint}:${slot.tagHints.join(",")}`
      )
      .join("|");
    if (seenSignatures.has(signature)) {
      return;
    }

    seenSignatures.add(signature);
    templates.push({
      id: `community-${plan.id}`,
      name: toCommunityTemplateName(plan.title),
      description: toCommunityTemplateDescription(plan.description),
      source: "community",
      slots,
    });
  });

  return templates.slice(0, COMMUNITY_TEMPLATE_OUTPUT_LIMIT);
};

export const listMealPlanTemplates = async (db: Db) => {
  const publicPlans = await db
    .collection<MealPlanRecord>("meal_plans")
    .find({ visibility: "public" })
    .sort({ createdAt: -1 })
    .limit(COMMUNITY_TEMPLATE_PLAN_LIMIT)
    .toArray();

  const recipeIds = Array.from(
    new Set(
      publicPlans.flatMap((plan) => plan.entries.map((entry) => entry.recipeId))
    )
  );

  const recipes = recipeIds.length
    ? await db
        .collection<RecipeRecord>("recipes")
        .find({ id: { $in: recipeIds } })
        .toArray()
    : [];

  const recipesById = new Map<string, RecipeRecord>();
  recipes.forEach((recipe) => {
    const publicId = (recipe as { id?: unknown }).id;
    if (typeof publicId === "string" && publicId.trim()) {
      recipesById.set(publicId, recipe);
    }
  });

  const communityTemplates = deriveCommunityMealPlanTemplates(publicPlans, recipesById);

  return [...CURATED_MEAL_PLAN_TEMPLATES, ...communityTemplates];
};
