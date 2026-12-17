export type Category = {
  name: string;
  count: number;
  tone: string;
  images: string[];
};

export type RecipeGroupId = "breakfast" | "lunch" | "dinner";

export type IngredientItem = {
  name: string;
  amount: string;
  note?: string;
  tags?: string[];
};

export type IngredientSection = {
  title: string;
  items: IngredientItem[];
};

export type ShoppingItem = {
  name: string;
  amount: string;
};

export type ShoppingSection = {
  title: string;
  items: ShoppingItem[];
};

export type MethodStep = {
  title: string;
  body: string;
};

export type NutritionFacts = {
  calories: number;
  carbs: number;
  fat: number;
  protein: number;
};

export type RecipeDetail = {
  subtitle: string;
  summary: string;
  servings: string;
  tags: string[];
  creator: string;
  photo: string;
  intro: string;
  components: IngredientSection[];
  shopping: ShoppingSection[];
  method: MethodStep[];
  nutrition: NutritionFacts;
};

export type RecipeCommunitySummary = {
  ratingAverage: number | null;
  ratingCount: number;
  commentCount: number;
};

export type Recipe = {
  id: string;
  name: string;
  time: string;
  tag: string;
  image: string;
  category?: string;
  groupId: RecipeGroupId;
  groupIds?: RecipeGroupId[];
  detail: RecipeDetail;
  authorUserId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  ratingAverage?: number | null;
  ratingCount?: number;
  commentCount?: number;
};

export type SearchMatch = {
  recipe: Recipe;
  normalizedName: string;
  matchIndex: number;
  startsWith: boolean;
};

export type RecipeGroupMeta = {
  id: RecipeGroupId;
  title: string;
  description: string;
};

export type RecipeGroup = RecipeGroupMeta & {
  recipes: Recipe[];
};

export type RecipeDataResponse = {
  categories: Category[];
  groups: RecipeGroupMeta[];
  recipes: Recipe[];
};

export type CreateRecipePayload = {
  name: string;
  time: string;
  tag: string;
  image: string;
  category?: RecipeGroupId;
  groupId: RecipeGroupId;
  groupIds?: RecipeGroupId[];
  detail: RecipeDetail;
};

export type IngredientSuggestion = {
  fdcId: number;
  name: string;
  nutrientsPer100g: {
    caloriesKcal: number | null;
    carbsG: number | null;
    fatG: number | null;
    proteinG: number | null;
  };
};

export type IngredientSuggestResponse = {
  query: string;
  suggestions: IngredientSuggestion[];
};

export type NutritionCalculationResponse = {
  totals: NutritionFacts;
  ingredientBreakdown: Array<{
    index: number;
    inputName: string | null;
    inputFdcId: number | null;
    unit: string;
    amount: number;
    grams: number | null;
    matchedIngredient: { fdcId: number; name: string } | null;
    nutrition: NutritionFacts | null;
    status: "matched" | "unmatched";
    reason: string | null;
  }>;
  unmatchedCount: number;
  unmatchedIngredients: Array<{
    index: number;
    inputName: string | null;
    inputFdcId: number | null;
    unit: string;
    amount: number;
    grams: number | null;
    matchedIngredient: { fdcId: number; name: string } | null;
    nutrition: NutritionFacts | null;
    status: "matched" | "unmatched";
    reason: string | null;
  }>;
};

export type RecipeFilter =
  | {
      kind: "category";
      value: string;
      label: string;
      description?: string;
    }
  | {
      kind: "tag";
      value: string;
      label: string;
      description?: string;
    }
  | {
      kind: "recipeTag";
      value: string;
      label: string;
      description?: string;
    }
  | {
      kind: "search";
      value: string;
      label: string;
      description?: string;
    };

export type AuthRole = "member" | "admin";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: AuthRole;
};

export type AuthSessionResponse = {
  user: AuthUser | null;
};

export type AuthMutationResponse = {
  user: AuthUser;
};

export type RecipeReview = {
  id: string;
  recipeId: string;
  userId: string;
  userDisplayName: string;
  rating: number;
  body: string;
  isHidden: boolean;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canModerate: boolean;
};

export type RecipeReviewsResponse = {
  summary: RecipeCommunitySummary;
  reviews: RecipeReview[];
  userReview: RecipeReview | null;
};

export type RecipeReviewMutationResponse = {
  review: RecipeReview;
  summary: RecipeCommunitySummary;
};

export type RecipeCommentReply = {
  id: string;
  recipeId: string;
  userId: string;
  userDisplayName: string;
  body: string;
  parentCommentId: string | null;
  depth: 0 | 1;
  isHidden: boolean;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canModerate: boolean;
};

export type RecipeComment = RecipeCommentReply & {
  replies: RecipeCommentReply[];
};

export type RecipeCommentsResponse = {
  comments: RecipeComment[];
  nextCursor: string | null;
};

export type RecipeCommentMutationResponse = {
  comment?: RecipeComment;
  reply?: RecipeCommentReply;
};

export type MealPlanDay =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type MealPlanSlot = "breakfast" | "lunch" | "dinner" | "snack";

export type MealPlanEntry = {
  day: MealPlanDay;
  mealSlot: MealPlanSlot;
  recipeId: string;
};

export type MealPlanVisibility = "public" | "private";

export type MealPlan = {
  id: string;
  ownerUserId: string;
  ownerDisplayName: string;
  title: string;
  description: string;
  weekStartDate: string;
  entries: MealPlanEntry[];
  visibility: MealPlanVisibility;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
};

export type MealPlanResponse = {
  plan: MealPlan;
};

export type MealPlanListResponse = {
  plans: MealPlan[];
  nextCursor: string | null;
};

export type PantryProfile = {
  staples: string[];
  updatedAt: string | null;
};

export type PantryProfileResponse = {
  pantryProfile: PantryProfile;
};

export type MealPlanGroceryListItem = {
  name: string;
  amount: string;
  unit: string | null;
  quantity: number | null;
  sourceCount: number;
};

export type MealPlanGroceryListSection = {
  title: string;
  items: MealPlanGroceryListItem[];
};

export type MealPlanGroceryListSummary = {
  totalSections: number;
  totalItems: number;
  totalSourceItems: number;
  excludedPantryItemCount: number;
};

export type MealPlanGroceryList = {
  planId: string;
  sections: MealPlanGroceryListSection[];
  excludedPantryItems: string[];
  summary: MealPlanGroceryListSummary;
};

export type MealPlanTemplateSource = "curated" | "community";
export type MealPlanTemplateGroupHint = "breakfast" | "lunch" | "dinner";

export type MealPlanTemplateSlot = {
  day: MealPlanDay;
  mealSlot: MealPlanSlot;
  groupHint: MealPlanTemplateGroupHint;
  tagHints: string[];
};

export type MealPlanTemplate = {
  id: string;
  name: string;
  description: string;
  source: MealPlanTemplateSource;
  slots: MealPlanTemplateSlot[];
};

export type MealPlanTemplatesResponse = {
  templates: MealPlanTemplate[];
};

export type TemplatePrefillResult = {
  entries: MealPlanEntry[];
  missingSlots: MealPlanTemplateSlot[];
};
