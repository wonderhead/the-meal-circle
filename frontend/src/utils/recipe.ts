import type {
  IngredientSection,
  MethodStep,
  NutritionFacts,
  Recipe,
  RecipeGroupId,
  SearchMatch,
  ShoppingSection,
} from "../types/recipe";

export const normalizeKey = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");

export const normalizeSearchText = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const getSearchMatches = (recipes: Recipe[], normalizedQuery: string) => {
  if (!normalizedQuery) {
    return [];
  }

  return recipes
    .map((recipe) => {
      const normalizedName = normalizeSearchText(recipe.name);
      const matchIndex = normalizedName.indexOf(normalizedQuery);

      if (matchIndex === -1) {
        return null;
      }

      return {
        recipe,
        normalizedName,
        matchIndex,
        startsWith: normalizedName.startsWith(normalizedQuery),
      } satisfies SearchMatch;
    })
    .filter((entry): entry is SearchMatch => entry !== null)
    .sort((a, b) => {
      if (a.startsWith !== b.startsWith) {
        return a.startsWith ? -1 : 1;
      }

      if (a.matchIndex !== b.matchIndex) {
        return a.matchIndex - b.matchIndex;
      }

      if (a.normalizedName.length !== b.normalizedName.length) {
        return a.normalizedName.length - b.normalizedName.length;
      }

      return a.recipe.name.localeCompare(b.recipe.name);
    })
    .map((entry) => entry.recipe);
};

export const parseServingCount = (servings: string | undefined) => {
  if (!servings) {
    return 1;
  }

  const match = servings.match(/(\d+(?:\.\d+)?)/);
  const parsed = match ? Number.parseFloat(match[1]) : Number.NaN;

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
};

export const scaleNutrition = (
  nutrition: NutritionFacts,
  factor: number
): NutritionFacts => ({
  calories: nutrition.calories * factor,
  carbs: nutrition.carbs * factor,
  fat: nutrition.fat * factor,
  protein: nutrition.protein * factor,
});

export const formatNutritionValue = (value: number) => {
  if (!Number.isFinite(value)) {
    return "--";
  }

  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1);
};

type MeasurementOption = {
  value: string;
  label: string;
  short: string;
  plural?: string;
  grams: number;
};

export const MEASUREMENT_OPTIONS = [
  { value: "unit", label: "Unit", short: "unit", plural: "units", grams: 50 },
  { value: "tsp", label: "Teaspoon", short: "tsp", grams: 4.2 },
  { value: "tbsp", label: "Tablespoon", short: "tbsp", grams: 14.3 },
  { value: "cup", label: "Cup", short: "cup", plural: "cups", grams: 240 },
  { value: "fl-oz", label: "Fluid ounce", short: "fl oz", grams: 30 },
  { value: "oz", label: "Ounce", short: "oz", grams: 28.35 },
  { value: "lb", label: "Pound", short: "lb", grams: 453.6 },
  { value: "g", label: "Gram", short: "g", grams: 1 },
  { value: "kg", label: "Kilogram", short: "kg", grams: 1000 },
  { value: "ml", label: "Milliliter", short: "ml", grams: 1 },
  { value: "l", label: "Liter", short: "l", grams: 1000 },
  { value: "pinch", label: "Pinch", short: "pinch", plural: "pinches", grams: 0.4 },
  { value: "dash", label: "Dash", short: "dash", plural: "dashes", grams: 0.6 },
  { value: "clove", label: "Clove", short: "clove", plural: "cloves", grams: 5 },
  { value: "slice", label: "Slice", short: "slice", plural: "slices", grams: 30 },
  { value: "piece", label: "Piece", short: "piece", plural: "pieces", grams: 50 },
  { value: "bunch", label: "Bunch", short: "bunch", plural: "bunches", grams: 70 },
  { value: "sprig", label: "Sprig", short: "sprig", plural: "sprigs", grams: 2 },
  { value: "can", label: "Can", short: "can", plural: "cans", grams: 400 },
  { value: "package", label: "Package", short: "package", plural: "packages", grams: 250 },
  { value: "stick", label: "Stick", short: "stick", plural: "sticks", grams: 113 },
  { value: "pint", label: "Pint", short: "pt", grams: 473 },
  { value: "quart", label: "Quart", short: "qt", grams: 946 },
  { value: "gallon", label: "Gallon", short: "gal", grams: 3785 },
  { value: "handful", label: "Handful", short: "handful", plural: "handfuls", grams: 30 },
] as const satisfies MeasurementOption[];

export type MeasurementUnit = (typeof MEASUREMENT_OPTIONS)[number]["value"];

export type IngredientDraft = {
  fdcId?: number;
  name: string;
  amount: number;
  unit: MeasurementUnit;
};

export type RecipeDraftMethodStep = {
  title: string;
  body: string;
};

export type RecipeDraft = {
  name: string;
  description: string;
  tip: string;
  servings: number;
  tags: string[];
  ingredients: IngredientDraft[];
  steps: RecipeDraftMethodStep[];
  categories: RecipeGroupId[];
};

type ComponentCategory = "Base" | "Protein" | "Flavor accents";
type ShoppingCategory = "Produce" | "Dairy" | "Pantry";

const MEASUREMENT_LOOKUP = Object.fromEntries(
  MEASUREMENT_OPTIONS.map((option) => [option.value, option])
) as Record<MeasurementUnit, MeasurementOption>;

const formatAmountValue = (value: number) => {
  if (!Number.isFinite(value)) {
    return "--";
  }

  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? rounded.toString() : rounded.toString();
};

export const formatIngredientAmount = (amount: number, unit: MeasurementUnit) => {
  const meta = MEASUREMENT_LOOKUP[unit];
  if (!meta) {
    return formatAmountValue(amount);
  }

  const value = formatAmountValue(amount);
  const label = amount === 1 ? meta.short : meta.plural ?? meta.short;
  return `${value} ${label}`;
};

type RecipeImageEntry = {
  keywords: string[];
  images: string[];
};

const RECIPE_IMAGE_LIBRARY: RecipeImageEntry[] = [
  {
    keywords: ["salmon", "fish", "seafood"],
    images: [
      "https://images.unsplash.com/photo-1528712306091-ed0763094c98?auto=format&fit=crop&w=700&q=80",
    ],
  },
  {
    keywords: ["chicken", "poultry", "roast"],
    images: [
      "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=700&q=80",
    ],
  },
  {
    keywords: ["steak", "beef", "lamb", "pork"],
    images: [
      "https://images.unsplash.com/photo-1481931098730-318b6f776db0?auto=format&fit=crop&w=700&q=80",
    ],
  },
  {
    keywords: ["soup", "stew", "broth", "chowder"],
    images: [
      "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=700&q=80",
    ],
  },
  {
    keywords: ["pasta", "noodle", "spaghetti"],
    images: [
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=700&q=80",
    ],
  },
  {
    keywords: ["salad", "bowl", "grain", "vegetable", "veggie", "greens"],
    images: [
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80",
      "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=700&q=80",
      "https://images.unsplash.com/photo-1546069901-eacef0df6022?auto=format&fit=crop&w=700&q=80",
    ],
  },
  {
    keywords: ["toast", "sandwich", "bread"],
    images: [
      "https://images.unsplash.com/photo-1506084868230-bb9d95c24759?auto=format&fit=crop&w=700&q=80",
    ],
  },
  {
    keywords: ["breakfast", "oat", "granola", "yogurt", "egg"],
    images: [
      "https://images.unsplash.com/photo-1493770348161-369560ae357d?auto=format&fit=crop&w=700&q=80",
      "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=700&q=80",
    ],
  },
];

const FALLBACK_RECIPE_IMAGES = RECIPE_IMAGE_LIBRARY.flatMap((entry) => entry.images);

const RECIPE_IMAGE_STOPWORDS = new Set([
  "and",
  "with",
  "the",
  "a",
  "an",
  "of",
  "for",
  "style",
  "glazed",
  "roasted",
  "grilled",
  "seared",
  "braised",
  "crispy",
  "spicy",
  "sweet",
  "savory",
  "herb",
  "herbed",
  "simple",
]);

const hashString = (value: string) => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
};

const normalizeRecipeTokens = (name: string) => {
  const normalized = normalizeSearchText(name);
  return normalized
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 1 && !RECIPE_IMAGE_STOPWORDS.has(token));
};

export const buildRecipeImageUrl = (name: string) => {
  const tokens = normalizeRecipeTokens(name);
  const normalizedName = tokens.join(" ");

  const bestMatch = RECIPE_IMAGE_LIBRARY.reduce<{
    entry: RecipeImageEntry | null;
    score: number;
  }>(
    (best, entry) => {
      const score = entry.keywords.reduce((total, keyword) => {
        if (normalizedName.includes(keyword)) {
          return total + 1;
        }
        return total;
      }, 0);

      if (score > best.score) {
        return {
          entry,
          score,
        };
      }

      return best;
    },
    {
      entry: null,
      score: 0,
    }
  );

  if (bestMatch.entry && bestMatch.score > 0) {
    const choiceIndex = hashString(normalizedName) % bestMatch.entry.images.length;
    return bestMatch.entry.images[choiceIndex];
  }

  if (tokens.length > 0) {
    const query = encodeURIComponent(`${tokens.slice(0, 3).join(" ")} recipe food`);
    return `https://source.unsplash.com/1600x900/?${query}`;
  }

  if (FALLBACK_RECIPE_IMAGES.length > 0) {
    const choiceIndex = hashString(name) % FALLBACK_RECIPE_IMAGES.length;
    return FALLBACK_RECIPE_IMAGES[choiceIndex];
  }

  return "https://images.unsplash.com/photo-1493770348161-369560ae357d?auto=format&fit=crop&w=700&q=80";
};


const COMPONENT_KEYWORDS = {
  base: [
    "bread",
    "rice",
    "pasta",
    "noodle",
    "quinoa",
    "couscous",
    "oat",
    "oats",
    "potato",
    "tortilla",
    "polenta",
    "flour",
    "granola",
    "grain",
    "bagel",
    "pita",
  ],
  protein: [
    "chicken",
    "turkey",
    "beef",
    "pork",
    "lamb",
    "salmon",
    "tuna",
    "fish",
    "shrimp",
    "prawn",
    "crab",
    "egg",
    "tofu",
    "tempeh",
    "seitan",
    "bean",
    "beans",
    "lentil",
    "lentils",
    "chickpea",
    "chickpeas",
    "yogurt",
    "cheese",
  ],
  flavor: [
    "garlic",
    "onion",
    "shallot",
    "ginger",
    "chili",
    "pepper",
    "paprika",
    "cumin",
    "coriander",
    "turmeric",
    "cinnamon",
    "nutmeg",
    "clove",
    "oregano",
    "basil",
    "thyme",
    "rosemary",
    "parsley",
    "cilantro",
    "dill",
    "mint",
    "chive",
    "salt",
    "vinegar",
    "lemon",
    "lime",
    "soy",
    "miso",
    "mustard",
    "honey",
    "syrup",
    "sauce",
    "spice",
  ],
};

const SHOPPING_KEYWORDS = {
  produce: [
    "apple",
    "banana",
    "berry",
    "broccoli",
    "cabbage",
    "carrot",
    "cauliflower",
    "celery",
    "cucumber",
    "eggplant",
    "garlic",
    "ginger",
    "kale",
    "lemon",
    "lime",
    "mango",
    "mushroom",
    "onion",
    "pepper",
    "potato",
    "spinach",
    "tomato",
    "zucchini",
    "lettuce",
    "herb",
    "basil",
    "parsley",
    "cilantro",
    "dill",
    "thyme",
    "rosemary",
    "mint",
    "greens",
    "avocado",
  ],
  dairy: [
    "milk",
    "cream",
    "yogurt",
    "butter",
    "cheese",
    "parmesan",
    "mozzarella",
    "cheddar",
    "feta",
    "sour cream",
    "ghee",
  ],
};

const PANTRY_OVERRIDE = [
  "powder",
  "dried",
  "ground",
  "seasoning",
  "flakes",
  "paste",
  "canned",
  "jar",
  "bottle",
];

const FLAVOR_UNITS = new Set<MeasurementUnit>(["tsp", "tbsp", "pinch", "dash"]);

const normalizeIngredientName = (name: string) => name.toLowerCase();

const includesKeyword = (name: string, keywords: string[]) =>
  keywords.some((keyword) => name.includes(keyword));

const categorizeComponent = (ingredient: IngredientDraft): ComponentCategory => {
  const normalized = normalizeIngredientName(ingredient.name);

  if (includesKeyword(normalized, COMPONENT_KEYWORDS.protein)) {
    return "Protein";
  }

  if (includesKeyword(normalized, COMPONENT_KEYWORDS.base)) {
    return "Base";
  }

  if (
    includesKeyword(normalized, COMPONENT_KEYWORDS.flavor) ||
    FLAVOR_UNITS.has(ingredient.unit)
  ) {
    return "Flavor accents";
  }

  return "Base";
};

const categorizeShopping = (ingredient: IngredientDraft): ShoppingCategory => {
  const normalized = normalizeIngredientName(ingredient.name);
  const isPantryOverride = includesKeyword(normalized, PANTRY_OVERRIDE);

  if (includesKeyword(normalized, SHOPPING_KEYWORDS.dairy)) {
    return "Dairy";
  }

  if (!isPantryOverride && includesKeyword(normalized, SHOPPING_KEYWORDS.produce)) {
    return "Produce";
  }

  return "Pantry";
};

const deriveIngredientTags = (ingredient: IngredientDraft, component: ComponentCategory) => {
  const normalized = normalizeIngredientName(ingredient.name);
  const tags: string[] = [];

  if (component === "Protein") {
    tags.push("protein");
  }

  if (includesKeyword(normalized, ["oil", "butter", "ghee", "cream"])) {
    tags.push("fat");
  }

  if (includesKeyword(normalized, ["bread", "rice", "pasta", "oat", "potato", "grain", "flour"])) {
    tags.push("starchy");
  }

  if (includesKeyword(normalized, COMPONENT_KEYWORDS.flavor)) {
    tags.push("aromatic");
  }

  return tags.length ? Array.from(new Set(tags)) : undefined;
};

type NutritionProfile = {
  calories: number;
  carbs: number;
  fat: number;
  protein: number;
  per: "g" | "unit";
  amount: number;
};

const NUTRITION_PROFILES: Array<{ match: string[]; profile: NutritionProfile }> = [
  {
    match: ["olive oil", "oil", "butter", "ghee"],
    profile: { calories: 884, carbs: 0, fat: 100, protein: 0, per: "g", amount: 100 },
  },
  {
    match: ["sugar", "honey", "syrup", "maple"],
    profile: { calories: 387, carbs: 100, fat: 0, protein: 0, per: "g", amount: 100 },
  },
  {
    match: ["milk", "cream", "yogurt"],
    profile: { calories: 60, carbs: 5, fat: 3, protein: 3, per: "g", amount: 100 },
  },
  {
    match: ["cheese", "parmesan", "cheddar", "mozzarella", "feta"],
    profile: { calories: 350, carbs: 4, fat: 28, protein: 25, per: "g", amount: 100 },
  },
  {
    match: ["egg"],
    profile: { calories: 72, carbs: 0.4, fat: 5, protein: 6, per: "unit", amount: 1 },
  },
  {
    match: ["chicken", "turkey"],
    profile: { calories: 165, carbs: 0, fat: 3.6, protein: 31, per: "g", amount: 100 },
  },
  {
    match: ["beef", "pork", "lamb", "sausage", "bacon"],
    profile: { calories: 250, carbs: 0, fat: 17, protein: 26, per: "g", amount: 100 },
  },
  {
    match: ["salmon", "tuna", "fish", "shrimp", "prawn", "crab"],
    profile: { calories: 200, carbs: 0, fat: 12, protein: 22, per: "g", amount: 100 },
  },
  {
    match: ["tofu", "tempeh", "seitan"],
    profile: { calories: 144, carbs: 3, fat: 9, protein: 16, per: "g", amount: 100 },
  },
  {
    match: ["bean", "beans", "lentil", "lentils", "chickpea", "chickpeas"],
    profile: { calories: 150, carbs: 27, fat: 1, protein: 9, per: "g", amount: 100 },
  },
  {
    match: ["rice", "pasta", "noodle", "bread", "oat", "quinoa", "couscous", "tortilla"],
    profile: { calories: 130, carbs: 28, fat: 0.5, protein: 3, per: "g", amount: 100 },
  },
  {
    match: ["potato", "sweet potato", "yam"],
    profile: { calories: 86, carbs: 20, fat: 0.1, protein: 2, per: "g", amount: 100 },
  },
  {
    match: ["nuts", "almond", "walnut", "peanut", "cashew", "pistachio"],
    profile: { calories: 600, carbs: 20, fat: 50, protein: 20, per: "g", amount: 100 },
  },
  {
    match: ["avocado"],
    profile: { calories: 160, carbs: 9, fat: 15, protein: 2, per: "g", amount: 100 },
  },
  {
    match: [
      "tomato",
      "onion",
      "garlic",
      "pepper",
      "carrot",
      "broccoli",
      "spinach",
      "kale",
      "lettuce",
      "mushroom",
      "zucchini",
      "cucumber",
      "celery",
      "herb",
      "basil",
      "parsley",
      "cilantro",
      "dill",
      "thyme",
      "rosemary",
      "mint",
    ],
    profile: { calories: 25, carbs: 5, fat: 0, protein: 2, per: "g", amount: 100 },
  },
  {
    match: ["apple", "banana", "berry", "strawberry", "blueberry", "lemon", "lime", "orange"],
    profile: { calories: 50, carbs: 13, fat: 0, protein: 1, per: "g", amount: 100 },
  },
];

const FALLBACK_NUTRITION: Record<ComponentCategory, NutritionProfile> = {
  Base: { calories: 130, carbs: 28, fat: 0.5, protein: 3, per: "g", amount: 100 },
  Protein: { calories: 165, carbs: 0, fat: 4, protein: 30, per: "g", amount: 100 },
  "Flavor accents": { calories: 20, carbs: 4, fat: 0, protein: 1, per: "g", amount: 100 },
};

const estimateIngredientGrams = (ingredient: IngredientDraft) => {
  const meta = MEASUREMENT_LOOKUP[ingredient.unit];
  if (!meta) {
    return 0;
  }

  return ingredient.amount * meta.grams;
};

const findNutritionProfile = (ingredient: IngredientDraft): NutritionProfile | null => {
  const normalized = normalizeIngredientName(ingredient.name);

  for (const { match, profile } of NUTRITION_PROFILES) {
    if (match.some((keyword) => normalized.includes(keyword))) {
      return profile;
    }
  }

  return null;
};

const estimateNutritionForIngredient = (ingredient: IngredientDraft): NutritionFacts => {
  const profile = findNutritionProfile(ingredient);
  const fallbackProfile = FALLBACK_NUTRITION[categorizeComponent(ingredient)];
  const activeProfile = profile ?? fallbackProfile;

  const grams = estimateIngredientGrams(ingredient);
  const factor =
    activeProfile.per === "unit"
      ? ingredient.amount / activeProfile.amount
      : grams > 0
        ? grams / activeProfile.amount
        : 0;

  return {
    calories: activeProfile.calories * factor,
    carbs: activeProfile.carbs * factor,
    fat: activeProfile.fat * factor,
    protein: activeProfile.protein * factor,
  };
};

export const buildIngredientSections = (ingredients: IngredientDraft[]) => {
  const componentSections: Record<ComponentCategory, IngredientSection> = {
    Base: { title: "Base", items: [] },
    Protein: { title: "Protein", items: [] },
    "Flavor accents": { title: "Flavor accents", items: [] },
  };

  const shoppingSections: Record<ShoppingCategory, ShoppingSection> = {
    Produce: { title: "Produce", items: [] },
    Dairy: { title: "Dairy", items: [] },
    Pantry: { title: "Pantry", items: [] },
  };

  const nutritionTotals: NutritionFacts = {
    calories: 0,
    carbs: 0,
    fat: 0,
    protein: 0,
  };

  ingredients.forEach((ingredient) => {
    const amount = formatIngredientAmount(ingredient.amount, ingredient.unit);
    const componentCategory = categorizeComponent(ingredient);
    const shoppingCategory = categorizeShopping(ingredient);
    const ingredientTags = deriveIngredientTags(ingredient, componentCategory);

    componentSections[componentCategory].items.push({
      name: ingredient.name,
      amount,
      tags: ingredientTags,
    });

    shoppingSections[shoppingCategory].items.push({
      name: ingredient.name,
      amount,
    });

    const nutrition = estimateNutritionForIngredient(ingredient);
    nutritionTotals.calories += nutrition.calories;
    nutritionTotals.carbs += nutrition.carbs;
    nutritionTotals.fat += nutrition.fat;
    nutritionTotals.protein += nutrition.protein;
  });

  return {
    components: Object.values(componentSections).filter((section) => section.items.length > 0),
    shopping: Object.values(shoppingSections).filter((section) => section.items.length > 0),
    nutrition: nutritionTotals,
  };
};

export const buildRecipeDetailFromDraft = (
  draft: RecipeDraft,
  nutritionOverride?: NutritionFacts
) => {
  const { components, shopping, nutrition } = buildIngredientSections(draft.ingredients);
  const servingsCount = Number.isFinite(draft.servings) && draft.servings > 0 ? draft.servings : 1;
  const descriptionText = draft.description.trim();
  const tipText = draft.tip.trim();
  const cleanedSteps = draft.steps
    .map((step) => ({
      title: step.title.trim(),
      body: step.body.trim(),
    }))
    .filter((step) => step.title.length > 0 && step.body.length > 0);
  const ingredientPreview = draft.ingredients
    .slice(0, 3)
    .map((ingredient) => ingredient.name)
    .join(", ");
  const method: MethodStep[] =
    cleanedSteps.length > 0
      ? cleanedSteps
      : [
          {
            title: "Prep the ingredients",
            body: ingredientPreview
              ? `Gather and prep ${ingredientPreview}.`
              : "Gather and prep your ingredients.",
          },
          {
            title: "Cook the base",
            body: "Build your base, then layer in proteins and finish with your flavor accents.",
          },
          {
            title: "Finish and serve",
            body: "Taste, adjust seasoning, and serve while warm.",
          },
        ];

  return {
    subtitle: "",
    summary: descriptionText,
    servings: `${servingsCount} ${servingsCount === 1 ? "serving" : "servings"}`,
    tags: draft.tags.length ? draft.tags : ["Custom"],
    creator: "The Meal Circle Test Kitchen",
    photo: "Photography by The Meal Circle",
    intro: tipText,
    components,
    shopping,
    method,
    nutrition: nutritionOverride ?? nutrition,
  };
};
