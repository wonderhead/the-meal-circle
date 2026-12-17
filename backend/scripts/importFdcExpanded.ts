import "../src/loadEnv.js";
import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { MongoClient, type Collection, type Document } from "mongodb";
import {
  DEFAULT_FDC_INCLUDE_PROFILES,
  mapFoodDataTypeToSource,
  parseIncludeProfiles,
  type FdcIncludeProfile,
} from "../src/nutrition/fdcImportProfiles.js";

type CliOptions = {
  datasetDir: string;
  dryRun: boolean;
  includeProfiles: Set<FdcIncludeProfile>;
};

type ParsedFood = {
  fdcId: number;
  name: string;
  nameNormalized: string;
  source: string;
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
  nutrientsPer100g: IngredientNutrients;
  importedAt: Date;
};

type NutrientField = keyof IngredientNutrients;

type NutrientMapping = {
  field: NutrientField;
  priority: number;
};

const NUTRIENT_ID_TO_FIELD: Record<string, NutrientMapping> = {
  "1008": { field: "caloriesKcal", priority: 0 },
  "2047": { field: "caloriesKcal", priority: 1 },
  "1003": { field: "proteinG", priority: 0 },
  "1004": { field: "fatG", priority: 0 },
  "1005": { field: "carbsG", priority: 0 },
  "1079": { field: "fiberG", priority: 0 },
  "1063": { field: "sugarG", priority: 0 },
  "1093": { field: "sodiumMg", priority: 0 },
};

const REQUIRED_FILES = ["food.csv", "nutrient.csv", "food_nutrient.csv"];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");
const defaultDatasetParentDir = path.join(backendDir, "src", "data", "fdc");

const printUsageAndExit = (code: number): never => {
  console.log(`
Usage:
  npm --workspace backend run import:fdc-expanded
  npm --workspace backend run import:fdc-expanded -- --dir backend/src/data/fdc/<dataset-folder>
  npm --workspace backend run import:fdc-expanded -- --include foundation,sr_legacy,survey
  npm --workspace backend run import:fdc-expanded -- --dry-run

Options:
  --dir, -d             Path to either dataset folder or its parent directory
  --include             Comma-delimited: foundation,sr_legacy,survey
  --dry-run             Parse/transform only; do not write to MongoDB
`);
  process.exit(code);
};

const parseArgs = (): CliOptions => {
  const args = process.argv.slice(2);
  let datasetDir = defaultDatasetParentDir;
  let dryRun = false;
  let includeProfiles = new Set<FdcIncludeProfile>(DEFAULT_FDC_INCLUDE_PROFILES);

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if ((arg === "--dir" || arg === "-d") && args[index + 1]) {
      datasetDir = path.resolve(args[index + 1] ?? "");
      index += 1;
      continue;
    }

    if (arg === "--include" && args[index + 1]) {
      includeProfiles = parseIncludeProfiles(args[index + 1]);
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

  return {
    datasetDir,
    dryRun,
    includeProfiles,
  };
};

const normalizeIngredientName = (name: string) =>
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

    if (char === '"') {
      if (inQuotes && content[index + 1] === '"') {
        cell += '"';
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

const parseCsvLine = (line: string): string[] => {
  const row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        cell += '"';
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

    cell += char;
  }

  row.push(cell);
  return row;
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

const streamCsvRows = async (
  csvPath: string,
  onRow: (record: Record<string, string>) => void | Promise<void>
) => {
  const stream = createReadStream(csvPath, { encoding: "utf8" });
  const reader = readline.createInterface({
    input: stream,
    crlfDelay: Infinity,
  });

  let headers: string[] | null = null;
  let lineIndex = 0;

  for await (let line of reader) {
    if (lineIndex === 0 && line.charCodeAt(0) === 0xfeff) {
      line = line.slice(1);
    }

    const row = parseCsvLine(line);

    if (!headers) {
      headers = row;
      lineIndex += 1;
      continue;
    }

    if (row.length === 1 && row[0] === "") {
      lineIndex += 1;
      continue;
    }

    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });

    await onRow(record);
    lineIndex += 1;
  }

  if (!headers) {
    throw new Error(`CSV file is empty: ${csvPath}`);
  }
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

  const searchNestedDirs = async (dirPath: string, depth: number): Promise<string | null> => {
    if (depth <= 0) {
      return null;
    }

    const children = await fs.readdir(dirPath, { withFileTypes: true });
    for (const child of children) {
      if (!child.isDirectory()) {
        continue;
      }

      const candidate = path.join(dirPath, child.name);
      if (await hasRequiredFiles(candidate)) {
        return candidate;
      }

      const nested = await searchNestedDirs(candidate, depth - 1);
      if (nested) {
        return nested;
      }
    }

    return null;
  };

  const nestedMatch = await searchNestedDirs(absoluteInput, 4);
  if (nestedMatch) {
    return nestedMatch;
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

const loadFoodsFromCsv = async (
  foodCsvPath: string,
  includeProfiles: Set<FdcIncludeProfile>
) => {
  const foodsById = new Map<number, ParsedFood>();

  await streamCsvRows(foodCsvPath, (row) => {
    const source = mapFoodDataTypeToSource(row.data_type ?? "", includeProfiles);
    if (!source) {
      return;
    }

    const fdcId = Number.parseInt(row.fdc_id, 10);
    const description = row.description?.trim();

    if (!Number.isFinite(fdcId) || !description) {
      return;
    }

    if (!foodsById.has(fdcId)) {
      foodsById.set(fdcId, {
        fdcId,
        source,
        name: description,
        nameNormalized: normalizeIngredientName(description),
      });
    }
  });

  return foodsById;
};

const collectNutrientsByFoodFromCsv = async (
  foodNutrientCsvPath: string,
  nutrientIdToField: Map<string, NutrientMapping>,
  allowedFoodIds: Set<number>
): Promise<Map<number, IngredientNutrients>> => {
  const nutrientsByFood = new Map<number, IngredientNutrients>();
  const prioritiesByFood = new Map<number, Partial<Record<NutrientField, number>>>();

  await streamCsvRows(foodNutrientCsvPath, (row) => {
    const fdcId = Number.parseInt(row.fdc_id, 10);
    if (!Number.isFinite(fdcId) || !allowedFoodIds.has(fdcId)) {
      return;
    }

    const mapping = nutrientIdToField.get(row.nutrient_id ?? "");
    if (!mapping) {
      return;
    }

    const amount = Number.parseFloat(row.amount ?? "");
    if (!Number.isFinite(amount)) {
      return;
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
  });

  return nutrientsByFood;
};

const buildIngredientDocs = (
  foods: ParsedFood[],
  nutrientsByFood: Map<number, IngredientNutrients>
): IngredientDoc[] => {
  const importedAt = new Date();

  return foods.map((food) => ({
    ...food,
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
      filter: { source: ingredient.source, fdcId: ingredient.fdcId },
      update: { $set: ingredient },
      upsert: true,
    },
  }));

  await collection.bulkWrite(bulkOps, { ordered: false });

  await Promise.all([
    collection.createIndex({ source: 1, fdcId: 1 }, { unique: true }),
    collection.createIndex({ source: 1, nameNormalized: 1 }),
    collection.createIndex({ nameNormalized: 1, source: 1 }),
  ]);
};

const run = async () => {
  const options = parseArgs();
  const datasetDir = await resolveDatasetDir(options.datasetDir);

  const foodCsvPath = path.join(datasetDir, "food.csv");
  const nutrientCsvPath = path.join(datasetDir, "nutrient.csv");
  const foodNutrientCsvPath = path.join(datasetDir, "food_nutrient.csv");

  console.log(`Using dataset: ${datasetDir}`);
  console.log(`Including profiles: ${Array.from(options.includeProfiles).join(", ")}`);

  const nutrientRows = await readCsvRows(nutrientCsvPath);
  const nutrientIdToField = createNutrientIdMapping(nutrientRows);

  const foodsById = await loadFoodsFromCsv(foodCsvPath, options.includeProfiles);
  const foods = Array.from(foodsById.values());
  const allowedFoodIds = new Set(foodsById.keys());

  const nutrientsByFood = await collectNutrientsByFoodFromCsv(
    foodNutrientCsvPath,
    nutrientIdToField,
    allowedFoodIds
  );

  const ingredientDocs = buildIngredientDocs(foods, nutrientsByFood);

  const sourceCounts = ingredientDocs.reduce<Record<string, number>>((accumulator, ingredient) => {
    accumulator[ingredient.source] = (accumulator[ingredient.source] ?? 0) + 1;
    return accumulator;
  }, {});

  const bagelMatches = ingredientDocs
    .filter((ingredient) => ingredient.nameNormalized.includes("bagel"))
    .slice(0, 5)
    .map((ingredient) => ({
      source: ingredient.source,
      fdcId: ingredient.fdcId,
      name: ingredient.name,
    }));

  console.log(
    `Prepared ${ingredientDocs.length} ingredient docs across ${Object.keys(sourceCounts).length} sources.`
  );
  console.log(`Counts by source: ${JSON.stringify(sourceCounts)}`);
  console.log(`Sample bagel matches: ${JSON.stringify(bagelMatches)}`);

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
  console.error("Expanded FDC import failed:", error);
  process.exit(1);
});
