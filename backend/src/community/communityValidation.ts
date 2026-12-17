import { PROFANITY_TERMS } from "../config/constants.js";
import { cleanText, countWholePhraseMatches } from "../shared/text.js";

export const containsProfanity = (value: string) => {
  const normalized = cleanText(value.toLowerCase()).replace(/[^a-z0-9\s]+/g, " ");
  return PROFANITY_TERMS.some((term) => countWholePhraseMatches(normalized, term) > 0);
};

export const validateReviewPayload = (body: unknown) => {
  if (!body || typeof body !== "object") {
    throw new Error("Body must include rating and review text.");
  }

  const parsedRating = Number((body as { rating?: unknown }).rating);
  if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    throw new Error("Rating must be an integer from 1 to 5.");
  }

  const reviewBodyRaw = (body as { body?: unknown }).body;
  const reviewBody = typeof reviewBodyRaw === "string" ? cleanText(reviewBodyRaw) : "";

  if (reviewBody.length < 3) {
    throw new Error("Review text must be at least 3 characters.");
  }

  if (reviewBody.length > 1200) {
    throw new Error("Review text must be 1200 characters or less.");
  }

  if (containsProfanity(reviewBody)) {
    throw new Error("Review contains blocked language.");
  }

  return {
    rating: parsedRating,
    body: reviewBody,
  };
};

export const validateCommentBody = (body: unknown) => {
  if (!body || typeof body !== "object") {
    throw new Error("Body must include text.");
  }

  const raw = (body as { body?: unknown }).body;
  const text = typeof raw === "string" ? cleanText(raw) : "";

  if (text.length < 1) {
    throw new Error("Comment must not be empty.");
  }

  if (text.length > 1500) {
    throw new Error("Comment must be 1500 characters or less.");
  }

  if (containsProfanity(text)) {
    throw new Error("Comment contains blocked language.");
  }

  return text;
};
