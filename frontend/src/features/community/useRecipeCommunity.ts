import { useCallback, useEffect, useState } from "react";
import { healthAppApi } from "../../api/healthAppApi";
import type {
  AuthUser,
  Recipe,
  RecipeCommentsResponse,
  RecipeCommunitySummary,
  RecipeReviewsResponse,
} from "../../types/recipe";

const EMPTY_COMMUNITY_SUMMARY: RecipeCommunitySummary = {
  ratingAverage: null,
  ratingCount: 0,
  commentCount: 0,
};

type CommunitySort = "top" | "newest";

export const useRecipeCommunity = (options: {
  selectedRecipe: Recipe | null;
  authUser: AuthUser | null;
  applyRecipeSummary: (recipeId: string, summary: RecipeCommunitySummary) => void;
  onRequireAuth: () => void;
}) => {
  const { selectedRecipe, authUser, applyRecipeSummary, onRequireAuth } = options;

  const [communitySummary, setCommunitySummary] =
    useState<RecipeCommunitySummary>(EMPTY_COMMUNITY_SUMMARY);
  const [communityReviews, setCommunityReviews] = useState<RecipeReviewsResponse["reviews"]>(
    []
  );
  const [communityUserReview, setCommunityUserReview] =
    useState<RecipeReviewsResponse["userReview"]>(null);
  const [communityComments, setCommunityComments] =
    useState<RecipeCommentsResponse["comments"]>([]);
  const [communityCommentCursor, setCommunityCommentCursor] = useState<string | null>(null);
  const [communitySort, setCommunitySort] = useState<CommunitySort>("top");
  const [isCommunityLoading, setIsCommunityLoading] = useState(false);
  const [isCommunityMutating, setIsCommunityMutating] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);

  const loadCommunitySnapshot = useCallback(
    async (recipeId: string, sort: CommunitySort) => {
      const [reviewsPayload, commentsPayload] = await Promise.all([
        healthAppApi.getRecipeReviews(recipeId, sort),
        healthAppApi.getRecipeComments(recipeId, sort),
      ]);

      setCommunitySummary(reviewsPayload.summary);
      setCommunityReviews(reviewsPayload.reviews ?? []);
      setCommunityUserReview(reviewsPayload.userReview ?? null);
      setCommunityComments(commentsPayload.comments ?? []);
      setCommunityCommentCursor(commentsPayload.nextCursor ?? null);
      applyRecipeSummary(recipeId, reviewsPayload.summary);
    },
    [applyRecipeSummary]
  );

  const loadMoreComments = useCallback(async () => {
    if (!selectedRecipe || !communityCommentCursor) {
      return;
    }

    const payload = await healthAppApi.getRecipeComments(
      selectedRecipe.id,
      communitySort,
      communityCommentCursor
    );

    setCommunityComments((previous) => [...previous, ...(payload.comments ?? [])]);
    setCommunityCommentCursor(payload.nextCursor ?? null);
  }, [communityCommentCursor, communitySort, selectedRecipe]);

  const refreshCommunity = useCallback(async () => {
    if (!selectedRecipe) {
      return;
    }

    await loadCommunitySnapshot(selectedRecipe.id, communitySort);
  }, [communitySort, loadCommunitySnapshot, selectedRecipe]);

  useEffect(() => {
    if (!selectedRecipe) {
      setCommunitySummary(EMPTY_COMMUNITY_SUMMARY);
      setCommunityReviews([]);
      setCommunityUserReview(null);
      setCommunityComments([]);
      setCommunityCommentCursor(null);
      setCommunityError(null);
      return;
    }

    let isMounted = true;

    const run = async () => {
      setIsCommunityLoading(true);
      setCommunityError(null);

      try {
        await loadCommunitySnapshot(selectedRecipe.id, communitySort);
      } catch (loadError) {
        if (!isMounted) {
          return;
        }
        const message =
          loadError instanceof Error ? loadError.message : "Unable to load community";
        setCommunityError(message);
      } finally {
        if (isMounted) {
          setIsCommunityLoading(false);
        }
      }
    };

    void run();

    return () => {
      isMounted = false;
    };
  }, [communitySort, loadCommunitySnapshot, selectedRecipe, authUser?.id]);

  const withCommunityMutation = useCallback(
    async (action: () => Promise<void>) => {
      try {
        setIsCommunityMutating(true);
        setCommunityError(null);
        await action();
        await refreshCommunity();
      } catch (mutationError) {
        const message =
          mutationError instanceof Error ? mutationError.message : "Community update failed";
        setCommunityError(message);
        throw mutationError;
      } finally {
        setIsCommunityMutating(false);
      }
    },
    [refreshCommunity]
  );

  const assertSelectedRecipeId = useCallback(() => {
    if (!selectedRecipe) {
      throw new Error("No recipe selected");
    }

    return selectedRecipe.id;
  }, [selectedRecipe]);

  const requireAuth = useCallback(
    (message: string) => {
      if (authUser) {
        return;
      }

      onRequireAuth();
      throw new Error(message);
    },
    [authUser, onRequireAuth]
  );

  const handleCommunityUpsertReview = useCallback(
    async (payload: { rating: number; body: string }) => {
      requireAuth("Log in to leave a review.");

      await withCommunityMutation(async () => {
        const recipeId = assertSelectedRecipeId();
        await healthAppApi.upsertRecipeReview(recipeId, payload);
      });
    },
    [assertSelectedRecipeId, requireAuth, withCommunityMutation]
  );

  const handleCommunityDeleteReview = useCallback(async () => {
    requireAuth("Log in to delete a review.");

    await withCommunityMutation(async () => {
      const recipeId = assertSelectedRecipeId();
      await healthAppApi.deleteRecipeReview(recipeId);
    });
  }, [assertSelectedRecipeId, requireAuth, withCommunityMutation]);

  const handleCommunityCreateComment = useCallback(
    async (body: string) => {
      requireAuth("Log in to comment.");

      await withCommunityMutation(async () => {
        const recipeId = assertSelectedRecipeId();
        await healthAppApi.createRecipeComment(recipeId, body);
      });
    },
    [assertSelectedRecipeId, requireAuth, withCommunityMutation]
  );

  const handleCommunityCreateReply = useCallback(
    async (commentId: string, body: string) => {
      requireAuth("Log in to reply.");

      await withCommunityMutation(async () => {
        await healthAppApi.createCommentReply(commentId, body);
      });
    },
    [requireAuth, withCommunityMutation]
  );

  const handleCommunityUpdateComment = useCallback(
    async (commentId: string, body: string) => {
      requireAuth("Log in to edit comments.");

      await withCommunityMutation(async () => {
        await healthAppApi.updateComment(commentId, body);
      });
    },
    [requireAuth, withCommunityMutation]
  );

  const handleCommunityDeleteComment = useCallback(
    async (commentId: string) => {
      requireAuth("Log in to delete comments.");

      await withCommunityMutation(async () => {
        await healthAppApi.deleteComment(commentId);
      });
    },
    [requireAuth, withCommunityMutation]
  );

  const handleCommunityToggleCommentHidden = useCallback(
    async (commentId: string, hidden: boolean) => {
      requireAuth("Log in as admin to moderate comments.");

      await withCommunityMutation(async () => {
        await healthAppApi.toggleCommentHidden(commentId, hidden);
      });
    },
    [requireAuth, withCommunityMutation]
  );

  const handleCommunityToggleReviewHidden = useCallback(
    async (reviewId: string, hidden: boolean) => {
      requireAuth("Log in as admin to moderate reviews.");

      await withCommunityMutation(async () => {
        await healthAppApi.toggleReviewHidden(reviewId, hidden);
      });
    },
    [requireAuth, withCommunityMutation]
  );

  const handleCommunityLoadMoreComments = useCallback(async () => {
    try {
      setIsCommunityMutating(true);
      setCommunityError(null);
      await loadMoreComments();
    } catch (loadError) {
      const message =
        loadError instanceof Error ? loadError.message : "Unable to load more comments";
      setCommunityError(message);
      throw loadError;
    } finally {
      setIsCommunityMutating(false);
    }
  }, [loadMoreComments]);

  return {
    communitySummary,
    communityReviews,
    communityUserReview,
    communityComments,
    communityCommentCursor,
    communitySort,
    isCommunityLoading,
    isCommunityMutating,
    communityError,
    setCommunitySort,
    handleCommunityUpsertReview,
    handleCommunityDeleteReview,
    handleCommunityCreateComment,
    handleCommunityCreateReply,
    handleCommunityUpdateComment,
    handleCommunityDeleteComment,
    handleCommunityToggleCommentHidden,
    handleCommunityToggleReviewHidden,
    handleCommunityLoadMoreComments,
  };
};
