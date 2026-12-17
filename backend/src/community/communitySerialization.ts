import {
  type RecipeCommentRecord,
  type RecipeReviewRecord,
  type UserRecord,
} from "../config/types.js";

export const serializeReview = (
  review: RecipeReviewRecord,
  userDisplayName: string,
  viewer: UserRecord | null
) => {
  const isOwner = Boolean(viewer && viewer.id === review.userId);
  const isAdmin = viewer?.role === "admin";
  const shouldMask = review.isHidden && !isOwner && !isAdmin;

  return {
    id: review.id,
    recipeId: review.recipeId,
    userId: review.userId,
    userDisplayName,
    rating: review.rating,
    body: shouldMask ? "This review has been hidden by moderation." : review.body,
    isHidden: review.isHidden,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
    canEdit: isOwner,
    canModerate: Boolean(isAdmin),
  };
};

export const serializeComment = (
  comment: RecipeCommentRecord,
  userDisplayName: string,
  viewer: UserRecord | null
) => {
  const isOwner = Boolean(viewer && viewer.id === comment.userId);
  const isAdmin = viewer?.role === "admin";
  const shouldMask = comment.isHidden && !isOwner && !isAdmin;

  return {
    id: comment.id,
    recipeId: comment.recipeId,
    userId: comment.userId,
    userDisplayName,
    body: shouldMask ? "This comment has been hidden by moderation." : comment.body,
    parentCommentId: comment.parentCommentId,
    depth: comment.depth,
    isHidden: comment.isHidden,
    createdAt: comment.createdAt.toISOString(),
    updatedAt: comment.updatedAt.toISOString(),
    canEdit: isOwner,
    canModerate: Boolean(isAdmin),
  };
};
