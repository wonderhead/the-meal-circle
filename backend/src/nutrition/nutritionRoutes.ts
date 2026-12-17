import { type Express } from "express";
import { type Db } from "mongodb";
import { INGREDIENT_SOURCES, UNIT_TO_GRAMS } from "../config/constants.js";
import { type IngredientRecord } from "../config/types.js";
import { parseSuggestLimit } from "../shared/query.js";
import { escapeRegex, normalizeIngredientText, normalizeNumber } from "../shared/text.js";
import {
  buildPreferredIngredientMapById,
  buildPreferredIngredientMapByName,
  dedupeAndRankIngredientSuggestions,
  type SuggestionCandidateWithStage,
} from "./ingredientSelection.js";
import { parseNutritionIngredients } from "./nutritionValidation.js";

type GetDatabase = () => Promise<Db>;

const toSuggestQueryTokens = (normalizedQuery: string) =>
  Array.from(
    new Set(
      normalizedQuery
        .split(" ")
        .map((token) => token.trim())
        .filter(Boolean)
    )
  );

export const buildAnyOrderSuggestPattern = (normalizedQuery: string) => {
  const tokens = toSuggestQueryTokens(normalizedQuery);
  if (tokens.length < 2) {
    return null;
  }

  const lookaheads = tokens
    .map((token) => `(?=.*(?:^|\\s)${escapeRegex(token)})`)
    .join("");

  return `^${lookaheads}.*$`;
};

export const registerNutritionRoutes = (app: Express, getDatabase: GetDatabase) => {
  app.get("/api/ingredients/suggest", async (req, res) => {
    try {
      const rawQuery = typeof req.query.q === "string" ? req.query.q : "";
      const normalizedQuery = normalizeIngredientText(rawQuery);
      const limit = parseSuggestLimit(req.query.limit);

      if (normalizedQuery.length < 2) {
        res.json({ query: rawQuery, suggestions: [] });
        return;
      }

      const db = await getDatabase();
      const ingredients = db.collection<IngredientRecord>("ingredients");
      const escapedQuery = escapeRegex(normalizedQuery);
      const anyOrderPattern = buildAnyOrderSuggestPattern(normalizedQuery);
      const fetchWindow = Math.max(limit * 5, 25);
      const projection = {
        _id: 0,
        fdcId: 1,
        name: 1,
        nameNormalized: 1,
        source: 1,
        nutrientsPer100g: 1,
      };

      const prefixMatches = await ingredients
        .find({
          source: { $in: INGREDIENT_SOURCES },
          nameNormalized: { $regex: `^${escapedQuery}` },
        })
        .project(projection)
        .limit(fetchWindow)
        .toArray();

      const seenIds = new Set(prefixMatches.map((ingredient) => ingredient.fdcId));
      const orderedContainsMatches = await ingredients
        .find({
          source: { $in: INGREDIENT_SOURCES },
          nameNormalized: { $regex: escapedQuery },
          ...(seenIds.size > 0 ? { fdcId: { $nin: Array.from(seenIds) } } : {}),
        })
        .project(projection)
        .limit(fetchWindow)
        .toArray();

      orderedContainsMatches.forEach((ingredient) => {
        seenIds.add(ingredient.fdcId);
      });

      const anyOrderMatches = anyOrderPattern
        ? await ingredients
            .find({
              source: { $in: INGREDIENT_SOURCES },
              nameNormalized: { $regex: anyOrderPattern },
              ...(seenIds.size > 0 ? { fdcId: { $nin: Array.from(seenIds) } } : {}),
            })
            .project(projection)
            .limit(fetchWindow)
            .toArray()
        : [];

      const rankedCandidates: SuggestionCandidateWithStage[] = [
        ...prefixMatches.map((ingredient) => ({
          fdcId: ingredient.fdcId,
          name: ingredient.name,
          nameNormalized: ingredient.nameNormalized,
          source: ingredient.source,
          nutrientsPer100g: ingredient.nutrientsPer100g,
          searchStage: 0 as const,
        })),
        ...orderedContainsMatches.map((ingredient) => ({
          fdcId: ingredient.fdcId,
          name: ingredient.name,
          nameNormalized: ingredient.nameNormalized,
          source: ingredient.source,
          nutrientsPer100g: ingredient.nutrientsPer100g,
          searchStage: 1 as const,
        })),
        ...anyOrderMatches.map((ingredient) => ({
          fdcId: ingredient.fdcId,
          name: ingredient.name,
          nameNormalized: ingredient.nameNormalized,
          source: ingredient.source,
          nutrientsPer100g: ingredient.nutrientsPer100g,
          searchStage: 2 as const,
        })),
      ];

      const suggestions = dedupeAndRankIngredientSuggestions(
        rankedCandidates,
        limit,
        normalizedQuery
      );

      res.json({
        query: rawQuery,
        suggestions,
      });
    } catch (error) {
      console.error("Failed to suggest ingredients", error);
      res.status(500).json({ error: "Failed to suggest ingredients" });
    }
  });

  app.post("/api/nutrition/calculate", async (req, res) => {
    try {
      const parsedIngredients = parseNutritionIngredients(req.body);
      const db = await getDatabase();
      const ingredientsCollection = db.collection<IngredientRecord>("ingredients");

      const ids = Array.from(
        new Set(
          parsedIngredients
            .map((ingredient) => ingredient.fdcId)
            .filter((value): value is number => value !== null)
        )
      );
      const normalizedNames = Array.from(
        new Set(
          parsedIngredients
            .map((ingredient) => ingredient.nameNormalized)
            .filter((value): value is string => Boolean(value))
        )
      );

      const [idMatches, nameMatches] = await Promise.all([
        ids.length
          ? ingredientsCollection
              .find({
                source: { $in: INGREDIENT_SOURCES },
                fdcId: { $in: ids },
              })
              .toArray()
          : Promise.resolve([]),
        normalizedNames.length
          ? ingredientsCollection
              .find({
                source: { $in: INGREDIENT_SOURCES },
                nameNormalized: { $in: normalizedNames },
              })
              .toArray()
          : Promise.resolve([]),
      ]);

      const ingredientsById = buildPreferredIngredientMapById(idMatches);
      const ingredientsByName = buildPreferredIngredientMapByName(nameMatches);

      let calories = 0;
      let carbs = 0;
      let fat = 0;
      let protein = 0;

      const ingredientBreakdown: Array<{
        index: number;
        inputName: string | null;
        inputFdcId: number | null;
        unit: string;
        amount: number;
        grams: number | null;
        matchedIngredient: { fdcId: number; name: string } | null;
        nutrition: { calories: number; carbs: number; fat: number; protein: number } | null;
        status: "matched" | "unmatched";
        reason: string | null;
      }> = [];

      parsedIngredients.forEach((inputIngredient) => {
        const gramsPerUnit = UNIT_TO_GRAMS[inputIngredient.unit];
        if (!Number.isFinite(gramsPerUnit)) {
          ingredientBreakdown.push({
            index: inputIngredient.index,
            inputName: inputIngredient.name,
            inputFdcId: inputIngredient.fdcId,
            unit: inputIngredient.unit,
            amount: inputIngredient.amount,
            grams: null,
            matchedIngredient: null,
            nutrition: null,
            status: "unmatched",
            reason: `Unsupported unit: ${inputIngredient.unit}`,
          });
          return;
        }

        const matchedIngredient =
          (inputIngredient.fdcId ? ingredientsById.get(inputIngredient.fdcId) : undefined) ??
          (inputIngredient.nameNormalized
            ? ingredientsByName.get(inputIngredient.nameNormalized)
            : undefined);

        if (!matchedIngredient) {
          ingredientBreakdown.push({
            index: inputIngredient.index,
            inputName: inputIngredient.name,
            inputFdcId: inputIngredient.fdcId,
            unit: inputIngredient.unit,
            amount: inputIngredient.amount,
            grams: null,
            matchedIngredient: null,
            nutrition: null,
            status: "unmatched",
            reason: "No ingredient match found in USDA data.",
          });
          return;
        }

        const grams = inputIngredient.amount * gramsPerUnit;
        const factor = grams / 100;
        const ingredientCalories =
          (matchedIngredient.nutrientsPer100g.caloriesKcal ?? 0) * factor;
        const ingredientCarbs = (matchedIngredient.nutrientsPer100g.carbsG ?? 0) * factor;
        const ingredientFat = (matchedIngredient.nutrientsPer100g.fatG ?? 0) * factor;
        const ingredientProtein =
          (matchedIngredient.nutrientsPer100g.proteinG ?? 0) * factor;

        calories += ingredientCalories;
        carbs += ingredientCarbs;
        fat += ingredientFat;
        protein += ingredientProtein;

        ingredientBreakdown.push({
          index: inputIngredient.index,
          inputName: inputIngredient.name,
          inputFdcId: inputIngredient.fdcId,
          unit: inputIngredient.unit,
          amount: inputIngredient.amount,
          grams: normalizeNumber(grams),
          matchedIngredient: {
            fdcId: matchedIngredient.fdcId,
            name: matchedIngredient.name,
          },
          nutrition: {
            calories: normalizeNumber(ingredientCalories),
            carbs: normalizeNumber(ingredientCarbs),
            fat: normalizeNumber(ingredientFat),
            protein: normalizeNumber(ingredientProtein),
          },
          status: "matched",
          reason: null,
        });
      });

      const unmatched = ingredientBreakdown.filter(
        (ingredient) => ingredient.status === "unmatched"
      );

      res.json({
        totals: {
          calories: normalizeNumber(calories),
          carbs: normalizeNumber(carbs),
          fat: normalizeNumber(fat),
          protein: normalizeNumber(protein),
        },
        ingredientBreakdown,
        unmatchedCount: unmatched.length,
        unmatchedIngredients: unmatched,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to calculate nutrition";
      const badRequestPrefixes = [
        "Body must include",
        "Add at least one ingredient",
        "Maximum 200 ingredients",
        "Ingredient at index",
      ];
      const status = badRequestPrefixes.some((prefix) => message.includes(prefix)) ? 400 : 500;
      if (status >= 500) {
        console.error("Failed to calculate nutrition", error);
      }
      res.status(status).json({ error: message });
    }
  });
};
