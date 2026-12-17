import { cleanText } from "../../shared/text.js";
import { type ImportSource, type SourceRecipeCandidate } from "./types.js";

const SOURCE_PRIORITY: Record<ImportSource, number> = {
  url_jsonld: 2,
  themealdb: 1,
};

export const buildRecipeNameKey = (name: string) =>
  cleanText(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const scoreCandidateCompleteness = (candidate: SourceRecipeCandidate) => {
  let score = 0;
  if (candidate.image) {
    score += 1;
  }
  if (candidate.summary) {
    score += 1;
  }
  score += Math.min(candidate.ingredients.length, 20) * 0.1;
  score += Math.min(candidate.instructions.length, 20) * 0.1;
  score += Math.min(candidate.tags.length, 10) * 0.1;
  return score;
};

const shouldReplaceCandidate = (
  existing: SourceRecipeCandidate,
  next: SourceRecipeCandidate
) => {
  const existingPriority = SOURCE_PRIORITY[existing.source];
  const nextPriority = SOURCE_PRIORITY[next.source];

  if (nextPriority !== existingPriority) {
    return nextPriority > existingPriority;
  }

  return scoreCandidateCompleteness(next) > scoreCandidateCompleteness(existing);
};

export const dedupeRecipeCandidates = (candidates: SourceRecipeCandidate[]) => {
  const deduped = new Map<string, SourceRecipeCandidate>();

  for (const candidate of candidates) {
    const key = buildRecipeNameKey(candidate.name);
    if (!key) {
      continue;
    }

    const existing = deduped.get(key);
    if (!existing || shouldReplaceCandidate(existing, candidate)) {
      deduped.set(key, candidate);
    }
  }

  return Array.from(deduped.values()).sort((first, second) => {
    const priorityDelta = SOURCE_PRIORITY[second.source] - SOURCE_PRIORITY[first.source];
    if (priorityDelta !== 0) {
      return priorityDelta;
    }

    return first.name.localeCompare(second.name);
  });
};
