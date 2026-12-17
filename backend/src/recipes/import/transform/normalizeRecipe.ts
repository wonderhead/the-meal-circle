import { cleanText, normalizeIngredientText } from "../../../shared/text.js";
import {
  type NormalizedIngredientSection,
  type NormalizedRecipeDraft,
  type ParsedIngredient,
  type RecipeGroupId,
  type SourceRecipeCandidate,
} from "../types.js";
import {
  createNullIngredientLookup,
  estimateNutritionFromIngredients,
  type IngredientLookup,
} from "./nutritionEstimate.js";
import { mapRecipeGroup } from "./groupMapping.js";
import { mergeInstructionsIntoActionBlocks } from "../../methodStructure.js";

const UNIT_ALIASES = new Set([
  "cup",
  "cups",
  "tbsp",
  "tablespoon",
  "tablespoons",
  "tsp",
  "teaspoon",
  "teaspoons",
  "oz",
  "ounce",
  "ounces",
  "lb",
  "lbs",
  "pound",
  "pounds",
  "g",
  "gram",
  "grams",
  "kg",
  "kilogram",
  "kilograms",
  "ml",
  "milliliter",
  "milliliters",
  "l",
  "liter",
  "liters",
  "pinch",
  "pinches",
  "dash",
  "dashes",
  "clove",
  "cloves",
  "slice",
  "slices",
  "piece",
  "pieces",
  "bunch",
  "bunches",
  "sprig",
  "sprigs",
  "can",
  "cans",
  "package",
  "packages",
  "stick",
  "sticks",
  "pint",
  "pints",
  "quart",
  "quarts",
  "gallon",
  "gallons",
  "handful",
  "handfuls",
]);

const GROUP_IMAGE_FALLBACK: Record<RecipeGroupId, string> = {
  breakfast:
    "https://images.unsplash.com/photo-1493770348161-369560ae357d?auto=format&fit=crop&w=700&q=80",
  lunch:
    "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80",
  dinner:
    "https://images.unsplash.com/photo-1481931098730-318b6f776db0?auto=format&fit=crop&w=700&q=80",
};

const GROUP_TAG_FALLBACK: Record<RecipeGroupId, string> = {
  breakfast: "High-protein",
  lunch: "Meal prep",
  dinner: "Comfort",
};

const GROUP_SUBTITLE: Record<RecipeGroupId, string> = {
  breakfast: "Morning fuel with balanced texture and flavor.",
  lunch: "Midday meal built for energy and flexibility.",
  dinner: "Cozy plate designed for end-of-day satisfaction.",
};

const isFractionToken = (value: string) => /^\d+\/\d+$/.test(value);

const parseNumericToken = (value: string): number | null => {
  const normalized = value.trim();

  if (/^\d+(?:\.\d+)?$/.test(normalized)) {
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (isFractionToken(normalized)) {
    const [numeratorRaw, denominatorRaw] = normalized.split("/");
    const numerator = Number.parseFloat(numeratorRaw ?? "");
    const denominator = Number.parseFloat(denominatorRaw ?? "");
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
      return null;
    }

    return numerator / denominator;
  }

  return null;
};

const parseLeadingQuantity = (tokens: string[]) => {
  if (tokens.length === 0) {
    return {
      quantity: null,
      consumed: 0,
    };
  }

  const first = parseNumericToken(tokens[0] ?? "");
  if (first === null) {
    return {
      quantity: null,
      consumed: 0,
    };
  }

  if (tokens.length > 1) {
    const second = parseNumericToken(tokens[1] ?? "");
    if (second !== null && isFractionToken(tokens[1] ?? "")) {
      return {
        quantity: first + second,
        consumed: 2,
      };
    }
  }

  return {
    quantity: first,
    consumed: 1,
  };
};

const normalizeUnit = (value: string) =>
  cleanText(value)
    .toLowerCase()
    .replace(/[^a-z]+/g, "");

const buildAmountLabel = (quantity: number | null, unit: string | null) => {
  if (!Number.isFinite(quantity)) {
    return "to taste";
  }

  const renderedQuantity = Number.isInteger(quantity as number)
    ? String(quantity)
    : String(Math.round((quantity as number) * 100) / 100);

  if (!unit) {
    return `${renderedQuantity} unit`;
  }

  return `${renderedQuantity} ${unit}`;
};

export const parseIngredientLine = (ingredientLine: string): ParsedIngredient => {
  const raw = cleanText(ingredientLine);
  if (!raw) {
    return {
      raw: ingredientLine,
      name: "ingredient",
      amountLabel: "to taste",
      quantity: null,
      unit: null,
    };
  }

  const tokens = raw.split(" ").filter(Boolean);
  const quantityInfo = parseLeadingQuantity(tokens);

  let tokenIndex = quantityInfo.consumed;
  let unit: string | null = null;
  if (tokenIndex < tokens.length) {
    const candidateUnit = normalizeUnit(tokens[tokenIndex] ?? "");
    if (UNIT_ALIASES.has(candidateUnit)) {
      unit = candidateUnit;
      tokenIndex += 1;
    }
  }

  const name = cleanText(tokens.slice(tokenIndex).join(" ")) || raw;

  return {
    raw,
    name,
    amountLabel: buildAmountLabel(quantityInfo.quantity, unit),
    quantity: quantityInfo.quantity,
    unit,
  };
};

const COMPONENT_BASE_KEYWORDS = [
  "rice",
  "bread",
  "pasta",
  "noodle",
  "potato",
  "oat",
  "flour",
  "grain",
  "tortilla",
  "bean",
  "lentil",
  "quinoa",
  "couscous",
];

const COMPONENT_PROTEIN_KEYWORDS = [
  "egg",
  "chicken",
  "beef",
  "pork",
  "salmon",
  "fish",
  "tofu",
  "turkey",
  "shrimp",
  "yogurt",
  "cheese",
  "milk",
  "protein",
];

const SHOPPING_PRODUCE_KEYWORDS = [
  "onion",
  "garlic",
  "lettuce",
  "spinach",
  "pepper",
  "tomato",
  "carrot",
  "broccoli",
  "cabbage",
  "potato",
  "apple",
  "banana",
  "lime",
  "lemon",
  "herb",
  "cilantro",
  "parsley",
  "avocado",
  "mushroom",
];

const SHOPPING_DAIRY_KEYWORDS = [
  "milk",
  "cream",
  "butter",
  "cheese",
  "yogurt",
  "parmesan",
  "mozzarella",
  "feta",
  "egg",
];

const includesKeyword = (value: string, keywords: string[]) =>
  keywords.some((keyword) => value.includes(keyword));

const categorizeComponent = (name: string) => {
  const normalized = normalizeIngredientText(name);
  if (includesKeyword(normalized, COMPONENT_PROTEIN_KEYWORDS)) {
    return "Protein";
  }

  if (includesKeyword(normalized, COMPONENT_BASE_KEYWORDS)) {
    return "Base";
  }

  return "Flavor accents";
};

const categorizeShopping = (name: string) => {
  const normalized = normalizeIngredientText(name);
  if (includesKeyword(normalized, SHOPPING_DAIRY_KEYWORDS)) {
    return "Dairy";
  }

  if (includesKeyword(normalized, SHOPPING_PRODUCE_KEYWORDS)) {
    return "Produce";
  }

  return "Pantry";
};

const buildIngredientSections = (ingredients: ParsedIngredient[]) => {
  const componentSections: Record<string, NormalizedIngredientSection> = {
    Base: { title: "Base", items: [] },
    Protein: { title: "Protein", items: [] },
    "Flavor accents": { title: "Flavor accents", items: [] },
  };

  const shoppingSections: Record<string, { title: string; items: Array<{ name: string; amount: string }> }> = {
    Produce: { title: "Produce", items: [] },
    Dairy: { title: "Dairy", items: [] },
    Pantry: { title: "Pantry", items: [] },
  };

  for (const ingredient of ingredients) {
    const componentCategory = categorizeComponent(ingredient.name);
    componentSections[componentCategory]?.items.push({
      name: ingredient.name,
      amount: ingredient.amountLabel,
      tags: [componentCategory.toLowerCase()],
    });

    const shoppingCategory = categorizeShopping(ingredient.name);
    shoppingSections[shoppingCategory]?.items.push({
      name: ingredient.name,
      amount: ingredient.amountLabel,
    });
  }

  const components = Object.values(componentSections).filter((section) => section.items.length > 0);
  const shopping = Object.values(shoppingSections).filter((section) => section.items.length > 0);

  return {
    components:
      components.length > 0
        ? components
        : [
            {
              title: "Base",
              items: [
                {
                  name: "mixed ingredients",
                  amount: "1 batch",
                  tags: ["base"],
                },
              ],
            },
          ],
    shopping:
      shopping.length > 0
        ? shopping
        : [
            {
              title: "Pantry",
              items: [{ name: "mixed ingredients", amount: "1 batch" }],
            },
          ],
  };
};

const toSentenceSummary = (value: string) => {
  const cleaned = cleanText(value);
  if (!cleaned) {
    return "A balanced recipe imported into your collection.";
  }

  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0];
  return cleanText(firstSentence || cleaned).slice(0, 240);
};

const buildMethodSteps = (instructions: string[], ingredientPreview: string) => {
  const actionBlocks = mergeInstructionsIntoActionBlocks(instructions);
  if (actionBlocks.length === 0) {
    return [
      {
        title: "Prep ingredients",
        body: ingredientPreview
          ? `Prepare ${ingredientPreview} and organize your cooking station.`
          : "Prepare your ingredients and organize your cooking station.",
      },
      {
        title: "Cook and season",
        body: "Cook the main ingredients, layering flavor as you go.",
      },
      {
        title: "Finish and serve",
        body: "Taste, adjust seasoning, and serve while warm.",
      },
    ];
  }

  return actionBlocks;
};

const estimateDisplayTime = (candidate: SourceRecipeCandidate) => {
  if (typeof candidate.timeMinutes === "number" && Number.isFinite(candidate.timeMinutes)) {
    const clamped = Math.max(10, Math.min(180, Math.round(candidate.timeMinutes)));
    return `${clamped} min`;
  }

  const ingredientFactor = Math.min(candidate.ingredients.length, 12);
  const instructionFactor = Math.min(candidate.instructions.length, 12);
  const minutes = 10 + ingredientFactor * 2 + instructionFactor * 4;
  const rounded = Math.max(10, Math.round(minutes / 5) * 5);

  return `${rounded} min`;
};

const normalizeServings = (servingsText: string | null) => {
  const cleaned = cleanText(servingsText ?? "");
  if (!cleaned) {
    return "4 servings";
  }

  if (/serving/i.test(cleaned)) {
    return cleaned;
  }

  const numberMatch = cleaned.match(/\d+(?:\.\d+)?/);
  if (numberMatch) {
    const parsed = Number.parseFloat(numberMatch[0] ?? "");
    if (Number.isFinite(parsed) && parsed > 0) {
      return `${parsed} ${parsed === 1 ? "serving" : "servings"}`;
    }
  }

  return "4 servings";
};

const dedupeTags = (tags: string[]) => {
  const map = new Map<string, string>();

  tags
    .map((tag) => cleanText(tag))
    .filter(Boolean)
    .forEach((tag) => {
      const key = tag.toLowerCase();
      if (!map.has(key)) {
        map.set(key, tag);
      }
    });

  return Array.from(map.values());
};

const choosePrimaryTag = (tags: string[], groupId: RecipeGroupId) => {
  const cleaned = dedupeTags(tags);
  return cleaned[0] ?? GROUP_TAG_FALLBACK[groupId];
};

export type NormalizeRecipeOptions = {
  lookupIngredient?: IngredientLookup;
};

export const normalizeSourceRecipe = async (
  candidate: SourceRecipeCandidate,
  options: NormalizeRecipeOptions = {}
): Promise<NormalizedRecipeDraft | null> => {
  const name = cleanText(candidate.name);
  if (!name) {
    return null;
  }

  const parsedIngredients = candidate.ingredients
    .map((ingredientLine) => parseIngredientLine(ingredientLine))
    .filter((ingredient) => cleanText(ingredient.name).length > 0);

  const groupId = mapRecipeGroup({
    name,
    tags: candidate.tags,
    categoryHints: candidate.categoryHints,
    ingredients: candidate.ingredients,
    instructions: candidate.instructions,
  });

  const { components, shopping } = buildIngredientSections(parsedIngredients);
  const ingredientPreview = parsedIngredients
    .slice(0, 3)
    .map((ingredient) => ingredient.name)
    .join(", ");

  const method = buildMethodSteps(candidate.instructions, ingredientPreview);
  const summary = toSentenceSummary(candidate.summary ?? method[0]?.body ?? "");

  const lookupIngredient = options.lookupIngredient ?? createNullIngredientLookup();
  const nutritionEstimate = await estimateNutritionFromIngredients(parsedIngredients, lookupIngredient);

  const detailTags = dedupeTags([
    ...candidate.tags,
    GROUP_TAG_FALLBACK[groupId],
    nutritionEstimate.confidence === "high" ? "Nutrition mapped" : "Estimated nutrition",
  ]);

  const primaryTag = choosePrimaryTag(detailTags, groupId);

  return {
    source: candidate.source,
    sourceName: candidate.sourceName,
    sourceUrl: candidate.sourceUrl,
    licenseNote: candidate.licenseNote,
    name,
    time: estimateDisplayTime(candidate),
    tag: primaryTag,
    image: cleanText(candidate.image ?? "") || GROUP_IMAGE_FALLBACK[groupId],
    category: groupId,
    groupId,
    detail: {
      subtitle: GROUP_SUBTITLE[groupId],
      summary,
      servings: normalizeServings(candidate.servingsText),
      tags: detailTags,
      creator: cleanText(candidate.creator ?? "") || `${candidate.sourceName} contributor`,
      photo: `Source: ${candidate.sourceName}`,
      intro: cleanText(candidate.intro ?? "") || summary,
      components,
      shopping,
      method,
      nutrition: nutritionEstimate.nutrition,
    },
  };
};
