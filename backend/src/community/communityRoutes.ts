import { randomUUID } from "node:crypto";
import { type Express } from "express";
import { type Db } from "mongodb";
import {
  requireAdminUser,
  requireAuthUser,
  getAuthUser,
} from "../auth/authSession.js";
import {
  DEFAULT_COMMENT_LIMIT,
  DEFAULT_REVIEW_LIMIT,
  MAX_COMMENT_LIMIT,
  MAX_REVIEW_LIMIT,
} from "../config/constants.js";
import {
  type RecipeCommentRecord,
  type RecipeReviewRecord,
  type UserRecord,
} from "../config/types.js";
import { findRecipeById, resolvePublicRecipeId } from "../recipes/recipeSerialization.js";
import { buildSingleRecipeStats } from "../recipes/recipeStats.js";
import { parseCommunitySort, parseLimit, parseOffsetCursor } from "../shared/query.js";
import { enforceRateLimit } from "../shared/rateLimit.js";
import { toDateValue } from "../shared/text.js";
import { serializeComment, serializeReview } from "./communitySerialization.js";
import { validateCommentBody, validateReviewPayload } from "./communityValidation.js";

type GetDatabase = () => Promise<Db>;

export const registerCommunityRoutes = (app: Express, getDatabase: GetDatabase) => {
  app.get("/api/recipes/:recipeId/reviews", async (req, res) => {
    try {
      const db = await getDatabase();
      const recipe = await findRecipeById(db, req.params.recipeId);
      if (!recipe) {
        res.status(404).json({ error: "Recipe not found." });
        return;
      }

      const recipeId = resolvePublicRecipeId(recipe);
      const sort = parseCommunitySort(req.query.sort);
      const limit = parseLimit(req.query.limit, DEFAULT_REVIEW_LIMIT, MAX_REVIEW_LIMIT);
      const offset = parseOffsetCursor(req.query.cursor);
      const viewer = await getAuthUser(req, db);
      const reviewsCollection = db.collection<RecipeReviewRecord>("recipe_reviews");
      const sortedReviewCursor =
        sort === "newest"
          ? reviewsCollection.find({ recipeId }).sort({ createdAt: -1 as const })
          : reviewsCollection
              .find({ recipeId })
              .sort({ rating: -1 as const, createdAt: -1 as const });

      const [totalReviewCount, reviews] = await Promise.all([
        reviewsCollection.countDocuments({ recipeId }),
        sortedReviewCursor.skip(offset).limit(limit).toArray(),
      ]);

      const userIds = Array.from(new Set(reviews.map((review) => review.userId)));
      const users = userIds.length
        ? await db
            .collection<UserRecord>("users")
            .find({ id: { $in: userIds } })
            .project({ id: 1, displayName: 1 })
            .toArray()
        : [];

      const userDisplayMap = new Map(users.map((user) => [user.id, user.displayName]));

      const serializedReviews = reviews.map((review) =>
        serializeReview(
          review,
          userDisplayMap.get(review.userId) ?? "Unknown chef",
          viewer
        )
      );

      const userReview = viewer
        ? await db.collection<RecipeReviewRecord>("recipe_reviews").findOne({
            recipeId,
            userId: viewer.id,
          })
        : null;

      const summary = await buildSingleRecipeStats(db, recipeId);
      const nextCursor = offset + limit < totalReviewCount ? String(offset + limit) : null;

      res.json({
        summary,
        reviews: serializedReviews,
        userReview: userReview ? serializeReview(userReview, viewer?.displayName ?? "", viewer) : null,
        nextCursor,
      });
    } catch (error) {
      console.error("Failed to load reviews", error);
      res.status(500).json({ error: "Failed to load reviews." });
    }
  });

  app.put("/api/recipes/:recipeId/review", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      if (
        !(await enforceRateLimit(req, res, "reviews-upsert", 60, 60 * 60 * 1000, authUser.id))
      ) {
        return;
      }

      const recipe = await findRecipeById(db, req.params.recipeId);
      if (!recipe) {
        res.status(404).json({ error: "Recipe not found." });
        return;
      }

      const payload = validateReviewPayload(req.body);
      const recipeId = resolvePublicRecipeId(recipe);
      const now = new Date();

      await db.collection<RecipeReviewRecord>("recipe_reviews").updateOne(
        {
          recipeId,
          userId: authUser.id,
        },
        {
          $set: {
            recipeId,
            userId: authUser.id,
            rating: payload.rating,
            body: payload.body,
            isHidden: false,
            updatedAt: now,
          },
          $setOnInsert: {
            id: randomUUID(),
            createdAt: now,
          },
        },
        { upsert: true }
      );

      const review = await db.collection<RecipeReviewRecord>("recipe_reviews").findOne({
        recipeId,
        userId: authUser.id,
      });

      if (!review) {
        res.status(500).json({ error: "Failed to save review." });
        return;
      }

      const summary = await buildSingleRecipeStats(db, recipeId);

      res.json({
        review: serializeReview(review, authUser.displayName, authUser),
        summary,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save review.";
      const status = message.includes("Rating") || message.includes("Review") ? 400 : 500;
      if (status === 500) {
        console.error("Failed to save review", error);
      }
      res.status(status).json({ error: message });
    }
  });

  app.delete("/api/recipes/:recipeId/review", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const recipe = await findRecipeById(db, req.params.recipeId);
      if (!recipe) {
        res.status(404).json({ error: "Recipe not found." });
        return;
      }

      const recipeId = resolvePublicRecipeId(recipe);

      const result = await db.collection<RecipeReviewRecord>("recipe_reviews").deleteOne({
        recipeId,
        userId: authUser.id,
      });

      if (result.deletedCount === 0) {
        res.status(404).json({ error: "Review not found." });
        return;
      }

      const summary = await buildSingleRecipeStats(db, recipeId);
      res.json({ ok: true, summary });
    } catch (error) {
      console.error("Failed to delete review", error);
      res.status(500).json({ error: "Failed to delete review." });
    }
  });

  app.get("/api/recipes/:recipeId/comments", async (req, res) => {
    try {
      const db = await getDatabase();
      const recipe = await findRecipeById(db, req.params.recipeId);
      if (!recipe) {
        res.status(404).json({ error: "Recipe not found." });
        return;
      }

      const recipeId = resolvePublicRecipeId(recipe);
      const sort = parseCommunitySort(req.query.sort);
      const limit = parseLimit(req.query.limit, DEFAULT_COMMENT_LIMIT, MAX_COMMENT_LIMIT);
      const offset = parseOffsetCursor(req.query.cursor);
      const viewer = await getAuthUser(req, db);

      const totalTopComments = await db
        .collection<RecipeCommentRecord>("recipe_comments")
        .countDocuments({
          recipeId,
          depth: 0,
        });

      const topComments =
        sort === "newest"
          ? await db
              .collection<RecipeCommentRecord>("recipe_comments")
              .find({
                recipeId,
                depth: 0,
              })
              .sort({ createdAt: -1 })
              .skip(offset)
              .limit(limit)
              .toArray()
          : await db
              .collection<RecipeCommentRecord>("recipe_comments")
              .aggregate<RecipeCommentRecord>([
                {
                  $match: {
                    recipeId,
                    depth: 0,
                  },
                },
                {
                  $lookup: {
                    from: "recipe_comments",
                    let: { parentId: "$id" },
                    pipeline: [
                      {
                        $match: {
                          $expr: {
                            $and: [
                              { $eq: ["$parentCommentId", "$$parentId"] },
                              { $eq: ["$depth", 1] },
                              { $ne: ["$isHidden", true] },
                            ],
                          },
                        },
                      },
                      { $count: "visibleReplyCount" },
                    ],
                    as: "replyStats",
                  },
                },
                {
                  $addFields: {
                    visibleReplyCount: {
                      $ifNull: [{ $arrayElemAt: ["$replyStats.visibleReplyCount", 0] }, 0],
                    },
                  },
                },
                {
                  $sort: {
                    visibleReplyCount: -1,
                    createdAt: -1,
                  },
                },
                { $skip: offset },
                { $limit: limit },
                { $project: { replyStats: 0, visibleReplyCount: 0 } },
              ])
              .toArray();

      const topCommentIds = topComments.map((comment) => comment.id);
      const replies = topCommentIds.length
        ? await db
            .collection<RecipeCommentRecord>("recipe_comments")
            .find({
              recipeId,
              depth: 1,
              parentCommentId: { $in: topCommentIds },
            })
            .toArray()
        : [];

      const repliesByParent = new Map<string, RecipeCommentRecord[]>();
      replies.forEach((reply) => {
        const parentId = reply.parentCommentId;
        if (!parentId) {
          return;
        }

        const existing = repliesByParent.get(parentId) ?? [];
        existing.push(reply);
        repliesByParent.set(parentId, existing);
      });

      const commentUserIds = new Set<string>();
      topComments.forEach((comment) => {
        commentUserIds.add(comment.userId);
        (repliesByParent.get(comment.id) ?? []).forEach((reply) => {
          commentUserIds.add(reply.userId);
        });
      });

      const users = commentUserIds.size
        ? await db
            .collection<UserRecord>("users")
            .find({
              id: { $in: Array.from(commentUserIds) },
            })
            .project({ id: 1, displayName: 1 })
            .toArray()
        : [];

      const userDisplayMap = new Map(users.map((user) => [user.id, user.displayName]));

      const serializedComments = topComments.map((comment) => {
        const commentReplies = (repliesByParent.get(comment.id) ?? []).sort(
          (a, b) => toDateValue(a.createdAt).getTime() - toDateValue(b.createdAt).getTime()
        );

        return {
          ...serializeComment(
            comment,
            userDisplayMap.get(comment.userId) ?? "Unknown chef",
            viewer
          ),
          replies: commentReplies.map((reply) =>
            serializeComment(reply, userDisplayMap.get(reply.userId) ?? "Unknown chef", viewer)
          ),
        };
      });

      const nextCursor = offset + limit < totalTopComments ? String(offset + limit) : null;

      res.json({
        comments: serializedComments,
        nextCursor,
      });
    } catch (error) {
      console.error("Failed to load comments", error);
      res.status(500).json({ error: "Failed to load comments." });
    }
  });

  app.post("/api/recipes/:recipeId/comments", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      if (
        !(await enforceRateLimit(req, res, "comments-create", 100, 60 * 60 * 1000, authUser.id))
      ) {
        return;
      }

      const recipe = await findRecipeById(db, req.params.recipeId);
      if (!recipe) {
        res.status(404).json({ error: "Recipe not found." });
        return;
      }

      const body = validateCommentBody(req.body);
      const now = new Date();

      const comment: RecipeCommentRecord = {
        id: randomUUID(),
        recipeId: resolvePublicRecipeId(recipe),
        userId: authUser.id,
        body,
        parentCommentId: null,
        depth: 0,
        isHidden: false,
        createdAt: now,
        updatedAt: now,
      };

      await db.collection<RecipeCommentRecord>("recipe_comments").insertOne(comment);

      res.status(201).json({
        comment: {
          ...serializeComment(comment, authUser.displayName, authUser),
          replies: [],
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create comment.";
      const status = message.includes("Comment") ? 400 : 500;
      if (status === 500) {
        console.error("Failed to create comment", error);
      }
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/comments/:commentId/replies", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      if (
        !(await enforceRateLimit(req, res, "comments-reply", 100, 60 * 60 * 1000, authUser.id))
      ) {
        return;
      }

      const parent = await db.collection<RecipeCommentRecord>("recipe_comments").findOne({
        id: req.params.commentId,
      });

      if (!parent) {
        res.status(404).json({ error: "Parent comment not found." });
        return;
      }

      if (parent.depth >= 1) {
        res.status(400).json({ error: "Replies can only be posted to top-level comments." });
        return;
      }

      const body = validateCommentBody(req.body);
      const now = new Date();

      const reply: RecipeCommentRecord = {
        id: randomUUID(),
        recipeId: parent.recipeId,
        userId: authUser.id,
        body,
        parentCommentId: parent.id,
        depth: 1,
        isHidden: false,
        createdAt: now,
        updatedAt: now,
      };

      await db.collection<RecipeCommentRecord>("recipe_comments").insertOne(reply);

      res.status(201).json({
        reply: serializeComment(reply, authUser.displayName, authUser),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create reply.";
      const status = message.includes("Comment") || message.includes("Replies") ? 400 : 500;
      if (status === 500) {
        console.error("Failed to create reply", error);
      }
      res.status(status).json({ error: message });
    }
  });

  app.patch("/api/comments/:commentId", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const existing = await db.collection<RecipeCommentRecord>("recipe_comments").findOne({
        id: req.params.commentId,
      });

      if (!existing) {
        res.status(404).json({ error: "Comment not found." });
        return;
      }

      if (existing.userId !== authUser.id) {
        res.status(403).json({ error: "You can only edit your own comments." });
        return;
      }

      const body = validateCommentBody(req.body);

      await db.collection<RecipeCommentRecord>("recipe_comments").updateOne(
        {
          id: existing.id,
        },
        {
          $set: {
            body,
            updatedAt: new Date(),
          },
        }
      );

      const updated = await db.collection<RecipeCommentRecord>("recipe_comments").findOne({
        id: existing.id,
      });

      if (!updated) {
        res.status(500).json({ error: "Failed to update comment." });
        return;
      }

      res.json({
        comment: serializeComment(updated, authUser.displayName, authUser),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update comment.";
      const status = message.includes("Comment") ? 400 : 500;
      if (status === 500) {
        console.error("Failed to update comment", error);
      }
      res.status(status).json({ error: message });
    }
  });

  app.delete("/api/comments/:commentId", async (req, res) => {
    try {
      const db = await getDatabase();
      const authUser = await requireAuthUser(req, res, db);
      if (!authUser) {
        return;
      }

      const existing = await db.collection<RecipeCommentRecord>("recipe_comments").findOne({
        id: req.params.commentId,
      });

      if (!existing) {
        res.status(404).json({ error: "Comment not found." });
        return;
      }

      const canDelete = authUser.role === "admin" || existing.userId === authUser.id;
      if (!canDelete) {
        res.status(403).json({ error: "You are not allowed to delete this comment." });
        return;
      }

      await db.collection<RecipeCommentRecord>("recipe_comments").updateOne(
        {
          id: existing.id,
        },
        {
          $set: {
            body: "",
            isHidden: true,
            updatedAt: new Date(),
          },
        }
      );

      res.json({ ok: true });
    } catch (error) {
      console.error("Failed to delete comment", error);
      res.status(500).json({ error: "Failed to delete comment." });
    }
  });

  app.post("/api/moderation/comments/:commentId/hide", async (req, res) => {
    try {
      const db = await getDatabase();
      const adminUser = await requireAdminUser(req, res, db);
      if (!adminUser) {
        return;
      }

      const hidden = typeof req.body?.hidden === "boolean" ? req.body.hidden : true;

      const result = await db.collection<RecipeCommentRecord>("recipe_comments").updateOne(
        {
          id: req.params.commentId,
        },
        {
          $set: {
            isHidden: hidden,
            updatedAt: new Date(),
          },
        }
      );

      if (result.matchedCount === 0) {
        res.status(404).json({ error: "Comment not found." });
        return;
      }

      res.json({ ok: true, isHidden: hidden });
    } catch (error) {
      console.error("Failed to moderate comment", error);
      res.status(500).json({ error: "Failed to moderate comment." });
    }
  });

  app.post("/api/moderation/reviews/:reviewId/hide", async (req, res) => {
    try {
      const db = await getDatabase();
      const adminUser = await requireAdminUser(req, res, db);
      if (!adminUser) {
        return;
      }

      const hidden = typeof req.body?.hidden === "boolean" ? req.body.hidden : true;

      const result = await db.collection<RecipeReviewRecord>("recipe_reviews").updateOne(
        {
          id: req.params.reviewId,
        },
        {
          $set: {
            isHidden: hidden,
            updatedAt: new Date(),
          },
        }
      );

      if (result.matchedCount === 0) {
        res.status(404).json({ error: "Review not found." });
        return;
      }

      res.json({ ok: true, isHidden: hidden });
    } catch (error) {
      console.error("Failed to moderate review", error);
      res.status(500).json({ error: "Failed to moderate review." });
    }
  });
};
