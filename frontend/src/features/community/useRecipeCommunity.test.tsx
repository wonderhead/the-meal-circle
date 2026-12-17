import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { useRecipeCommunity } from "./useRecipeCommunity";
import type { Recipe } from "../../types/recipe";

const apiMock = vi.hoisted(() => ({
  getRecipeReviews: vi.fn(),
  getRecipeComments: vi.fn(),
  upsertRecipeReview: vi.fn(),
  deleteRecipeReview: vi.fn(),
  createRecipeComment: vi.fn(),
  createCommentReply: vi.fn(),
  updateComment: vi.fn(),
  deleteComment: vi.fn(),
  toggleCommentHidden: vi.fn(),
  toggleReviewHidden: vi.fn(),
}));

vi.mock("../../api/healthAppApi", () => ({
  healthAppApi: apiMock,
}));

const sampleRecipe: Recipe = {
  id: "recipe-1",
  name: "Recipe",
  time: "30 min",
  tag: "Tag",
  image: "",
  groupId: "dinner",
  detail: {
    subtitle: "",
    summary: "",
    servings: "2",
    tags: [],
    creator: "Chef",
    photo: "",
    intro: "",
    components: [],
    shopping: [],
    method: [],
    nutrition: { calories: 1, carbs: 1, fat: 1, protein: 1 },
  },
};

describe("useRecipeCommunity", () => {
  beforeEach(() => {
    Object.values(apiMock).forEach((fn) => fn.mockReset());

    apiMock.getRecipeReviews.mockResolvedValue({
      summary: { ratingAverage: 4.5, ratingCount: 2, commentCount: 1 },
      reviews: [],
      userReview: null,
    });
    apiMock.getRecipeComments.mockResolvedValue({
      comments: [],
      nextCursor: null,
    });
  });

  it("loads community snapshot and updates recipe summary", async () => {
    const applySummary = vi.fn();

    renderHook(() =>
      useRecipeCommunity({
        selectedRecipe: sampleRecipe,
        authUser: {
          id: "u1",
          email: "chef@example.com",
          displayName: "Chef",
          role: "member",
        },
        applyRecipeSummary: applySummary,
        onRequireAuth: vi.fn(),
      })
    );

    await waitFor(() => {
      expect(apiMock.getRecipeReviews).toHaveBeenCalledWith("recipe-1", "top");
    });

    expect(applySummary).toHaveBeenCalledWith("recipe-1", {
      ratingAverage: 4.5,
      ratingCount: 2,
      commentCount: 1,
    });
  });

  it("requires auth before comment mutation", async () => {
    const requireAuth = vi.fn();
    const applySummary = vi.fn();

    const { result } = renderHook(() =>
      useRecipeCommunity({
        selectedRecipe: null,
        authUser: null,
        applyRecipeSummary: applySummary,
        onRequireAuth: requireAuth,
      })
    );

    await expect(result.current.handleCommunityCreateComment("Nice recipe")).rejects.toThrow(
      "Log in to comment."
    );

    expect(requireAuth).toHaveBeenCalledTimes(1);
    expect(apiMock.createRecipeComment).not.toHaveBeenCalled();
  });
});
