import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { healthAppApi } from "./healthAppApi";
import { API_BASE } from "./fetchJson";

type MockResponsePayload = Record<string, unknown>;

const createResponse = (payload: MockResponsePayload): Response => {
  return {
    ok: true,
    json: async () => payload,
  } as Response;
};

describe("healthAppApi", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds review query endpoint", async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue(
      createResponse({
        summary: { ratingAverage: null, ratingCount: 0, commentCount: 0 },
        reviews: [],
        userReview: null,
      })
    );

    await healthAppApi.getRecipeReviews("recipe 123", "newest");

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/api/recipes/recipe%20123/reviews?sort=newest&limit=10`,
      expect.objectContaining({
        credentials: "include",
      })
    );
  });

  it("sends JSON for auth login", async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue(
      createResponse({
        user: {
          id: "u1",
          email: "chef@example.com",
          displayName: "Chef",
          role: "member",
        },
      })
    );

    await healthAppApi.login({
      email: "chef@example.com",
      password: "password",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/api/auth/login`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "chef@example.com",
          password: "password",
        }),
        headers: expect.objectContaining({
          "Content-Type": "application/json",
        }),
      })
    );
  });

  it("adds cursor for paginated meal-plan listing", async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue(createResponse({ plans: [], nextCursor: null }));

    await healthAppApi.listPublicMealPlans("20");

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/api/meal-plans?visibility=public&limit=10&cursor=20`,
      expect.objectContaining({
        credentials: "include",
      })
    );
  });

  it("requests grocery list with pantry toggle", async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue(
      createResponse({
        planId: "plan-1",
        sections: [],
        excludedPantryItems: [],
        summary: {
          totalSections: 0,
          totalItems: 0,
          totalSourceItems: 0,
          excludedPantryItemCount: 0,
        },
      })
    );

    await healthAppApi.getMealPlanGroceryList("plan one", true);

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/api/meal-plans/plan%20one/grocery-list?excludePantry=true`,
      expect.objectContaining({
        credentials: "include",
      })
    );
  });

  it("sends pantry profile payload", async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue(
      createResponse({
        pantryProfile: {
          staples: ["olive oil"],
          updatedAt: "2026-02-09T00:00:00.000Z",
        },
      })
    );

    await healthAppApi.updatePantryProfile({ staples: ["olive oil"] });

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/api/pantry-profile`,
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ staples: ["olive oil"] }),
      })
    );
  });

  it("loads meal-plan templates", async () => {
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue(createResponse({ templates: [] }));

    await healthAppApi.listMealPlanTemplates();

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/api/meal-plan-templates`,
      expect.objectContaining({
        credentials: "include",
      })
    );
  });
});
