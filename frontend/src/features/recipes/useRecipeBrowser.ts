import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { healthAppApi } from "../../api/healthAppApi";
import type {
  Category,
  IngredientSuggestion,
  NutritionCalculationResponse,
  Recipe,
  RecipeCommunitySummary,
  RecipeDataResponse,
  RecipeFilter,
  RecipeGroup,
  RecipeGroupMeta,
  RecipeGroupId,
} from "../../types/recipe";
import {
  buildRecipeDetailFromDraft,
  buildRecipeImageUrl,
  getSearchMatches,
  normalizeSearchText,
  scaleNutrition,
  type RecipeDraft,
} from "../../utils/recipe";
import {
  buildAvailableTags,
  buildHeaderTags,
  buildRecipeGroups,
  filterRecipesByActiveFilter,
} from "./filtering";

const scrollToTop = () => {
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
};

export const useRecipeBrowser = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [groups, setGroups] = useState<RecipeGroupMeta[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [activeFilter, setActiveFilter] = useState<RecipeFilter | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddingRecipe, setIsAddingRecipe] = useState(false);
  const [activeTab, setActiveTab] = useState<"components" | "shopping" | "nutrition">(
    "components"
  );
  const [servingsInput, setServingsInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastViewedRecipe, setLastViewedRecipe] = useState<Recipe | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchPanelRef = useRef<HTMLDivElement | null>(null);
  const searchToggleRef = useRef<HTMLButtonElement | null>(null);

  const applyRecipeSummary = useCallback((recipeId: string, summary: RecipeCommunitySummary) => {
    setRecipes((previous) =>
      previous.map((recipe) =>
        recipe.id === recipeId
          ? {
              ...recipe,
              ratingAverage: summary.ratingAverage,
              ratingCount: summary.ratingCount,
              commentCount: summary.commentCount,
            }
          : recipe
      )
    );
    setSelectedRecipe((previous) =>
      previous && previous.id === recipeId
        ? {
            ...previous,
            ratingAverage: summary.ratingAverage,
            ratingCount: summary.ratingCount,
            commentCount: summary.commentCount,
          }
        : previous
    );
  }, []);

  const loadRecipes = useCallback(async () => {
    const data = await healthAppApi.getRecipeData();

    setCategories(data.categories ?? []);
    setGroups(data.groups ?? []);
    setRecipes(data.recipes ?? []);

    setSelectedRecipe((previous) => {
      if (!previous) {
        return null;
      }
      return data.recipes.find((recipe) => recipe.id === previous.id) ?? null;
    });
  }, []);

  useEffect(() => {
    if (selectedRecipe) {
      setLastViewedRecipe(selectedRecipe);
    }
  }, [selectedRecipe]);

  useEffect(() => {
    setServingsInput("");
  }, [selectedRecipe]);

  useEffect(() => {
    if (isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isSearchOpen]);

  useEffect(() => {
    if (!isSearchOpen || typeof document === "undefined") {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }

      const panel = searchPanelRef.current;
      const toggle = searchToggleRef.current;

      if (panel?.contains(target) || toggle?.contains(target)) {
        return;
      }

      setIsSearchOpen(false);
      setSearchQuery("");
    };

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isSearchOpen]);

  const recipeGroups = useMemo<RecipeGroup[]>(() => {
    return buildRecipeGroups(groups, recipes);
  }, [groups, recipes]);

  const normalizedSearchQuery = useMemo(
    () => normalizeSearchText(searchQuery),
    [searchQuery]
  );

  const searchMatches = useMemo(
    () => getSearchMatches(recipes, normalizedSearchQuery),
    [recipes, normalizedSearchQuery]
  );

  const searchSuggestions = useMemo(() => searchMatches.slice(0, 5), [searchMatches]);

  const availableTags = useMemo(() => buildAvailableTags(recipes), [recipes]);

  const filteredRecipes = useMemo(() => {
    return filterRecipesByActiveFilter(recipes, activeFilter);
  }, [activeFilter, recipes]);

  const detail = selectedRecipe?.detail ?? null;
  const headerTags = useMemo(() => buildHeaderTags(selectedRecipe, detail), [detail, selectedRecipe]);

  const parsedServingsInput = useMemo(() => {
    if (!servingsInput.trim()) {
      return null;
    }

    const parsed = Number.parseInt(servingsInput, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }, [servingsInput]);

  const nutritionTotals = detail?.nutrition ?? null;
  const nutritionPerServing = useMemo(() => {
    if (!nutritionTotals || !parsedServingsInput || parsedServingsInput <= 1) {
      return null;
    }

    return scaleNutrition(nutritionTotals, 1 / parsedServingsInput);
  }, [nutritionTotals, parsedServingsInput]);

  const hasSplitServings = Boolean(parsedServingsInput && parsedServingsInput > 1);
  const displayedNutrition = hasSplitServings
    ? nutritionPerServing ?? detail?.nutrition ?? null
    : nutritionTotals ?? detail?.nutrition ?? null;

  const handleSelectRecipe = useCallback((recipe: Recipe) => {
    setSelectedRecipe(recipe);
    setActiveTab("components");
    setActiveFilter(null);
    scrollToTop();
  }, []);

  const handleBrowseCategory = useCallback((category: Category) => {
    setActiveFilter({
      kind: "category",
      value: category.name,
      label: category.name,
    });
    scrollToTop();
  }, []);

  const handleSeeAll = useCallback((group: RecipeGroupMeta) => {
    setActiveFilter({
      kind: "tag",
      value: group.id,
      label: group.title,
      description: group.description,
    });
    scrollToTop();
  }, []);

  const handleSelectTag = useCallback((tag: string) => {
    setSelectedRecipe(null);
    setActiveFilter({
      kind: "recipeTag",
      value: tag,
      label: tag,
    });
    scrollToTop();
  }, []);

  const handleClearFilter = useCallback(() => {
    if (activeFilter?.kind === "recipeTag" && lastViewedRecipe) {
      setSelectedRecipe(lastViewedRecipe);
      setActiveFilter(null);
      scrollToTop();
      return;
    }

    setActiveFilter(null);
    scrollToTop();
  }, [activeFilter?.kind, lastViewedRecipe]);

  const resetRecipeView = useCallback(() => {
    setSelectedRecipe(null);
    setActiveFilter(null);
    setIsAddingRecipe(false);
    setIsSearchOpen(false);
    setSearchQuery("");
    scrollToTop();
  }, []);

  const handleBack = useCallback(() => {
    setSelectedRecipe(null);
    scrollToTop();
  }, []);

  const handleToggleSearch = useCallback(() => {
    setIsSearchOpen((previous) => !previous);
    if (isSearchOpen) {
      setSearchQuery("");
    }
  }, [isSearchOpen]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery("");
    searchInputRef.current?.focus();
  }, []);

  const handleSearchSelect = useCallback(
    (recipe: Recipe) => {
      setIsSearchOpen(false);
      setSearchQuery("");
      handleSelectRecipe(recipe);
    },
    [handleSelectRecipe]
  );

  const handleSearchSeeAll = useCallback(() => {
    if (!normalizedSearchQuery) {
      return;
    }

    const trimmedQuery = searchQuery.trim();
    setSelectedRecipe(null);
    setActiveFilter({
      kind: "search",
      value: trimmedQuery || normalizedSearchQuery,
      label: trimmedQuery ? `Results for "${trimmedQuery}"` : "Search results",
      description: trimmedQuery
        ? `Recipes matching "${trimmedQuery}".`
        : "Recipes matching your search.",
    });
    setIsSearchOpen(false);
    setSearchQuery("");
    scrollToTop();
  }, [normalizedSearchQuery, searchQuery]);

  const handleSuggestIngredients = useCallback(
    async (query: string): Promise<IngredientSuggestion[]> => {
      const payload = await healthAppApi.suggestIngredients(query, "10");
      return payload.suggestions ?? [];
    },
    []
  );

  const calculateRecipeNutrition = useCallback(async (draft: RecipeDraft) => {
    const nutritionPayload: NutritionCalculationResponse = await healthAppApi.calculateNutrition({
      ingredients: draft.ingredients.map((ingredient) => ({
        fdcId: ingredient.fdcId,
        name: ingredient.name,
        amount: ingredient.amount,
        unit: ingredient.unit,
      })),
    });

    if (nutritionPayload.unmatchedCount > 0) {
      const unmatchedPreview = nutritionPayload.unmatchedIngredients
        .slice(0, 3)
        .map((item) => item.inputName ?? `ingredient ${item.index + 1}`)
        .join(", ");
      const suffix =
        nutritionPayload.unmatchedCount > 3
          ? ` and ${nutritionPayload.unmatchedCount - 3} more`
          : "";
      throw new Error(
        `Could not match ${nutritionPayload.unmatchedCount} ingredient(s): ${unmatchedPreview}${suffix}. Select a USDA suggestion for each ingredient to calculate macros.`
      );
    }

    return nutritionPayload.totals;
  }, []);

  const handleCreateRecipe = useCallback(async (draft: RecipeDraft, isAuthenticated: boolean) => {
    if (!isAuthenticated) {
      throw new Error("Log in to create recipes.");
    }

    const normalizedTags = Array.from(
      new Set(draft.tags.map((tag) => tag.trim()).filter(Boolean))
    );
    const selectedGroups: RecipeGroupId[] = draft.categories.length
      ? draft.categories
      : ["breakfast"];
    const primaryGroup = selectedGroups[0];
    const nutritionTotals = await calculateRecipeNutrition(draft);
    const detail = buildRecipeDetailFromDraft(
      {
        ...draft,
        tags: normalizedTags,
      },
      nutritionTotals
    );
    const image = buildRecipeImageUrl(draft.name);
    const recipeTag = normalizedTags[0] ?? "Custom";

    const payload = {
      name: draft.name.trim(),
      time: "30 min",
      tag: recipeTag,
      image,
      category: primaryGroup,
      groupId: primaryGroup,
      groupIds: selectedGroups.length > 1 ? selectedGroups : undefined,
      detail,
    };

    const savedRecipe = await healthAppApi.createRecipe(payload);

    setRecipes((previous) => [...previous, savedRecipe]);
    setSelectedRecipe(savedRecipe);
    setActiveTab("components");
    setIsAddingRecipe(false);
    scrollToTop();
  }, [calculateRecipeNutrition]);

  return {
    categories,
    groups,
    recipes,
    setRecipes,
    selectedRecipe,
    setSelectedRecipe,
    activeFilter,
    setActiveFilter,
    isSearchOpen,
    setIsSearchOpen,
    searchQuery,
    setSearchQuery,
    isAddingRecipe,
    setIsAddingRecipe,
    activeTab,
    setActiveTab,
    servingsInput,
    setServingsInput,
    isLoading,
    setIsLoading,
    error,
    setError,
    lastViewedRecipe,
    searchInputRef,
    searchPanelRef,
    searchToggleRef,
    applyRecipeSummary,
    loadRecipes,
    recipeGroups,
    normalizedSearchQuery,
    searchMatches,
    searchSuggestions,
    availableTags,
    filteredRecipes,
    detail,
    headerTags,
    hasSplitServings,
    displayedNutrition,
    handleSelectRecipe,
    handleBrowseCategory,
    handleSeeAll,
    handleSelectTag,
    handleClearFilter,
    resetRecipeView,
    handleBack,
    handleToggleSearch,
    handleClearSearch,
    handleSearchSelect,
    handleSearchSeeAll,
    handleSuggestIngredients,
    handleCreateRecipe,
  };
};
