import type {
  MealPlanEntry,
  MealPlanTemplate,
  MealPlanTemplateGroupHint,
  Recipe,
  TemplatePrefillResult,
} from "../../types/recipe";

const normalizeTag = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const recipeMatchesGroup = (recipe: Recipe, groupHint: MealPlanTemplateGroupHint) => {
  if (recipe.groupId === groupHint) {
    return true;
  }

  return Array.isArray(recipe.groupIds) && recipe.groupIds.includes(groupHint);
};

const buildRecipeTags = (recipe: Recipe) => {
  const values: string[] = [];

  if (typeof recipe.tag === "string") {
    const normalized = normalizeTag(recipe.tag);
    if (normalized) {
      values.push(normalized);
    }
  }

  recipe.detail.tags.forEach((tag) => {
    const normalized = normalizeTag(tag);
    if (normalized) {
      values.push(normalized);
    }
  });

  return new Set(values);
};

const scoreRecipeCandidate = (
  recipe: Recipe,
  slotTagHints: string[],
  recipeTags: Set<string>
) => {
  const normalizedHints = slotTagHints
    .map((hint) => normalizeTag(hint))
    .filter((hint) => hint.length > 0);
  const overlapCount = normalizedHints.reduce(
    (count, hint) => (recipeTags.has(hint) ? count + 1 : count),
    0
  );

  const ratingScore = (recipe.ratingAverage ?? 0) * 10;
  const commentScore = Math.min(recipe.commentCount ?? 0, 40);

  return overlapCount * 100 + ratingScore + commentScore;
};

const selectRecipeForSlot = (
  slot: MealPlanTemplate["slots"][number],
  recipes: Recipe[],
  usedRecipeIds: Set<string>
) => {
  const candidates = recipes.filter(
    (recipe) => !usedRecipeIds.has(recipe.id) && recipeMatchesGroup(recipe, slot.groupHint)
  );

  if (candidates.length === 0) {
    return null;
  }

  const scoredCandidates = candidates.map((recipe) => ({
    recipe,
    score: scoreRecipeCandidate(recipe, slot.tagHints, buildRecipeTags(recipe)),
  }));

  scoredCandidates.sort((first, second) => {
    if (first.score !== second.score) {
      return second.score - first.score;
    }

    return first.recipe.name.localeCompare(second.recipe.name);
  });

  return scoredCandidates[0]?.recipe ?? null;
};

export const buildTemplatePrefill = (
  template: MealPlanTemplate,
  recipes: Recipe[]
): TemplatePrefillResult => {
  const usedRecipeIds = new Set<string>();
  const entries: MealPlanEntry[] = [];
  const missingSlots: MealPlanTemplate["slots"] = [];

  template.slots.forEach((slot) => {
    const matchedRecipe = selectRecipeForSlot(slot, recipes, usedRecipeIds);
    if (!matchedRecipe) {
      missingSlots.push(slot);
      return;
    }

    usedRecipeIds.add(matchedRecipe.id);
    entries.push({
      day: slot.day,
      mealSlot: slot.mealSlot,
      recipeId: matchedRecipe.id,
    });
  });

  return {
    entries,
    missingSlots,
  };
};
