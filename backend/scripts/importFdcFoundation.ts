import "../src/loadEnv.js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient, type Collection, type Document } from "mongodb";

type CliOptions = {
  datasetDir: string;
  dryRun: boolean;
};

type ParsedFood = {
  fdcId: number;
  name: string;
  nameNormalized: string;
};

type IngredientNutrients = {
  caloriesKcal: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
};

type IngredientDoc = ParsedFood & {
  source: "usda_fdc_foundation";
  nutrientsPer100g: IngredientNutrients;
  importedAt: Date;
};

type NutrientField = keyof IngredientNutrients;

type NutrientMapping = {
  field: NutrientField;
  priority: number;
};

const SOURCE_TAG = "usda_fdc_foundation";

const NUTRIENT_ID_TO_FIELD: Record<string, NutrientMapping> = {
  // Prefer direct energy values first; fall back to Atwater factor calories.
  "1008": { field: "caloriesKcal", priority: 0 },
  "2047": { field: "caloriesKcal", priority: 1 },
  "1003": { field: "proteinG", priority: 0 },
  "1004": { field: "fatG", priority: 0 },
  "1005": { field: "carbsG", priority: 0 },
  "1079": { field: "fiberG", priority: 0 },
  "1063": { field: "sugarG", priority: 0 },
  "1093": { field: "sodiumMg", priority: 0 },
};

const REQUIRED_FILES = ["food.csv", "nutrient.csv", "food_nutrient.csv", "foundation_food.csv"];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");
const defaultDatasetParentDir = path.join(backendDir, "src", "data", "fdc", "foundation");

const parseArgs = (): CliOptions => {
  const args = process.argv.slice(2);
  let datasetDir = defaultDatasetParentDir;
  let dryRun = false;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if ((arg === "--dir" || arg === "-d") && args[index + 1]) {
      datasetDir = path.resolve(args[index + 1]);
      index += 1;
      continue;
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printUsageAndExit(0);
    }
  }

  return { datasetDir, dryRun };
};

const printUsageAndExit = (code: number): never => {
  console.log(`
Usage:
  npm --workspace backend run import:fdc-foundation
  npm --workspace backend run import:fdc-foundation -- --dir backend/src/data/fdc/foundation/<dataset-folder>
  npm --workspace backend run import:fdc-foundation -- --dry-run

Options:
  --dir, -d   Path to either the dataset folder or its parent directory
  --dry-run   Parse and transform data without writing to MongoDB
`);
  process.exit(code);
};

const normalizeIngredientName = (name: string): string =>
  name.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const createEmptyNutrients = (): IngredientNutrients => ({
  caloriesKcal: null,
  proteinG: null,
  fatG: null,
  carbsG: null,
  fiberG: null,
  sugarG: null,
  sodiumMg: null,
});

const parseCsv = (content: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];

    if (char === "\"") {
      if (inQuotes && content[index + 1] === "\"") {
        cell += "\"";
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && content[index + 1] === "\n") {
        index += 1;
      }

      row.push(cell);
      if (!(row.length === 1 && row[0] === "")) {
        rows.push(row);
      }
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (!(row.length === 1 && row[0] === "")) {
      rows.push(row);
    }
  }

  return rows;
};

const readCsvRows = async (csvPath: string): Promise<Array<Record<string, string>>> => {
  const rawContent = await fs.readFile(csvPath, "utf8");
  const content = rawContent.charCodeAt(0) === 0xfeff ? rawContent.slice(1) : rawContent;
  const parsed = parseCsv(content);

  if (parsed.length === 0) {
    return [];
  }

  const [headers, ...rows] = parsed;
  return rows.map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });
    return record;
  });
};

const fileExists = async (filePath: string): Promise<boolean> => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

const hasRequiredFiles = async (dirPath: string): Promise<boolean> => {
  const checks = await Promise.all(
    REQUIRED_FILES.map((fileName) => fileExists(path.join(dirPath, fileName)))
  );
  return checks.every(Boolean);
};

const resolveDatasetDir = async (inputDir: string): Promise<string> => {
  const absoluteInput = path.resolve(inputDir);
  if (await hasRequiredFiles(absoluteInput)) {
    return absoluteInput;
  }

  const children = await fs.readdir(absoluteInput, { withFileTypes: true });
  for (const child of children) {
    if (!child.isDirectory()) {
      continue;
    }
    const candidate = path.join(absoluteInput, child.name);
    if (await hasRequiredFiles(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Could not find required files (${REQUIRED_FILES.join(", ")}) inside: ${absoluteInput}`
  );
};

const createNutrientIdMapping = (
  nutrientRows: Array<Record<string, string>>
): Map<string, NutrientMapping> => {
  const availableNutrientIds = new Set(nutrientRows.map((nutrient) => nutrient.id));
  const mapping = new Map<string, NutrientMapping>();

  for (const [nutrientId, mappedField] of Object.entries(NUTRIENT_ID_TO_FIELD)) {
    if (availableNutrientIds.has(nutrientId)) {
      mapping.set(nutrientId, mappedField);
    }
  }

  return mapping;
};

const loadFoods = (
  foodRows: Array<Record<string, string>>,
  foundationRows: Array<Record<string, string>>
): ParsedFood[] => {
  const foundationIds = new Set(
    foundationRows
      .map((row) => Number.parseInt(row.fdc_id, 10))
      .filter((value) => Number.isFinite(value))
  );

  const foods: ParsedFood[] = [];

  for (const row of foodRows) {
    const fdcId = Number.parseInt(row.fdc_id, 10);
    const description = row.description?.trim();
    if (!Number.isFinite(fdcId) || !description) {
      continue;
    }

    const isFoundation = foundationIds.has(fdcId) || row.data_type === "foundation_food";
    if (!isFoundation) {
      continue;
    }

    foods.push({
      fdcId,
      name: description,
      nameNormalized: normalizeIngredientName(description),
    });
  }

  return foods;
};

const collectNutrientsByFood = (
  foodNutrientRows: Array<Record<string, string>>,
  nutrientIdToField: Map<string, NutrientMapping>,
  allowedFoodIds: Set<number>
): Map<number, IngredientNutrients> => {
  const nutrientsByFood = new Map<number, IngredientNutrients>();
  const prioritiesByFood = new Map<number, Partial<Record<NutrientField, number>>>();

  for (const row of foodNutrientRows) {
    const fdcId = Number.parseInt(row.fdc_id, 10);
    if (!Number.isFinite(fdcId) || !allowedFoodIds.has(fdcId)) {
      continue;
    }

    const nutrientId = row.nutrient_id;
    const mapping = nutrientIdToField.get(nutrientId);
    if (!mapping) {
      continue;
    }

    const amount = Number.parseFloat(row.amount);
    if (!Number.isFinite(amount)) {
      continue;
    }

    const nutrientValues = nutrientsByFood.get(fdcId) ?? createEmptyNutrients();
    const nutrientPriorities = prioritiesByFood.get(fdcId) ?? {};
    const existingPriority = nutrientPriorities[mapping.field];

    if (existingPriority === undefined || mapping.priority < existingPriority) {
      nutrientValues[mapping.field] = amount;
      nutrientPriorities[mapping.field] = mapping.priority;
      nutrientsByFood.set(fdcId, nutrientValues);
      prioritiesByFood.set(fdcId, nutrientPriorities);
    }
  }

  return nutrientsByFood;
};

const buildIngredientDocs = (
  foods: ParsedFood[],
  nutrientsByFood: Map<number, IngredientNutrients>
): IngredientDoc[] => {
  const importedAt = new Date();

  return foods.map((food) => ({
    ...food,
    source: SOURCE_TAG,
    nutrientsPer100g: nutrientsByFood.get(food.fdcId) ?? createEmptyNutrients(),
    importedAt,
  }));
};

const upsertIngredients = async (
  collection: Collection<Document>,
  ingredients: IngredientDoc[]
): Promise<void> => {
  if (ingredients.length === 0) {
    return;
  }

  const bulkOps = ingredients.map((ingredient) => ({
    updateOne: {
      filter: { source: SOURCE_TAG, fdcId: ingredient.fdcId },
      update: { $set: ingredient },
      upsert: true,
    },
  }));

  await collection.bulkWrite(bulkOps, { ordered: false });
  await collection.deleteMany({
    source: SOURCE_TAG,
    fdcId: { $nin: ingredients.map((ingredient) => ingredient.fdcId) },
  });

  await Promise.all([
    collection.createIndex({ source: 1, fdcId: 1 }, { unique: true }),
    collection.createIndex({ source: 1, nameNormalized: 1 }),
  ]);
};

const run = async () => {
  const options = parseArgs();
  const datasetDir = await resolveDatasetDir(options.datasetDir);

  const foodCsvPath = path.join(datasetDir, "food.csv");
  const nutrientCsvPath = path.join(datasetDir, "nutrient.csv");
  const foodNutrientCsvPath = path.join(datasetDir, "food_nutrient.csv");
  const foundationCsvPath = path.join(datasetDir, "foundation_food.csv");

  console.log(`Using dataset: ${datasetDir}`);

  const [foodRows, nutrientRows, foodNutrientRows, foundationRows] = await Promise.all([
    readCsvRows(foodCsvPath),
    readCsvRows(nutrientCsvPath),
    readCsvRows(foodNutrientCsvPath),
    readCsvRows(foundationCsvPath),
  ]);

  const nutrientIdToField = createNutrientIdMapping(nutrientRows);
  const foods = loadFoods(foodRows, foundationRows);
  const allowedFoodIds = new Set(foods.map((food) => food.fdcId));
  const nutrientsByFood = collectNutrientsByFood(
    foodNutrientRows,
    nutrientIdToField,
    allowedFoodIds
  );
  const ingredientDocs = buildIngredientDocs(foods, nutrientsByFood);

  console.log(
    `Prepared ${ingredientDocs.length} ingredient docs from ${foods.length} foundation foods.`
  );

  if (ingredientDocs.length > 0) {
    console.log("Sample ingredient:", ingredientDocs[0]);
  }

  if (options.dryRun) {
    console.log("Dry run complete. No database changes were made.");
    return;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  const dbName = process.env.MONGODB_DB ?? "health-app";
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const db = client.db(dbName);
    await upsertIngredients(db.collection("ingredients"), ingredientDocs);
    console.log(`Import complete. Upserted ${ingredientDocs.length} ingredients.`);
  } finally {
    await client.close();
  }
};

run().catch((error: unknown) => {
  console.error("FDC import failed:", error);
  process.exit(1);
});
