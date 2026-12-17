import type {
  Recipe,
  RecipeDetail,
  RecipeFilter,
  RecipeGroup,
  RecipeGroupMeta,
} from "../../types/recipe";
import { normalizeKey, normalizeSearchText, getSearchMatches } from "../../utils/recipe";

const CURATED_ADD_RECIPE_TAGS = [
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
] as const;

const CURATED_ADD_RECIPE_TAGS_BY_KEY = new Map(
  CURATED_ADD_RECIPE_TAGS.map((tag) => [normalizeKey(tag), tag] as const)
);

export const buildRecipeGroups = (
  groups: RecipeGroupMeta[],
  recipes: Recipe[]
): RecipeGroup[] => {
  return groups.map((group) => ({
    ...group,
    recipes: recipes.filter(
      (recipe) => recipe.groupId === group.id || recipe.groupIds?.includes(group.id)
    ),
  }));
};

export const buildAvailableTags = (_recipes: Recipe[]) => [...CURATED_ADD_RECIPE_TAGS];

export const filterRecipesByActiveFilter = (
  recipes: Recipe[],
  activeFilter: RecipeFilter | null
) => {
  if (!activeFilter) {
    return [];
  }

  if (activeFilter.kind === "search") {
    return getSearchMatches(recipes, normalizeSearchText(activeFilter.value));
  }

  if (activeFilter.kind === "recipeTag") {
    const tagKey = normalizeKey(activeFilter.value);
    return recipes.filter((recipe) => {
      const tags = [recipe.tag, ...(recipe.detail?.tags ?? [])];
      return tags.some((tag) => normalizeKey(tag) === tagKey);
    });
  }

  const filterValue = normalizeKey(activeFilter.value);

  return recipes.filter((recipe) => {
    if (activeFilter.kind === "category") {
      const recipeCategory = normalizeKey(recipe.category ?? recipe.groupId ?? "");
      if (recipeCategory === filterValue) {
        return true;
      }

      if (recipe.groupIds) {
        return recipe.groupIds.some((groupId) => normalizeKey(groupId) === filterValue);
      }

      return false;
    }

    if (recipe.groupId === filterValue) {
      return true;
    }

    if (recipe.groupIds) {
      return recipe.groupIds.some((groupId) => normalizeKey(groupId) === filterValue);
    }

    return false;
  });
};

export const buildHeaderTags = (selectedRecipe: Recipe | null, detail: RecipeDetail | null) => {
  if (!selectedRecipe || !detail) {
    return [];
  }

  const tagMap = new Map<string, string>();
  [selectedRecipe.tag, ...detail.tags]
    .map((tag) => tag.trim())
    .filter(Boolean)
    .forEach((tag) => {
      const key = normalizeKey(tag);
      if (!key || tagMap.has(key) || !CURATED_ADD_RECIPE_TAGS_BY_KEY.has(key)) {
        return;
      }
      tagMap.set(key, tag);
    });

  return Array.from(tagMap.values());
};
