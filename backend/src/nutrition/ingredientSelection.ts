import { INGREDIENT_SOURCE_PRIORITY } from "../config/constants.js";
import { type IngredientRecord } from "../config/types.js";

type SuggestionCandidate = Pick<
  IngredientRecord,
  "fdcId" | "name" | "nameNormalized" | "source" | "nutrientsPer100g"
>;

export type SuggestionCandidateWithStage = SuggestionCandidate & {
  searchStage: 0 | 1 | 2;
};

const DISH_CONTEXT_TERMS = [
  "restaurant",
  "fast food",
  "taco",
  "nachos",
  "sandwich",
  "burger",
  "burrito",
  "pizza",
  "casserole",
  "soup",
  "salad",
  "stew",
  "combo",
  "prepared",
];

const tokenizeNormalizedValue = (value: string) =>
  value
    .split(" ")
    .map((token) => token.trim())
    .filter(Boolean);

const buildSuggestionQueryRelevanceScore = (
  candidateNameNormalized: string,
  normalizedQuery: string
) => {
  if (!normalizedQuery) {
    return 0;
  }

  const candidateTokens = tokenizeNormalizedValue(candidateNameNormalized);
  const queryTokens = tokenizeNormalizedValue(normalizedQuery);
  const queryTokenSet = new Set(queryTokens);
  const candidateTokenSet = new Set(candidateTokens);

  let score = 0;

  queryTokens.forEach((token) => {
    if (!candidateTokenSet.has(token)) {
      score += 80;
    }
  });

  const extraTokenCount = candidateTokens.filter((token) => !queryTokenSet.has(token)).length;
  score += extraTokenCount * 2;

  if (/\bwith\b/.test(candidateNameNormalized)) {
    score += 20;
  }

  if (/\band\b/.test(candidateNameNormalized)) {
    score += 8;
  }

  const hasDishContext = DISH_CONTEXT_TERMS.some((term) =>
    candidateNameNormalized.includes(term)
  );
  const queryRequestsDishContext = DISH_CONTEXT_TERMS.some((term) =>
    normalizedQuery.includes(term)
  );
  if (hasDishContext && !queryRequestsDishContext) {
    score += 40;
  }

  return score;
};

const getSourcePriority = (source: string) => {
  const priority = INGREDIENT_SOURCE_PRIORITY[source];
  return typeof priority === "number" ? priority : Number.MAX_SAFE_INTEGER;
};

const countPunctuation = (value: string) => (value.match(/[,:;()]/g) ?? []).length;

export const compareIngredientPreference = (
  first: SuggestionCandidate,
  second: SuggestionCandidate
) => {
  const sourceDelta = getSourcePriority(first.source) - getSourcePriority(second.source);
  if (sourceDelta !== 0) {
    return sourceDelta;
  }

  const punctuationDelta = countPunctuation(first.name) - countPunctuation(second.name);
  if (punctuationDelta !== 0) {
    return punctuationDelta;
  }

  const lengthDelta = first.name.length - second.name.length;
  if (lengthDelta !== 0) {
    return lengthDelta;
  }

  const lexicalDelta = first.name.localeCompare(second.name);
  if (lexicalDelta !== 0) {
    return lexicalDelta;
  }

  return first.fdcId - second.fdcId;
};

export const choosePreferredIngredient = (
  first: SuggestionCandidate,
  second: SuggestionCandidate
) => (compareIngredientPreference(first, second) <= 0 ? first : second);

const compareSuggestionWithStage = (
  first: SuggestionCandidateWithStage,
  second: SuggestionCandidateWithStage,
  normalizedQuery: string
) => {
  const stageDelta = first.searchStage - second.searchStage;
  if (stageDelta !== 0) {
    return stageDelta;
  }

  const relevanceDelta =
    buildSuggestionQueryRelevanceScore(first.nameNormalized, normalizedQuery) -
    buildSuggestionQueryRelevanceScore(second.nameNormalized, normalizedQuery);
  if (relevanceDelta !== 0) {
    return relevanceDelta;
  }

  return compareIngredientPreference(first, second);
};

export const dedupeAndRankIngredientSuggestions = (
  candidates: SuggestionCandidateWithStage[],
  limit: number,
  normalizedQuery: string = ""
) => {
  const dedupedByName = new Map<string, SuggestionCandidateWithStage>();

  candidates.forEach((candidate) => {
    const key = candidate.nameNormalized;
    const existing = dedupedByName.get(key);
    if (!existing || compareSuggestionWithStage(candidate, existing, normalizedQuery) < 0) {
      dedupedByName.set(key, candidate);
    }
  });

  const rankedCandidates = Array.from(dedupedByName.values()).sort((first, second) =>
    compareSuggestionWithStage(first, second, normalizedQuery)
  );

  const filteredCandidates =
    normalizedQuery.length > 0
      ? rankedCandidates.filter(
          (candidate) =>
            buildSuggestionQueryRelevanceScore(candidate.nameNormalized, normalizedQuery) <= 34
        )
      : rankedCandidates;

  const activeCandidates =
    filteredCandidates.length > 0 ? filteredCandidates : rankedCandidates;

  return activeCandidates
    .slice(0, limit)
    .map(({ fdcId, name, nutrientsPer100g }) => ({
      fdcId,
      name,
      nutrientsPer100g,
    }));
};

export const buildPreferredIngredientMapById = (rows: IngredientRecord[]) => {
  const byId = new Map<number, IngredientRecord>();

  rows.forEach((row) => {
    const existing = byId.get(row.fdcId);
    if (!existing || compareIngredientPreference(row, existing) < 0) {
      byId.set(row.fdcId, row);
    }
  });

  return byId;
};

export const buildPreferredIngredientMapByName = (rows: IngredientRecord[]) => {
  const byName = new Map<string, IngredientRecord>();

  rows.forEach((row) => {
    const existing = byName.get(row.nameNormalized);
    if (!existing || compareIngredientPreference(row, existing) < 0) {
      byName.set(row.nameNormalized, row);
    }
  });

  return byName;
};
