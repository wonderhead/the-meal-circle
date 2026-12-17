import { fetchJson } from "./fetchJson";
import type {
  AuthMutationResponse,
  AuthSessionResponse,
  CreateRecipePayload,
  IngredientSuggestResponse,
  MealPlan,
  MealPlanGroceryList,
  MealPlanListResponse,
  MealPlanResponse,
  MealPlanTemplatesResponse,
  NutritionCalculationResponse,
  PantryProfileResponse,
  Recipe,
  RecipeCommentMutationResponse,
  RecipeCommentsResponse,
  RecipeDataResponse,
  RecipeReviewsResponse,
} from "../types/recipe";

const COMMUNITY_PAGE_LIMIT = "10";
const MEAL_PLAN_PAGE_LIMIT = "10";

export const healthAppApi = {
  getRecipeData: () => fetchJson<RecipeDataResponse>("/api/recipe-data"),

  getSession: () => fetchJson<AuthSessionResponse>("/api/auth/me"),

  login: (payload: { email: string; password: string }) =>
    fetchJson<AuthMutationResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  register: (payload: { email: string; password: string; displayName: string }) =>
    fetchJson<AuthMutationResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () =>
    fetchJson<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
    }),

  suggestIngredients: (query: string, limit = "10") => {
    const searchParams = new URLSearchParams({ q: query, limit });
    return fetchJson<IngredientSuggestResponse>(
      `/api/ingredients/suggest?${searchParams.toString()}`
    );
  },

  calculateNutrition: (payload: {
    ingredients: Array<{
      fdcId?: number;
      name?: string;
      amount: number;
      unit: string;
    }>;
  }) =>
    fetchJson<NutritionCalculationResponse>("/api/nutrition/calculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createRecipe: (payload: CreateRecipePayload) =>
    fetchJson<Recipe>("/api/recipes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getRecipeReviews: (recipeId: string, sort: "top" | "newest") => {
    const searchParams = new URLSearchParams({ sort, limit: COMMUNITY_PAGE_LIMIT });
    return fetchJson<RecipeReviewsResponse>(
      `/api/recipes/${encodeURIComponent(recipeId)}/reviews?${searchParams.toString()}`
    );
  },

  getRecipeComments: (
    recipeId: string,
    sort: "top" | "newest",
    cursor?: string
  ) => {
    const searchParams = new URLSearchParams({ sort, limit: COMMUNITY_PAGE_LIMIT });
    if (cursor) {
      searchParams.set("cursor", cursor);
    }
    return fetchJson<RecipeCommentsResponse>(
      `/api/recipes/${encodeURIComponent(recipeId)}/comments?${searchParams.toString()}`
    );
  },

  upsertRecipeReview: (recipeId: string, payload: { rating: number; body: string }) =>
    fetchJson<{ summary: { ratingAverage: number | null; ratingCount: number; commentCount: number } }>(
      `/api/recipes/${encodeURIComponent(recipeId)}/review`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    ),

  deleteRecipeReview: (recipeId: string) =>
    fetchJson<{ ok: boolean }>(`/api/recipes/${encodeURIComponent(recipeId)}/review`, {
      method: "DELETE",
    }),

  createRecipeComment: (recipeId: string, body: string) =>
    fetchJson<RecipeCommentMutationResponse>(
      `/api/recipes/${encodeURIComponent(recipeId)}/comments`,
      {
        method: "POST",
        body: JSON.stringify({ body }),
      }
    ),

  createCommentReply: (commentId: string, body: string) =>
    fetchJson<RecipeCommentMutationResponse>(
      `/api/comments/${encodeURIComponent(commentId)}/replies`,
      {
        method: "POST",
        body: JSON.stringify({ body }),
      }
    ),

  updateComment: (commentId: string, body: string) =>
    fetchJson<RecipeCommentMutationResponse>(`/api/comments/${encodeURIComponent(commentId)}`, {
      method: "PATCH",
      body: JSON.stringify({ body }),
    }),

  deleteComment: (commentId: string) =>
    fetchJson<{ ok: boolean }>(`/api/comments/${encodeURIComponent(commentId)}`, {
      method: "DELETE",
    }),

  toggleCommentHidden: (commentId: string, hidden: boolean) =>
    fetchJson<{ ok: boolean }>(
      `/api/moderation/comments/${encodeURIComponent(commentId)}/hide`,
      {
        method: "POST",
        body: JSON.stringify({ hidden }),
      }
    ),

  toggleReviewHidden: (reviewId: string, hidden: boolean) =>
    fetchJson<{ ok: boolean }>(
      `/api/moderation/reviews/${encodeURIComponent(reviewId)}/hide`,
      {
        method: "POST",
        body: JSON.stringify({ hidden }),
      }
    ),

  createMealPlan: (payload: {
    title: string;
    description: string;
    weekStartDate: string;
    entries: MealPlan["entries"];
  }) =>
    fetchJson<MealPlanResponse>("/api/meal-plans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listPublicMealPlans: (cursor?: string) => {
    const searchParams = new URLSearchParams({ visibility: "public", limit: MEAL_PLAN_PAGE_LIMIT });
    if (cursor) {
      searchParams.set("cursor", cursor);
    }
    return fetchJson<MealPlanListResponse>(`/api/meal-plans?${searchParams.toString()}`);
  },

  listMyMealPlans: (cursor?: string) => {
    const searchParams = new URLSearchParams({ scope: "mine", limit: MEAL_PLAN_PAGE_LIMIT });
    if (cursor) {
      searchParams.set("cursor", cursor);
    }
    return fetchJson<MealPlanListResponse>(`/api/meal-plans?${searchParams.toString()}`);
  },

  getPantryProfile: () => fetchJson<PantryProfileResponse>("/api/pantry-profile"),

  updatePantryProfile: (payload: { staples: string[] }) =>
    fetchJson<PantryProfileResponse>("/api/pantry-profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getMealPlanGroceryList: (planId: string, excludePantry: boolean) => {
    const searchParams = new URLSearchParams({
      excludePantry: excludePantry ? "true" : "false",
    });
    return fetchJson<MealPlanGroceryList>(
      `/api/meal-plans/${encodeURIComponent(planId)}/grocery-list?${searchParams.toString()}`
    );
  },

  listMealPlanTemplates: () =>
    fetchJson<MealPlanTemplatesResponse>("/api/meal-plan-templates"),

  publishMealPlan: (planId: string) =>
    fetchJson<MealPlanResponse>(`/api/meal-plans/${encodeURIComponent(planId)}/publish`, {
      method: "POST",
    }),

  unpublishMealPlan: (planId: string) =>
    fetchJson<MealPlanResponse>(`/api/meal-plans/${encodeURIComponent(planId)}/unpublish`, {
      method: "POST",
    }),

  deleteMealPlan: (planId: string) =>
    fetchJson<{ ok: boolean }>(`/api/meal-plans/${encodeURIComponent(planId)}`, {
      method: "DELETE",
    }),
};
