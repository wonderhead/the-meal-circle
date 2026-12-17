import { useEffect, useState } from "react";
import type {
  AuthUser,
  RecipeComment,
  RecipeCommunitySummary,
  RecipeReview,
} from "../types/recipe";

type CommunitySectionProps = {
  currentUser: AuthUser | null;
  summary: RecipeCommunitySummary;
  reviews: RecipeReview[];
  userReview: RecipeReview | null;
  comments: RecipeComment[];
  nextCommentCursor: string | null;
  sort: "top" | "newest";
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  onSortChange: (sort: "top" | "newest") => void;
  onUpsertReview: (payload: { rating: number; body: string }) => Promise<void>;
  onDeleteReview: () => Promise<void>;
  onCreateComment: (body: string) => Promise<void>;
  onCreateReply: (commentId: string, body: string) => Promise<void>;
  onUpdateComment: (commentId: string, body: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onToggleCommentHidden: (commentId: string, hidden: boolean) => Promise<void>;
  onToggleReviewHidden: (reviewId: string, hidden: boolean) => Promise<void>;
  onLoadMoreComments: () => Promise<void>;
  onRequireAuth: () => void;
};

const formatDate = (value: string) => {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    return "";
  }

  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const renderStars = (rating: number) => "★".repeat(rating) + "☆".repeat(Math.max(0, 5 - rating));

export default function CommunitySection({
  currentUser,
  summary,
  reviews,
  userReview,
  comments,
  nextCommentCursor,
  sort,
  isLoading,
  isMutating,
  error,
  onSortChange,
  onUpsertReview,
  onDeleteReview,
  onCreateComment,
  onCreateReply,
  onUpdateComment,
  onDeleteComment,
  onToggleCommentHidden,
  onToggleReviewHidden,
  onLoadMoreComments,
  onRequireAuth,
}: CommunitySectionProps) {
  const [reviewRating, setReviewRating] = useState(userReview?.rating ?? 5);
  const [reviewBody, setReviewBody] = useState(userReview?.body ?? "");
  const [commentDraft, setCommentDraft] = useState("");
  const [replyDraftById, setReplyDraftById] = useState<Record<string, string>>({});
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");

  useEffect(() => {
    setReviewRating(userReview?.rating ?? 5);
    setReviewBody(userReview?.body ?? "");
  }, [userReview]);

  return (
    <section className="community-section motion-fade-up">
      <div className="community-header-row">
        <div className="community-heading-wrap">
          <h2 className="community-heading">Community</h2>
          <p className="community-summary-text">
            {typeof summary.ratingAverage === "number"
              ? `${summary.ratingAverage.toFixed(1)} average rating from ${summary.ratingCount} reviews`
              : "No ratings yet"}
            {` · ${summary.commentCount} comments`}
          </p>
        </div>
        <div className="community-sort-controls" role="group" aria-label="Sort community activity">
          <button
            className={`community-sort-button ${sort === "top" ? "community-sort-button-active" : ""}`}
            type="button"
            onClick={() => onSortChange("top")}
          >
            Top
          </button>
          <button
            className={`community-sort-button ${
              sort === "newest" ? "community-sort-button-active" : ""
            }`}
            type="button"
            onClick={() => onSortChange("newest")}
          >
            Newest
          </button>
        </div>
      </div>

      <div className="community-layout-grid">
        <div className="community-review-card">
          <h3 className="community-card-title">Your review</h3>
          {!currentUser ? (
            <div className="community-auth-box">
              <p className="community-auth-text">Log in to rate and review this recipe.</p>
              <button className="community-auth-button" type="button" onClick={onRequireAuth}>
                Log in to contribute
              </button>
            </div>
          ) : (
            <form
              className="community-review-form"
              onSubmit={(event) => {
                event.preventDefault();
                void onUpsertReview({
                  rating: reviewRating,
                  body: reviewBody,
                });
              }}
            >
              <label className="community-review-label" htmlFor="community-rating">
                Rating
              </label>
              <select
                id="community-rating"
                className="community-review-select"
                value={reviewRating}
                onChange={(event) => setReviewRating(Number(event.target.value))}
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} star{value === 1 ? "" : "s"}
                  </option>
                ))}
              </select>

              <label className="community-review-label" htmlFor="community-review-body">
                Feedback
              </label>
              <textarea
                id="community-review-body"
                className="community-review-textarea"
                value={reviewBody}
                onChange={(event) => setReviewBody(event.target.value)}
                placeholder="Share tips, substitutions, and flavor notes."
              />

              <div className="community-review-actions">
                <button className="community-submit-button" type="submit" disabled={isMutating}>
                  {userReview ? "Update review" : "Post review"}
                </button>
                {userReview && (
                  <button
                    className="community-delete-button"
                    type="button"
                    disabled={isMutating}
                    onClick={() => {
                      void onDeleteReview();
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            </form>
          )}
        </div>

        <div className="community-feed-card">
          <h3 className="community-card-title">Reviews</h3>
          <div className="community-review-feed">
            {reviews.length === 0 && <p className="community-empty-text">No reviews yet.</p>}
            {reviews.map((review) => (
              <article key={review.id} className="community-review-item">
                <div className="community-review-meta-row">
                  <span className="community-review-author">{review.userDisplayName}</span>
                  <span className="community-review-date">{formatDate(review.createdAt)}</span>
                </div>
                <p className="community-review-stars">{renderStars(review.rating)}</p>
                <p className="community-review-body-text">{review.body}</p>
                {review.canModerate && (
                  <button
                    className="community-moderate-button"
                    type="button"
                    onClick={() => {
                      void onToggleReviewHidden(review.id, !review.isHidden);
                    }}
                  >
                    {review.isHidden ? "Unhide" : "Hide"}
                  </button>
                )}
              </article>
            ))}
          </div>
        </div>
      </div>

      <div className="community-discussion-card">
        <h3 className="community-card-title">Discussion</h3>
        {!currentUser ? (
          <p className="community-empty-text">Log in to join the discussion.</p>
        ) : (
          <form
            className="community-comment-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!commentDraft.trim()) {
                return;
              }
              void onCreateComment(commentDraft.trim()).then(() => {
                setCommentDraft("");
              });
            }}
          >
            <textarea
              className="community-comment-input"
              value={commentDraft}
              onChange={(event) => setCommentDraft(event.target.value)}
              placeholder="Share a tip or ask a question"
            />
            <button className="community-submit-button" type="submit" disabled={isMutating}>
              Post comment
            </button>
          </form>
        )}

        <div className="community-comment-list">
          {comments.length === 0 && <p className="community-empty-text">No comments yet.</p>}
          {comments.map((comment) => (
            <article key={comment.id} className="community-comment-item">
              <div className="community-comment-header">
                <span className="community-comment-author">{comment.userDisplayName}</span>
                <span className="community-comment-date">{formatDate(comment.createdAt)}</span>
              </div>

              {editingCommentId === comment.id ? (
                <form
                  className="community-comment-edit-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void onUpdateComment(comment.id, editingCommentBody).then(() => {
                      setEditingCommentId(null);
                      setEditingCommentBody("");
                    });
                  }}
                >
                  <textarea
                    className="community-comment-input"
                    value={editingCommentBody}
                    onChange={(event) => setEditingCommentBody(event.target.value)}
                  />
                  <div className="community-comment-edit-actions">
                    <button className="community-submit-button" type="submit" disabled={isMutating}>
                      Save
                    </button>
                    <button
                      className="community-delete-button"
                      type="button"
                      onClick={() => {
                        setEditingCommentId(null);
                        setEditingCommentBody("");
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <p className="community-comment-body">{comment.body}</p>
              )}

              <div className="community-comment-actions">
                {comment.canEdit && editingCommentId !== comment.id && (
                  <button
                    className="community-inline-action"
                    type="button"
                    onClick={() => {
                      setEditingCommentId(comment.id);
                      setEditingCommentBody(comment.body);
                    }}
                  >
                    Edit
                  </button>
                )}
                {comment.canEdit && (
                  <button
                    className="community-inline-action"
                    type="button"
                    onClick={() => {
                      void onDeleteComment(comment.id);
                    }}
                  >
                    Delete
                  </button>
                )}
                {comment.canModerate && (
                  <button
                    className="community-inline-action"
                    type="button"
                    onClick={() => {
                      void onToggleCommentHidden(comment.id, !comment.isHidden);
                    }}
                  >
                    {comment.isHidden ? "Unhide" : "Hide"}
                  </button>
                )}
                {currentUser && (
                  <button
                    className="community-inline-action"
                    type="button"
                    onClick={() => {
                      setActiveReplyId((previous) =>
                        previous === comment.id ? null : comment.id
                      );
                    }}
                  >
                    Reply
                  </button>
                )}
              </div>

              {activeReplyId === comment.id && currentUser && (
                <form
                  className="community-reply-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const draft = replyDraftById[comment.id]?.trim() ?? "";
                    if (!draft) {
                      return;
                    }
                    void onCreateReply(comment.id, draft).then(() => {
                      setReplyDraftById((previous) => ({
                        ...previous,
                        [comment.id]: "",
                      }));
                    });
                  }}
                >
                  <textarea
                    className="community-comment-input"
                    value={replyDraftById[comment.id] ?? ""}
                    onChange={(event) =>
                      setReplyDraftById((previous) => ({
                        ...previous,
                        [comment.id]: event.target.value,
                      }))
                    }
                    placeholder="Reply to this comment"
                  />
                  <button className="community-submit-button" type="submit" disabled={isMutating}>
                    Post reply
                  </button>
                </form>
              )}

              {comment.replies.length > 0 && (
                <div className="community-reply-list">
                  {comment.replies.map((reply) => (
                    <div key={reply.id} className="community-reply-item">
                      <div className="community-comment-header">
                        <span className="community-comment-author">{reply.userDisplayName}</span>
                        <span className="community-comment-date">{formatDate(reply.createdAt)}</span>
                      </div>
                      {editingCommentId === reply.id ? (
                        <form
                          className="community-comment-edit-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void onUpdateComment(reply.id, editingCommentBody).then(() => {
                              setEditingCommentId(null);
                              setEditingCommentBody("");
                            });
                          }}
                        >
                          <textarea
                            className="community-comment-input"
                            value={editingCommentBody}
                            onChange={(event) => setEditingCommentBody(event.target.value)}
                          />
                          <div className="community-comment-edit-actions">
                            <button className="community-submit-button" type="submit" disabled={isMutating}>
                              Save
                            </button>
                            <button
                              className="community-delete-button"
                              type="button"
                              onClick={() => {
                                setEditingCommentId(null);
                                setEditingCommentBody("");
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p className="community-comment-body">{reply.body}</p>
                      )}
                      <div className="community-comment-actions">
                        {reply.canEdit && editingCommentId !== reply.id && (
                          <button
                            className="community-inline-action"
                            type="button"
                            onClick={() => {
                              setEditingCommentId(reply.id);
                              setEditingCommentBody(reply.body);
                            }}
                          >
                            Edit
                          </button>
                        )}
                        {reply.canEdit && (
                          <button
                            className="community-inline-action"
                            type="button"
                            onClick={() => {
                              void onDeleteComment(reply.id);
                            }}
                          >
                            Delete
                          </button>
                        )}
                        {reply.canModerate && (
                          <button
                            className="community-inline-action"
                            type="button"
                            onClick={() => {
                              void onToggleCommentHidden(reply.id, !reply.isHidden);
                            }}
                          >
                            {reply.isHidden ? "Unhide" : "Hide"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}

          {nextCommentCursor && (
            <button
              className="community-load-more"
              type="button"
              onClick={() => {
                void onLoadMoreComments();
              }}
              disabled={isMutating}
            >
              Load more comments
            </button>
          )}
        </div>
      </div>

      {(isLoading || isMutating) && (
        <p className="community-loading">Updating community activity...</p>
      )}
      {error && <p className="community-error">{error}</p>}
    </section>
  );
}
