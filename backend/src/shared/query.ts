import { DEFAULT_SUGGEST_LIMIT, MAX_SUGGEST_LIMIT } from "../config/constants.js";
import { parseCommunitySort } from "./text.js";

export { parseCommunitySort };

export const parseSuggestLimit = (value: unknown) => {
  if (typeof value !== "string") {
    return DEFAULT_SUGGEST_LIMIT;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return DEFAULT_SUGGEST_LIMIT;
  }

  return Math.min(parsed, MAX_SUGGEST_LIMIT);
};

export const parseLimit = (value: unknown, defaultLimit: number, maxLimit: number) => {
  if (typeof value !== "string") {
    return defaultLimit;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return defaultLimit;
  }

  return Math.min(parsed, maxLimit);
};

export const parseOffsetCursor = (value: unknown) => {
  if (typeof value !== "string") {
    return 0;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }

  return parsed;
};
