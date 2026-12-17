import { cleanText, countWholePhraseMatches } from "../../../shared/text.js";
import {
  type CategoryTemplate,
  type RecipeGroupId,
  type RecipeGroupRecord,
} from "../types.js";

const BREAKFAST_KEYWORDS = [
  "breakfast",
  "brunch",
  "pancake",
  "waffle",
  "oat",
  "granola",
  "omelette",
  "omelet",
  "egg",
  "yogurt",
  "porridge",
  "smoothie",
  "toast",
  "bagel",
  "muffin",
  "crepe",
  "frittata",
  "hash",
];

const LUNCH_KEYWORDS = [
  "lunch",
  "salad",
  "sandwich",
  "wrap",
  "soup",
  "bowl",
  "taco",
  "quesadilla",
  "burger",
  "slaw",
  "pita",
  "noodle bowl",
  "grain bowl",
  "rice bowl",
];

export const RECIPE_GROUPS: RecipeGroupRecord[] = [
  {
    id: "breakfast",
    title: "Breakfast favorites",
    description: "Bright, quick, and full of protein.",
  },
  {
    id: "lunch",
    title: "Lunch lineup",
    description: "Midday meals that travel well.",
  },
  {
    id: "dinner",
    title: "Dinner specials",
    description: "Cozy plates for the end of the day.",
  },
];

export const CATEGORY_TEMPLATES: Record<RecipeGroupId, CategoryTemplate> = {
  breakfast: {
    name: "Breakfast",
    tone: "sunrise",
    images: [
      "https://images.unsplash.com/photo-1493770348161-369560ae357d?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1484723091739-30a097e8f929?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1506084868230-bb9d95c24759?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=500&q=80",
    ],
  },
  lunch: {
    name: "Lunch",
    tone: "harvest",
    images: [
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1546069901-eacef0df6022?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=500&q=80",
    ],
  },
  dinner: {
    name: "Dinner",
    tone: "midnight",
    images: [
      "https://images.unsplash.com/photo-1481931098730-318b6f776db0?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1528712306091-ed0763094c98?auto=format&fit=crop&w=500&q=80",
    ],
  },
};

const normalizeForScoring = (value: string) =>
  cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ");

const scoreKeywords = (haystack: string, keywords: string[]) => {
  if (!haystack.trim()) {
    return 0;
  }

  return keywords.reduce((score, keyword) => score + countWholePhraseMatches(haystack, keyword), 0);
};

export type GroupMappingInput = {
  name: string;
  tags?: string[];
  categoryHints?: string[];
  ingredients?: string[];
  instructions?: string[];
};

export const mapRecipeGroup = (input: GroupMappingInput): RecipeGroupId => {
  const fields = [
    input.name,
    ...(input.tags ?? []),
    ...(input.categoryHints ?? []),
    ...(input.ingredients ?? []),
    ...(input.instructions ?? []).slice(0, 3),
  ]
    .map((value) => normalizeForScoring(value))
    .filter(Boolean);

  const haystack = fields.join(" ");

  const breakfastScore = scoreKeywords(haystack, BREAKFAST_KEYWORDS);
  const lunchScore = scoreKeywords(haystack, LUNCH_KEYWORDS);

  if (breakfastScore > lunchScore && breakfastScore > 0) {
    return "breakfast";
  }

  if (lunchScore > breakfastScore && lunchScore > 0) {
    return "lunch";
  }

  if (breakfastScore > 0 && lunchScore > 0) {
    return breakfastScore >= lunchScore ? "breakfast" : "lunch";
  }

  return "dinner";
};
