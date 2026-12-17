import { cleanText } from "../../../shared/text.js";
import { type SourceRecipeCandidate } from "../types.js";

const THE_MEAL_DB_BASE_URL = "https://www.themealdb.com/api/json/v1/1";

type TheMealDbCategoryListResponse = {
  meals?: Array<{
    strCategory?: string | null;
  }> | null;
};

type TheMealDbCategoryMealsResponse = {
  meals?: Array<{
    idMeal?: string | null;
    strMeal?: string | null;
    strMealThumb?: string | null;
  }> | null;
};

type TheMealDbLookupResponse = {
  meals?: TheMealDbMeal[] | null;
};

export type TheMealDbMeal = {
  idMeal?: string | null;
  strMeal?: string | null;
  strCategory?: string | null;
  strArea?: string | null;
  strInstructions?: string | null;
  strMealThumb?: string | null;
  strTags?: string | null;
  strYoutube?: string | null;
  strSource?: string | null;
  [key: `strIngredient${number}`]: string | null | undefined;
  [key: `strMeasure${number}`]: string | null | undefined;
};

const parseTagList = (...tagSources: Array<string | null | undefined>) => {
  const tags = new Map<string, string>();

  for (const source of tagSources) {
    const cleaned = cleanText(source ?? "");
    if (!cleaned) {
      continue;
    }

    cleaned
      .split(",")
      .map((tag) => cleanText(tag))
      .filter(Boolean)
      .forEach((tag) => {
        const key = tag.toLowerCase();
        if (!tags.has(key)) {
          tags.set(key, tag);
        }
      });
  }

  return Array.from(tags.values());
};

const parseInstructions = (value: string | null | undefined) => {
  const cleaned = cleanText(value ?? "");
  if (!cleaned) {
    return [];
  }

  const lineSplit = cleaned
    .split(/\r?\n+/)
    .map((step) => cleanText(step))
    .filter(Boolean);

  if (lineSplit.length > 1) {
    return lineSplit;
  }

  return cleaned
    .split(/(?<=[.!?])\s+/)
    .map((step) => cleanText(step))
    .filter(Boolean);
};

const extractMealIngredients = (meal: TheMealDbMeal) => {
  const ingredients: string[] = [];

  for (let index = 1; index <= 20; index += 1) {
    const ingredientRaw = cleanText(meal[`strIngredient${index}`] ?? "");
    if (!ingredientRaw) {
      continue;
    }

    const measureRaw = cleanText(meal[`strMeasure${index}`] ?? "");
    ingredients.push(measureRaw ? `${measureRaw} ${ingredientRaw}` : ingredientRaw);
  }

  return ingredients;
};

const safeUrl = (value: string | null | undefined) => {
  const trimmed = cleanText(value ?? "");
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.toString();
  } catch {
    return null;
  }
};

export const toTheMealDbCandidate = (meal: TheMealDbMeal): SourceRecipeCandidate | null => {
  const name = cleanText(meal.strMeal ?? "");
  if (!name) {
    return null;
  }

  const instructions = parseInstructions(meal.strInstructions);
  const ingredients = extractMealIngredients(meal);
  const sourceUrl = safeUrl(meal.strSource) ?? safeUrl(meal.strYoutube);
  const tags = parseTagList(meal.strTags, meal.strCategory, meal.strArea);

  return {
    source: "themealdb",
    sourceName: "TheMealDB",
    sourceUrl,
    licenseNote: "Imported from TheMealDB. Verify and comply with source terms before redistribution.",
    name,
    image: safeUrl(meal.strMealThumb),
    timeMinutes: null,
    servingsText: null,
    summary: instructions[0] ?? null,
    intro: instructions[0] ?? null,
    creator: meal.strArea ? `${cleanText(meal.strArea)} kitchen` : "TheMealDB",
    tags,
    categoryHints: [cleanText(meal.strCategory ?? ""), cleanText(meal.strArea ?? "")].filter(
      Boolean
    ),
    ingredients,
    instructions,
  };
};

const fetchJson = async <T>(url: string, fetchImpl: typeof fetch): Promise<T> => {
  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new Error(`TheMealDB request failed (${response.status}): ${url}`);
  }

  return (await response.json()) as T;
};

const mapWithConcurrency = async <TInput, TOutput>(
  items: TInput[],
  limit: number,
  mapper: (item: TInput, index: number) => Promise<TOutput>
) => {
  const results: TOutput[] = new Array(items.length);
  let currentIndex = 0;

  const workers = Array.from({ length: Math.max(1, limit) }, async () => {
    while (true) {
      const index = currentIndex;
      currentIndex += 1;

      if (index >= items.length) {
        return;
      }

      results[index] = await mapper(items[index], index);
    }
  });

  await Promise.all(workers);
  return results;
};

const fetchCategoryNames = async (fetchImpl: typeof fetch) => {
  const payload = await fetchJson<TheMealDbCategoryListResponse>(
    `${THE_MEAL_DB_BASE_URL}/list.php?c=list`,
    fetchImpl
  );

  return (payload.meals ?? [])
    .map((entry) => cleanText(entry.strCategory ?? ""))
    .filter(Boolean);
};

const fetchCategoryMealIds = async (category: string, fetchImpl: typeof fetch) => {
  const payload = await fetchJson<TheMealDbCategoryMealsResponse>(
    `${THE_MEAL_DB_BASE_URL}/filter.php?c=${encodeURIComponent(category)}`,
    fetchImpl
  );

  return (payload.meals ?? [])
    .map((entry) => cleanText(entry.idMeal ?? ""))
    .filter(Boolean);
};

const fetchMealDetail = async (mealId: string, fetchImpl: typeof fetch) => {
  const payload = await fetchJson<TheMealDbLookupResponse>(
    `${THE_MEAL_DB_BASE_URL}/lookup.php?i=${encodeURIComponent(mealId)}`,
    fetchImpl
  );

  return payload.meals?.[0] ?? null;
};

export type FetchTheMealDbCandidatesOptions = {
  target: number;
  fetchImpl?: typeof fetch;
};

export const fetchTheMealDbCandidates = async (
  options: FetchTheMealDbCandidatesOptions
): Promise<SourceRecipeCandidate[]> => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const target = Math.max(1, Math.floor(options.target));

  const categories = await fetchCategoryNames(fetchImpl);

  const categoryMealIds = await mapWithConcurrency(categories, 4, async (category) =>
    fetchCategoryMealIds(category, fetchImpl)
  );

  const uniqueMealIds = Array.from(new Set(categoryMealIds.flat()));
  const detailFetchLimit = 8;
  const lookupMealIds = uniqueMealIds.slice(0, Math.max(target * 3, target));

  const mealDetails = await mapWithConcurrency(lookupMealIds, detailFetchLimit, async (mealId) =>
    fetchMealDetail(mealId, fetchImpl)
  );

  return mealDetails
    .map((meal) => (meal ? toTheMealDbCandidate(meal) : null))
    .filter((candidate): candidate is SourceRecipeCandidate => candidate !== null);
};
