import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMealPlans } from "./useMealPlans";

const apiMock = vi.hoisted(() => ({
  listPublicMealPlans: vi.fn(),
  listMyMealPlans: vi.fn(),
  createMealPlan: vi.fn(),
  publishMealPlan: vi.fn(),
  unpublishMealPlan: vi.fn(),
  deleteMealPlan: vi.fn(),
  getPantryProfile: vi.fn(),
  updatePantryProfile: vi.fn(),
  listMealPlanTemplates: vi.fn(),
  getMealPlanGroceryList: vi.fn(),
  suggestIngredients: vi.fn(),
}));

vi.mock("../../api/healthAppApi", () => ({
  healthAppApi: apiMock,
}));

const defaultUser = {
  id: "u1",
  email: "chef@example.com",
  displayName: "Chef",
  role: "member" as const,
};

describe("useMealPlans", () => {
  beforeEach(() => {
    Object.values(apiMock).forEach((fn) => fn.mockReset());

    apiMock.listPublicMealPlans.mockResolvedValue({ plans: [], nextCursor: null });
    apiMock.listMyMealPlans.mockResolvedValue({ plans: [], nextCursor: null });
    apiMock.createMealPlan.mockResolvedValue({ plan: {} });
    apiMock.publishMealPlan.mockResolvedValue({ plan: {} });
    apiMock.unpublishMealPlan.mockResolvedValue({ plan: {} });
    apiMock.deleteMealPlan.mockResolvedValue({ ok: true });
    apiMock.getPantryProfile.mockResolvedValue({
      pantryProfile: { staples: ["olive oil"], updatedAt: "2026-02-09T00:00:00.000Z" },
    });
    apiMock.updatePantryProfile.mockResolvedValue({
      pantryProfile: { staples: ["olive oil"], updatedAt: "2026-02-09T00:00:00.000Z" },
    });
    apiMock.listMealPlanTemplates.mockResolvedValue({ templates: [] });
    apiMock.getMealPlanGroceryList.mockResolvedValue({
      planId: "plan-1",
      sections: [],
      excludedPantryItems: [],
      summary: {
        totalSections: 0,
        totalItems: 0,
        totalSourceItems: 0,
        excludedPantryItemCount: 0,
      },
    });
    apiMock.suggestIngredients.mockResolvedValue({
      query: "",
      suggestions: [{ fdcId: 1, name: "Olive Oil", nutrientsPer100g: {} }],
    });
  });

  it("loads public plans and templates in plans view", async () => {
    renderHook(() =>
      useMealPlans({
        authUser: null,
        view: "plans",
        onRequireAuth: vi.fn(),
      })
    );

    await waitFor(() => {
      expect(apiMock.listPublicMealPlans).toHaveBeenCalledTimes(1);
    });

    expect(apiMock.listMyMealPlans).not.toHaveBeenCalled();
    expect(apiMock.listMealPlanTemplates).toHaveBeenCalledTimes(1);
    expect(apiMock.getPantryProfile).not.toHaveBeenCalled();
  });

  it("requires auth to create a plan", async () => {
    const requireAuth = vi.fn();

    const { result } = renderHook(() =>
      useMealPlans({
        authUser: null,
        view: "recipes",
        onRequireAuth: requireAuth,
      })
    );

    await expect(
      act(async () => {
        await result.current.handleCreateMealPlan({
          title: "Plan",
          description: "Desc",
          weekStartDate: "2026-02-09",
          entries: [
            {
              day: "monday",
              mealSlot: "dinner",
              recipeId: "recipe-1",
            },
          ],
        });
      })
    ).rejects.toThrow("Log in to create meal plans.");

    expect(requireAuth).toHaveBeenCalledTimes(1);
    expect(apiMock.createMealPlan).not.toHaveBeenCalled();
  });

  it("stores mutation errors", async () => {
    apiMock.publishMealPlan.mockRejectedValueOnce(new Error("Publish failed"));

    const { result } = renderHook(() =>
      useMealPlans({
        authUser: defaultUser,
        view: "recipes",
        onRequireAuth: vi.fn(),
      })
    );

    let errorMessage = "";
    await act(async () => {
      try {
        await result.current.handlePublishMealPlan("plan-1");
      } catch (error) {
        errorMessage = error instanceof Error ? error.message : String(error);
      }
    });

    expect(errorMessage).toBe("Publish failed");

    await waitFor(() => {
      expect(result.current.plansError).toBe("Publish failed");
    });
  });

  it("saves pantry staples for authenticated users", async () => {
    const { result } = renderHook(() =>
      useMealPlans({
        authUser: defaultUser,
        view: "recipes",
        onRequireAuth: vi.fn(),
      })
    );

    await act(async () => {
      await result.current.savePantryProfile(["olive oil", "salt"]);
    });

    expect(apiMock.updatePantryProfile).toHaveBeenCalledWith({
      staples: ["olive oil", "salt"],
    });
    expect(result.current.pantryStaples).toEqual(["olive oil"]);
  });

  it("loads grocery lists by plan id", async () => {
    const { result } = renderHook(() =>
      useMealPlans({
        authUser: defaultUser,
        view: "recipes",
        onRequireAuth: vi.fn(),
      })
    );

    await act(async () => {
      await result.current.handleLoadMealPlanGroceryList("plan-1", true);
    });

    expect(apiMock.getMealPlanGroceryList).toHaveBeenCalledWith("plan-1", true);
    expect(result.current.groceryListsByPlanId["plan-1"]).toMatchObject({
      planId: "plan-1",
    });
  });

  it("maps pantry text suggestions from ingredient suggestions", async () => {
    const { result } = renderHook(() =>
      useMealPlans({
        authUser: defaultUser,
        view: "recipes",
        onRequireAuth: vi.fn(),
      })
    );

    let suggestions: string[] = [];
    await act(async () => {
      suggestions = await result.current.suggestPantryStaples("ol");
    });

    expect(apiMock.suggestIngredients).toHaveBeenCalledWith("ol", "8");
    expect(suggestions).toEqual(["Olive Oil"]);
  });
});
