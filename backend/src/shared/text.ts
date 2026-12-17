import { type CommunitySort, type UserRole } from "../config/types.js";

export const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const normalizeIngredientText = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const normalizeDisplayName = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const cleanText = (value: string) => value.replace(/\s+/g, " ").trim();

export const splitWords = (value: string) =>
  cleanText(value)
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

export const countWholePhraseMatches = (haystack: string, needle: string) => {
  const haystackWords = splitWords(haystack);
  const needleWords = splitWords(needle);

  if (needleWords.length === 0 || haystackWords.length < needleWords.length) {
    return 0;
  }

  let matchCount = 0;
  for (let index = 0; index <= haystackWords.length - needleWords.length; index += 1) {
    let isMatch = true;
    for (let offset = 0; offset < needleWords.length; offset += 1) {
      if (haystackWords[index + offset] !== needleWords[offset]) {
        isMatch = false;
        break;
      }
    }

    if (isMatch) {
      matchCount += 1;
    }
  }

  return matchCount;
};

export const normalizeNumber = (value: number) => Math.round(value * 100) / 100;

export const toIsoString = (value: unknown, fallback: Date = new Date()) => {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (Number.isFinite(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return fallback.toISOString();
};

export const toDateValue = (value: unknown) => {
  if (value instanceof Date) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (Number.isFinite(parsed.getTime())) {
      return parsed;
    }
  }

  return new Date(0);
};

export const parseCommunitySort = (value: unknown): CommunitySort =>
  value === "newest" ? "newest" : "top";

export const normalizeUserRole = (value: unknown): UserRole =>
  value === "admin" ? "admin" : "member";
