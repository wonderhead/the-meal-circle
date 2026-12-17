import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AuthUser, RecipeComment, RecipeReview } from "../types/recipe";
import CommunitySection from "./CommunitySection";

const defaultSummary = {
  ratingAverage: 4.5,
  ratingCount: 2,
  commentCount: 1,
};

const defaultReview: RecipeReview = {
  id: "review-1",
  recipeId: "recipe-1",
  userId: "user-2",
  userDisplayName: "Chef A",
  rating: 5,
  body: "Excellent recipe",
  isHidden: false,
  createdAt: new Date("2026-02-01").toISOString(),
  updatedAt: new Date("2026-02-01").toISOString(),
  canEdit: false,
  canModerate: false,
};

const defaultComment: RecipeComment = {
  id: "comment-1",
  recipeId: "recipe-1",
  userId: "user-2",
  userDisplayName: "Chef B",
  body: "Try smoked paprika",
  parentCommentId: null,
  depth: 0,
  isHidden: false,
  createdAt: new Date("2026-02-02").toISOString(),
  updatedAt: new Date("2026-02-02").toISOString(),
  canEdit: false,
  canModerate: false,
  replies: [],
};

const authUser: AuthUser = {
  id: "user-1",
  email: "chef@example.com",
  displayName: "Chef",
  role: "member",
};

const renderCommunity = (overrides?: {
  currentUser?: AuthUser | null;
  onRequireAuth?: () => void;
  onSortChange?: (sort: "top" | "newest") => void;
  onCreateComment?: (body: string) => Promise<void>;
}) => {
  const onRequireAuth = overrides?.onRequireAuth ?? vi.fn();
  const onSortChange = overrides?.onSortChange ?? vi.fn();
  const onCreateComment = overrides?.onCreateComment ?? vi.fn(async () => {});

  render(
    <CommunitySection
      currentUser={overrides?.currentUser ?? null}
      summary={defaultSummary}
      reviews={[defaultReview]}
      userReview={null}
      comments={[defaultComment]}
      nextCommentCursor={null}
      sort="top"
      isLoading={false}
      isMutating={false}
      error={null}
      onSortChange={onSortChange}
      onUpsertReview={vi.fn(async () => {})}
      onDeleteReview={vi.fn(async () => {})}
      onCreateComment={onCreateComment}
      onCreateReply={vi.fn(async () => {})}
      onUpdateComment={vi.fn(async () => {})}
      onDeleteComment={vi.fn(async () => {})}
      onToggleCommentHidden={vi.fn(async () => {})}
      onToggleReviewHidden={vi.fn(async () => {})}
      onLoadMoreComments={vi.fn(async () => {})}
      onRequireAuth={onRequireAuth}
    />
  );

  return { onRequireAuth, onSortChange, onCreateComment };
};

describe("CommunitySection", () => {
  it("prompts auth when no current user", () => {
    const { onRequireAuth } = renderCommunity({ currentUser: null });

    fireEvent.click(screen.getByRole("button", { name: "Log in to contribute" }));

    expect(onRequireAuth).toHaveBeenCalledTimes(1);
  });

  it("changes sort option", () => {
    const { onSortChange } = renderCommunity({ currentUser: null });

    fireEvent.click(screen.getByRole("button", { name: "Newest" }));

    expect(onSortChange).toHaveBeenCalledWith("newest");
  });

  it("submits a new comment when logged in", () => {
    const { onCreateComment } = renderCommunity({
      currentUser: authUser,
      onCreateComment: vi.fn(async () => {}),
    });

    fireEvent.change(screen.getByPlaceholderText("Share a tip or ask a question"), {
      target: { value: "Use less salt." },
    });

    fireEvent.click(screen.getByRole("button", { name: "Post comment" }));

    expect(onCreateComment).toHaveBeenCalledWith("Use less salt.");
  });
});
