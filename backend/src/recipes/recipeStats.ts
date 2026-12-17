import { type Db } from "mongodb";
import { DEFAULT_RECIPE_STATS } from "../config/constants.js";
import {
  type RecipeCommentRecord,
  type RecipeReviewRecord,
  type RecipeStats,
} from "../config/types.js";
import { normalizeNumber } from "../shared/text.js";

export const buildRecipeStatsMap = async (db: Db) => {
  const reviewStats = await db
    .collection<RecipeReviewRecord>("recipe_reviews")
    .aggregate<{
      _id: string;
      ratingCount: number;
      ratingAverage: number;
    }>([
      {
        $match: {
          isHidden: { $ne: true },
        },
      },
      {
        $group: {
          _id: "$recipeId",
          ratingCount: { $sum: 1 },
          ratingAverage: { $avg: "$rating" },
        },
      },
    ])
    .toArray();

  const commentStats = await db
    .collection<RecipeCommentRecord>("recipe_comments")
    .aggregate<{
      _id: string;
      commentCount: number;
    }>([
      {
        $match: {
          isHidden: { $ne: true },
        },
      },
      {
        $group: {
          _id: "$recipeId",
          commentCount: { $sum: 1 },
        },
      },
    ])
    .toArray();

  const map = new Map<string, RecipeStats>();

  reviewStats.forEach((entry) => {
    map.set(entry._id, {
      ratingAverage: normalizeNumber(entry.ratingAverage),
      ratingCount: entry.ratingCount,
      commentCount: 0,
    });
  });

  commentStats.forEach((entry) => {
    const existing = map.get(entry._id) ?? { ...DEFAULT_RECIPE_STATS };
    existing.commentCount = entry.commentCount;
    map.set(entry._id, existing);
  });

  return map;
};

export const buildSingleRecipeStats = async (
  db: Db,
  recipeId: string
): Promise<RecipeStats> => {
  const [ratingStats, commentCount] = await Promise.all([
    db
      .collection<RecipeReviewRecord>("recipe_reviews")
      .aggregate<{
        _id: null;
        ratingCount: number;
        ratingAverage: number;
      }>([
        {
          $match: {
            recipeId,
            isHidden: { $ne: true },
          },
        },
        {
          $group: {
            _id: null,
            ratingCount: { $sum: 1 },
            ratingAverage: { $avg: "$rating" },
          },
        },
      ])
      .toArray(),
    db.collection<RecipeCommentRecord>("recipe_comments").countDocuments({
      recipeId,
      isHidden: { $ne: true },
    }),
  ]);

  const summary = ratingStats[0];
  return {
    ratingAverage: summary ? normalizeNumber(summary.ratingAverage) : null,
    ratingCount: summary ? summary.ratingCount : 0,
    commentCount,
  };
};
