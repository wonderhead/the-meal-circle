type GroupId = "breakfast" | "lunch" | "dinner";

type IngredientItem = {
  name: string;
  amount: string;
  note?: string;
  tags?: string[];
};

type IngredientSection = {
  title: string;
  items: IngredientItem[];
};

type ShoppingItem = {
  name: string;
  amount: string;
};

type ShoppingSection = {
  title: string;
  items: ShoppingItem[];
};

type MethodStep = {
  title: string;
  body: string;
};

type NutritionFacts = {
  calories: number;
  carbs: number;
  fat: number;
  protein: number;
};

type RecipeDetail = {
  subtitle: string;
  summary: string;
  servings: string;
  tags: string[];
  creator: string;
  photo: string;
  intro: string;
  components: IngredientSection[];
  shopping: ShoppingSection[];
  method: MethodStep[];
  nutrition: NutritionFacts;
};

type RecipeCard = {
  name: string;
  time: string;
  tag: string;
  image: string;
};

type RecipeGroup = {
  id: GroupId;
  title: string;
  description: string;
  recipes: RecipeCard[];
};

type RecipeRecord = RecipeCard & {
  category: string;
  groupId: GroupId;
  detail: RecipeDetail;
};

export const categories = [
  {
    name: "Breakfast",
    count: 18,
    tone: "sunrise",
    images: [
      "https://images.unsplash.com/photo-1493770348161-369560ae357d?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1484723091739-30a097e8f929?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1506084868230-bb9d95c24759?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=500&q=80",
    ],
  },
  {
    name: "Lunch",
    count: 24,
    tone: "harvest",
    images: [
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1546069901-eacef0df6022?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=500&q=80",
    ],
  },
  {
    name: "Dinner",
    count: 30,
    tone: "midnight",
    images: [
      "https://images.unsplash.com/photo-1481931098730-318b6f776db0?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=80",
      "https://images.unsplash.com/photo-1528712306091-ed0763094c98?auto=format&fit=crop&w=500&q=80",
    ],
  },
];

export const recipeGroups: RecipeGroup[] = [
  {
    id: "breakfast",
    title: "Breakfast favorites",
    description: "Bright, quick, and full of protein.",
    recipes: [
      {
        name: "Crispy Herb Hash",
        time: "20 min",
        tag: "One-pan",
        image:
          "https://images.unsplash.com/photo-1493770348161-369560ae357d?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Citrus Yogurt Bowl",
        time: "10 min",
        tag: "No-cook",
        image:
          "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Smoky Egg Toast",
        time: "15 min",
        tag: "High-protein",
        image:
          "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Maple Oat Waffles",
        time: "25 min",
        tag: "Batch-cook",
        image:
          "https://images.unsplash.com/photo-1506084868230-bb9d95c24759?auto=format&fit=crop&w=700&q=80",
      },
    ],
  },
  {
    id: "lunch",
    title: "Lunch lineup",
    description: "Midday meals that travel well.",
    recipes: [
      {
        name: "Chili Lime Grain Bowl",
        time: "25 min",
        tag: "Meal prep",
        image:
          "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Roasted Veggie Wrap",
        time: "18 min",
        tag: "Fiber-rich",
        image:
          "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Crisp Caesar Salad",
        time: "15 min",
        tag: "Light",
        image:
          "https://images.unsplash.com/photo-1546069901-eacef0df6022?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Saffron Chickpea Soup",
        time: "35 min",
        tag: "Comfort",
        image:
          "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=700&q=80",
      },
    ],
  },
  {
    id: "dinner",
    title: "Dinner specials",
    description: "Cozy plates for the end of the day.",
    recipes: [
      {
        name: "Miso Glazed Salmon",
        time: "30 min",
        tag: "Omega-3",
        image:
          "https://images.unsplash.com/photo-1481931098730-318b6f776db0?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Braised Mushroom Ragu",
        time: "45 min",
        tag: "Veggie",
        image:
          "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Harissa Roasted Chicken",
        time: "40 min",
        tag: "Family",
        image:
          "https://images.unsplash.com/photo-1528712306091-ed0763094c98?auto=format&fit=crop&w=700&q=80",
      },
      {
        name: "Garlic Butter Steak",
        time: "35 min",
        tag: "Classic",
        image:
          "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=700&q=80",
      },
    ],
  },
];

const recipeDetailTemplates: Record<GroupId, RecipeDetail> = {
  breakfast: {
    subtitle: "Bright, quick, and built for calm mornings.",
    summary: "A cozy breakfast plate with crisp edges and creamy balance.",
    servings: "2 servings",
    tags: ["Feel good", "Under 30 min", "High protein"],
    creator: "The Meal Circle Test Kitchen",
    photo: "Photography by The Meal Circle",
    intro:
      "A simple breakfast built for repeat mornings. Keep the textures varied - warm, creamy, and crunchy - and season as you go.",
    components: [
      {
        title: "Base",
        items: [
          { name: "sourdough or oats", amount: "1 cup", tags: ["starchy"] },
          { name: "olive oil or butter", amount: "1 tsp", tags: ["fat"] },
          { name: "sea salt", amount: "to taste", tags: ["salty"] },
        ],
      },
      {
        title: "Protein",
        items: [
          { name: "eggs or Greek yogurt", amount: "2 or 1/2 cup", tags: ["protein"] },
          { name: "toasted nuts", amount: "2 tbsp", tags: ["crunch"] },
        ],
      },
      {
        title: "Flavor accents",
        items: [
          { name: "citrus zest", amount: "pinch", tags: ["bright"] },
          { name: "fresh herbs", amount: "small handful", tags: ["fresh"] },
          { name: "smoked paprika", amount: "1/2 tsp", tags: ["warm"] },
        ],
      },
    ],
    shopping: [
      {
        title: "Produce",
        items: [
          { name: "citrus", amount: "1" },
          { name: "fresh herbs", amount: "1 bunch" },
          { name: "berries or greens", amount: "1 cup" },
        ],
      },
      {
        title: "Dairy",
        items: [
          { name: "eggs", amount: "2" },
          { name: "Greek yogurt", amount: "1/2 cup" },
        ],
      },
      {
        title: "Pantry",
        items: [
          { name: "oats or sourdough", amount: "1 cup" },
          { name: "olive oil", amount: "1 tbsp" },
          { name: "smoked paprika", amount: "1 tsp" },
        ],
      },
    ],
    method: [
      {
        title: "Warm the base",
        body:
          "Toast or warm the base until lightly crisp. Season with a pinch of salt and keep it warm while you prep the toppings.",
      },
      {
        title: "Build the protein layer",
        body:
          "Cook the eggs gently or whisk the yogurt until smooth. Add a squeeze of citrus and season to taste.",
      },
      {
        title: "Finish with crunch",
        body:
          "Add herbs, nuts, and a dusting of spices. Taste, adjust the salt, and serve immediately.",
      },
    ],
    nutrition: {
      calories: 480,
      carbs: 52,
      fat: 18,
      protein: 28,
    },
  },
  lunch: {
    subtitle: "Midday fuel that stays bright and balanced.",
    summary: "A flexible lunch built for travel and quick assembly.",
    servings: "2 servings",
    tags: ["Meal prep", "Fiber rich", "Under 1 hour"],
    creator: "The Meal Circle Test Kitchen",
    photo: "Photography by The Meal Circle",
    intro:
      "Layer the textures in a way that keeps the greens crisp and the grains tender. Keep the dressing on the side until serving.",
    components: [
      {
        title: "Base",
        items: [
          { name: "grains or greens", amount: "2 cups", tags: ["fresh"] },
          { name: "roasted or raw veg", amount: "1 1/2 cups", tags: ["color"] },
        ],
      },
      {
        title: "Protein",
        items: [
          { name: "beans or chicken", amount: "1 cup", tags: ["protein"] },
          { name: "avocado", amount: "1/2", tags: ["creamy"] },
        ],
      },
      {
        title: "Dressing",
        items: [
          { name: "olive oil", amount: "1 tbsp", tags: ["fat"] },
          { name: "citrus or vinegar", amount: "1 tbsp", tags: ["tangy"] },
          { name: "chili or herbs", amount: "pinch", tags: ["spicy"] },
        ],
      },
    ],
    shopping: [
      {
        title: "Produce",
        items: [
          { name: "leafy greens", amount: "2 cups" },
          { name: "bell pepper", amount: "1" },
          { name: "cucumber or tomato", amount: "1 cup" },
          { name: "avocado", amount: "1" },
        ],
      },
      {
        title: "Protein",
        items: [
          { name: "beans or chicken", amount: "1 cup" },
          { name: "feta or pepitas", amount: "1/4 cup" },
        ],
      },
      {
        title: "Pantry",
        items: [
          { name: "grains", amount: "1 cup" },
          { name: "olive oil", amount: "1 tbsp" },
          { name: "vinegar", amount: "1 tbsp" },
        ],
      },
    ],
    method: [
      {
        title: "Cook the base",
        body:
          "Cook your grains until fluffy or rinse and dry your greens. Spread them across a wide bowl so they cool quickly.",
      },
      {
        title: "Prep the mix-ins",
        body:
          "Slice the vegetables and warm any roasted elements. Keep crunchy toppings separate for the last minute.",
      },
      {
        title: "Shake the dressing",
        body:
          "Combine oil, citrus, and seasonings in a jar. Shake until emulsified and adjust to taste.",
      },
      {
        title: "Assemble and pack",
        body:
          "Layer the base, protein, and vegetables. Drizzle with dressing just before serving.",
      },
    ],
    nutrition: {
      calories: 620,
      carbs: 68,
      fat: 22,
      protein: 32,
    },
  },
  dinner: {
    subtitle: "Cozy plates with a little weeknight drama.",
    summary: "A weeknight dinner that feels restaurant-ready.",
    servings: "3 servings",
    tags: ["Comfort", "Weeknight", "High protein"],
    creator: "The Meal Circle Test Kitchen",
    photo: "Photography by The Meal Circle",
    intro:
      "Focus on a strong sear, then build a quick pan sauce. Keep the sides simple so the main protein shines.",
    components: [
      {
        title: "Main protein",
        items: [
          { name: "salmon, chicken, or steak", amount: "12 oz", tags: ["protein"] },
          { name: "olive oil", amount: "1 tbsp", tags: ["fat"] },
          { name: "garlic", amount: "2 cloves", tags: ["aromatic"] },
        ],
      },
      {
        title: "Vegetable side",
        items: [
          { name: "seasonal vegetables", amount: "2 cups", tags: ["color"] },
          { name: "lemon", amount: "1/2", tags: ["bright"] },
          { name: "fresh herbs", amount: "1 tbsp", tags: ["fresh"] },
        ],
      },
      {
        title: "Pan sauce",
        items: [
          { name: "stock or wine", amount: "1/3 cup", tags: ["savory"] },
          { name: "butter", amount: "1 tbsp", tags: ["rich"] },
          { name: "miso or spice paste", amount: "1 tsp", tags: ["bold"] },
        ],
      },
    ],
    shopping: [
      {
        title: "Produce",
        items: [
          { name: "seasonal vegetables", amount: "2 cups" },
          { name: "garlic", amount: "1 head" },
          { name: "lemon", amount: "1" },
        ],
      },
      {
        title: "Protein",
        items: [
          { name: "salmon or chicken", amount: "12 oz" },
          { name: "butter", amount: "2 tbsp" },
        ],
      },
      {
        title: "Pantry",
        items: [
          { name: "olive oil", amount: "1 tbsp" },
          { name: "stock or wine", amount: "1/3 cup" },
          { name: "spice paste", amount: "1 tsp" },
        ],
      },
    ],
    method: [
      {
        title: "Season the protein",
        body:
          "Pat the protein dry, season generously, and bring it to room temperature for even cooking.",
      },
      {
        title: "Sear and rest",
        body:
          "Sear in a hot pan until the exterior is deeply golden. Rest while you finish the vegetables.",
      },
      {
        title: "Build the sauce",
        body:
          "Deglaze the pan, whisk in butter, and finish with citrus and herbs. Spoon over the protein to serve.",
      },
    ],
    nutrition: {
      calories: 720,
      carbs: 48,
      fat: 32,
      protein: 44,
    },
  },
};

const recipeDetailOverrides: Record<string, Partial<RecipeDetail>> = {
  "Crispy Herb Hash": {
    subtitle: "Golden, herb-forward breakfast with a smoky lift.",
    summary: "Crispy edges, soft centers, and lots of fresh herbs.",
    intro:
      "This hash leans on bright herbs and gentle spice. Keep the heat moderate so the base stays crisp without scorching.",
    nutrition: { calories: 510, carbs: 54, fat: 20, protein: 26 },
  },
  "Citrus Yogurt Bowl": {
    subtitle: "Chilled, creamy, and citrus-bright.",
    summary: "A no-cook bowl that wakes up a slow morning.",
    intro:
      "Layer citrus, yogurt, and crunch for a quick breakfast. Keep the citrus segments dry so the bowl stays creamy.",
    nutrition: { calories: 420, carbs: 48, fat: 12, protein: 24 },
  },
  "Smoky Egg Toast": {
    subtitle: "Smoky eggs with a toasted base.",
    summary: "A high-protein toast with a warm spice finish.",
    intro:
      "Toast the bread until deeply golden, then pile on softly set eggs. Finish with citrus and herbs for contrast.",
    nutrition: { calories: 460, carbs: 42, fat: 18, protein: 28 },
  },
  "Maple Oat Waffles": {
    subtitle: "Warm oat waffles with a maple sheen.",
    summary: "Batch-friendly waffles with a nutty, crisp edge.",
    intro:
      "Mix the batter just until combined for tender waffles. Keep them warm in the oven while you finish the batch.",
    nutrition: { calories: 540, carbs: 62, fat: 18, protein: 22 },
  },
  "Chili Lime Grain Bowl": {
    subtitle: "Zesty, bright, and built for meal prep.",
    summary: "A grain bowl with heat, crunch, and citrus lift.",
    intro:
      "Use a mix of warm grains and cool crunch for contrast. Keep the dressing on the side until serving.",
    nutrition: { calories: 640, carbs: 70, fat: 22, protein: 30 },
  },
  "Roasted Veggie Wrap": {
    subtitle: "A warm wrap with smoky, caramelized veg.",
    summary: "Roasted vegetables tucked into a soft wrap.",
    intro:
      "Roast the vegetables until they pick up color, then tuck them into a warm wrap with a creamy spread.",
    nutrition: { calories: 590, carbs: 64, fat: 20, protein: 26 },
  },
  "Crisp Caesar Salad": {
    subtitle: "Crunchy greens with a bright, briny finish.",
    summary: "Classic Caesar textures with a lighter touch.",
    intro:
      "Dry the greens well so the dressing clings. Add crunch right before serving to keep it crisp.",
    nutrition: { calories: 560, carbs: 38, fat: 28, protein: 24 },
  },
  "Saffron Chickpea Soup": {
    subtitle: "Warm, aromatic, and softly spiced.",
    summary: "Comforting soup with saffron warmth and tender chickpeas.",
    intro:
      "Let the aromatics bloom gently before adding the broth. Finish with citrus for lift.",
    nutrition: { calories: 610, carbs: 72, fat: 18, protein: 26 },
  },
  "Miso Glazed Salmon": {
    subtitle: "Sweet-savory glaze with a glossy finish.",
    summary: "A fast salmon dinner with a miso sheen.",
    intro:
      "Brush the glaze on late in cooking so it caramelizes without burning. Serve with a bright side.",
    nutrition: { calories: 710, carbs: 36, fat: 34, protein: 46 },
  },
  "Braised Mushroom Ragu": {
    subtitle: "Deep, savory, and slow-simmered.",
    summary: "A cozy mushroom ragu with silky texture.",
    intro:
      "Brown the mushrooms well, then simmer to concentrate flavor. Stir in herbs at the end.",
    nutrition: { calories: 680, carbs: 58, fat: 26, protein: 30 },
  },
  "Harissa Roasted Chicken": {
    subtitle: "Warm spices and a crisp, roasted finish.",
    summary: "Roasted chicken with a bold harissa glaze.",
    intro:
      "Coat the chicken evenly, then roast until the skin is crisp. Serve with a cooling side.",
    nutrition: { calories: 740, carbs: 40, fat: 34, protein: 50 },
  },
  "Garlic Butter Steak": {
    subtitle: "Seared steak with buttery pan sauce.",
    summary: "A classic steak dinner with bold garlic flavor.",
    intro:
      "Let the steak come to room temperature before searing. Finish with butter and herbs for shine.",
    nutrition: { calories: 790, carbs: 32, fat: 42, protein: 52 },
  },
};

export const recipes: RecipeRecord[] = recipeGroups.flatMap((group) =>
  group.recipes.map((recipe) => {
    const base = recipeDetailTemplates[group.id];
    const override = recipeDetailOverrides[recipe.name] ?? {};
    const tags = override.tags ? [recipe.tag, ...override.tags] : [recipe.tag, ...base.tags];

    return {
      ...recipe,
      category: group.id,
      groupId: group.id,
      detail: {
        ...base,
        ...override,
        tags: Array.from(new Set(tags)),
      },
    };
  })
);
