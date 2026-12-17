import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AuthUser, MealPlan, MealPlanTemplate, Recipe } from "../types/recipe";
import MealPlansView from "./MealPlansView";

const buildRecipe = (overrides: Partial<Recipe>): Recipe => ({
  id: "recipe-1",
  name: "Protein Bowl",
  time: "30 min",
  tag: "High Protein",
  image: "https://example.com/recipe.jpg",
  groupId: "lunch",
  detail: {
    subtitle: "",
    summary: "",
    servings: "2 servings",
    tags: ["protein"],
    creator: "Chef",
    photo: "Photo",
    intro: "",
    components: [],
    shopping: [],
    method: [],
    nutrition: { calories: 500, carbs: 40, fat: 20, protein: 40 },
  },
  ...overrides,
});

const defaultUser: AuthUser = {
  id: "user-1",
  email: "chef@example.com",
  displayName: "Chef",
  role: "member",
};

const defaultTemplate: MealPlanTemplate = {
  id: "template-1",
  name: "Weekday Lunch Starter",
  description: "Template description",
  source: "curated",
  slots: [
    {
      day: "monday",
      mealSlot: "lunch",
      groupHint: "lunch",
      tagHints: ["protein"],
    },
  ],
};

const renderMealPlans = (overrides?: {
  currentUser?: AuthUser | null;
  recipes?: Recipe[];
  publicPlans?: MealPlan[];
  myPlans?: MealPlan[];
  templates?: MealPlanTemplate[];
  pantryStaples?: string[];
  onRequireAuth?: () => void;
  onCreatePlan?: (payload: {
    title: string;
    description: string;
    weekStartDate: string;
    entries: Array<{ day: string; mealSlot: string; recipeId: string }>;
  }) => Promise<void>;
  onSavePantryProfile?: (staples: string[]) => Promise<void>;
  onLoadGroceryList?: (planId: string, excludePantry: boolean) => Promise<void>;
  onSuggestPantryStaples?: (query: string) => Promise<string[]>;
}) => {
  const onRequireAuth = overrides?.onRequireAuth ?? vi.fn();
  const onCreatePlan = overrides?.onCreatePlan ?? vi.fn(async () => {});
  const onSavePantryProfile = overrides?.onSavePantryProfile ?? vi.fn(async () => {});
  const onLoadGroceryList = overrides?.onLoadGroceryList ?? vi.fn(async () => {});
  const onSuggestPantryStaples =
    overrides?.onSuggestPantryStaples ?? vi.fn(async () => []);

  render(
    <MealPlansView
      currentUser={
        overrides && "currentUser" in overrides ? overrides.currentUser ?? null : defaultUser
      }
      recipes={overrides?.recipes ?? [buildRecipe({ authorUserId: "user-1" })]}
      publicPlans={overrides?.publicPlans ?? []}
      myPlans={overrides?.myPlans ?? []}
      nextPublicCursor={null}
      nextMyCursor={null}
      isLoading={false}
      isMutating={false}
      error={null}
      onCreatePlan={onCreatePlan}
      onPublishPlan={vi.fn(async () => {})}
      onUnpublishPlan={vi.fn(async () => {})}
      onDeletePlan={vi.fn(async () => {})}
      onLoadMorePublic={vi.fn(async () => {})}
      onLoadMoreMine={vi.fn(async () => {})}
      pantryStaples={overrides?.pantryStaples ?? []}
      pantryUpdatedAt={null}
      isPantryLoading={false}
      isPantrySaving={false}
      pantryError={null}
      onSavePantryProfile={onSavePantryProfile}
      templates={overrides?.templates ?? [defaultTemplate]}
      isTemplatesLoading={false}
      templatesError={null}
      groceryListsByPlanId={{}}
      groceryLoadingByPlanId={{}}
      groceryErrorsByPlanId={{}}
      onLoadGroceryList={onLoadGroceryList}
      onSuggestPantryStaples={onSuggestPantryStaples}
      onRequireAuth={onRequireAuth}
    />
  );

  return {
    onRequireAuth,
    onCreatePlan,
    onSavePantryProfile,
    onLoadGroceryList,
    onSuggestPantryStaples,
  };
};

describe("MealPlansView", () => {
  it("prompts login when unauthenticated", () => {
    const { onRequireAuth } = renderMealPlans({ currentUser: null, recipes: [] });

    fireEvent.click(screen.getByRole("button", { name: "Log in to create" }));

    expect(onRequireAuth).toHaveBeenCalledTimes(1);
  });

  it("creates a plan from owned recipes", () => {
    const onCreatePlan = vi.fn(async () => {});

    renderMealPlans({
      currentUser: defaultUser,
      recipes: [buildRecipe({ id: "recipe-42", authorUserId: "user-1", name: "Chicken Bowl" })],
      templates: [],
      onCreatePlan,
    });

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Weekday Protein" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Prep-friendly meals" },
    });

    fireEvent.change(screen.getByLabelText("Recipe"), {
      target: { value: "recipe-42" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add entry" }));

    fireEvent.click(screen.getByRole("button", { name: "Create meal plan" }));

    expect(onCreatePlan).toHaveBeenCalledTimes(1);
    expect(onCreatePlan).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Weekday Protein",
        description: "Prep-friendly meals",
        entries: [{ day: "monday", mealSlot: "dinner", recipeId: "recipe-42" }],
      })
    );
  });

  it("shows validation message when creating without entries", () => {
    renderMealPlans({ templates: [] });

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "No Entries Plan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create meal plan" }));

    expect(screen.getByText("Add at least one meal entry.")).not.toBeNull();
  });

  it("applies template prefill before create", () => {
    const onCreatePlan = vi.fn(async () => {});

    renderMealPlans({
      onCreatePlan,
      templates: [defaultTemplate],
      recipes: [buildRecipe({ id: "recipe-template", authorUserId: "user-1", groupId: "lunch" })],
    });

    fireEvent.click(screen.getByRole("button", { name: "Use template" }));
    fireEvent.click(screen.getByRole("button", { name: "Create meal plan" }));

    expect(onCreatePlan).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Weekday Lunch Starter",
        entries: [{ day: "monday", mealSlot: "lunch", recipeId: "recipe-template" }],
      })
    );
  });

  it("saves pantry staples", () => {
    const onSavePantryProfile = vi.fn(async () => {});
    renderMealPlans({
      onSavePantryProfile,
      templates: [],
    });

    fireEvent.change(screen.getByPlaceholderText("olive oil"), {
      target: { value: " Olive Oil " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add staple" }));
    fireEvent.click(screen.getByRole("button", { name: "Save pantry staples" }));

    expect(onSavePantryProfile).toHaveBeenCalledWith(["olive oil"]);
  });

  it("shows pantry suggestions and allows quick add from suggestion", async () => {
    const onSuggestPantryStaples = vi.fn(async () => ["olive oil", "garlic powder"]);
    renderMealPlans({
      templates: [],
      onSuggestPantryStaples,
    });

    fireEvent.change(screen.getByPlaceholderText("olive oil"), {
      target: { value: "ol" },
    });

    await waitFor(() => {
      expect(onSuggestPantryStaples).toHaveBeenCalledWith("ol");
    });

    fireEvent.click(await screen.findByRole("button", { name: "olive oil" }));
    fireEvent.click(screen.getByRole("button", { name: "Save pantry staples" }));

    expect(screen.getByText("olive oil")).not.toBeNull();
  });

  it("generates grocery list from a meal plan card", () => {
    const onLoadGroceryList = vi.fn(async () => {});
    renderMealPlans({
      onLoadGroceryList,
      myPlans: [
        {
          id: "plan-1",
          ownerUserId: "user-1",
          ownerDisplayName: "Chef",
          title: "Plan one",
          description: "",
          weekStartDate: "2026-02-09",
          entries: [{ day: "monday", mealSlot: "dinner", recipeId: "recipe-1" }],
          visibility: "private",
          createdAt: "2026-02-09T00:00:00.000Z",
          updatedAt: "2026-02-09T00:00:00.000Z",
          canEdit: true,
        },
      ],
      templates: [],
    });

    fireEvent.click(screen.getByRole("button", { name: "Generate list" }));

    expect(onLoadGroceryList).toHaveBeenCalledWith("plan-1", true);
  });
});
