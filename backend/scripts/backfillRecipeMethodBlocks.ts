import "../src/loadEnv.js";
import fs from "node:fs/promises";
import path from "node:path";
import { MongoClient, type Document } from "mongodb";
import {
  isGenericMethodTitle,
  mergeInstructionsIntoActionBlocks,
  normalizeInstructionText,
  type MethodActionBlock,
} from "../src/recipes/methodStructure.js";
import { cleanText } from "../src/shared/text.js";

type CliOptions = {
  apply: boolean;
  backupFilePath: string | null;
};

type MethodStepRecord = {
  title: string;
  body: string;
};

type RecipeMethodRecord = Document & {
  id?: string;
  name?: string;
  detail?: {
    method?: unknown;
  };
  updatedAt?: Date | string;
};

type PlannedRecipeUpdate = {
  recipe: RecipeMethodRecord;
  previousMethod: MethodStepRecord[];
  nextMethod: MethodActionBlock[];
};

const printUsage = () => {
  console.log(`
Usage:
  npm --workspace backend run migrate:method-blocks
  npm --workspace backend run migrate:method-blocks -- --dry-run
  npm --workspace backend run migrate:method-blocks -- --apply
  npm --workspace backend run migrate:method-blocks -- --apply --backup-file ./tmp/recipe-method-backup.json

Flags:
  --dry-run            Preview updates only (default)
  --apply              Write action-block method updates to recipes collection
  --backup-file <path> Write pre-migration snapshots for affected recipes (apply mode only)
  --help               Show this message
`);
};

const parseArgs = (): CliOptions => {
  const args = process.argv.slice(2);
  let apply = false;
  let backupFilePath: string | null = null;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }

    if (arg === "--apply") {
      apply = true;
      continue;
    }

    if (arg === "--dry-run") {
      apply = false;
      continue;
    }

    if (arg === "--backup-file" && args[index + 1]) {
      backupFilePath = path.resolve(args[index + 1] ?? "");
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return { apply, backupFilePath };
};

const normalizeMethodStep = (value: unknown): MethodStepRecord | null => {
  if (!value || typeof value !== "object") {
    return null;
  }

  const raw = value as Record<string, unknown>;
  const title = typeof raw.title === "string" ? cleanText(raw.title) : "";
  const body = typeof raw.body === "string" ? cleanText(raw.body) : "";
  if (!title && !body) {
    return null;
  }

  return {
    title,
    body,
  };
};

const parseMethodSteps = (value: unknown): MethodStepRecord[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((step) => normalizeMethodStep(step)).filter((step): step is MethodStepRecord => step !== null);
};

const flattenMethodBodiesToInstructions = (method: MethodStepRecord[]) => {
  const instructions: string[] = [];

  for (const step of method) {
    if (!step.body) {
      continue;
    }

    const splitLines = step.body
      .split(/\n{2,}|\n+|(?<=[.!?])\s+/)
      .map((segment) => normalizeInstructionText(segment))
      .filter(Boolean);

    if (splitLines.length > 0) {
      instructions.push(...splitLines);
      continue;
    }

    const normalizedInstruction = normalizeInstructionText(step.body);
    if (normalizedInstruction) {
      instructions.push(normalizedInstruction);
    }
  }

  return instructions;
};

const methodsAreEqual = (first: MethodStepRecord[], second: MethodActionBlock[]) => {
  if (first.length !== second.length) {
    return false;
  }

  for (let index = 0; index < first.length; index += 1) {
    const firstTitle = cleanText(first[index]?.title ?? "");
    const firstBody = cleanText(first[index]?.body ?? "");
    const secondTitle = cleanText(second[index]?.title ?? "");
    const secondBody = cleanText(second[index]?.body ?? "");

    if (firstTitle !== secondTitle || firstBody !== secondBody) {
      return false;
    }
  }

  return true;
};

const needsMethodBackfill = (method: MethodStepRecord[]) => {
  if (method.length === 0) {
    return false;
  }

  return method.length > 6 || method.some((step) => isGenericMethodTitle(step.title));
};

const writeBackupSnapshot = async (filePath: string, updates: PlannedRecipeUpdate[]) => {
  const directory = path.dirname(filePath);
  await fs.mkdir(directory, { recursive: true });

  await fs.writeFile(
    filePath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        recipeCount: updates.length,
        recipes: updates.map(({ recipe, previousMethod }) => ({
          _id: String(recipe._id),
          id: typeof recipe.id === "string" ? recipe.id : null,
          name: typeof recipe.name === "string" ? recipe.name : null,
          detail: {
            method: previousMethod,
          },
          updatedAt: recipe.updatedAt ?? null,
        })),
      },
      null,
      2
    )
  );
};

const run = async () => {
  const options = parseArgs();
  const uri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DB ?? "health-app";

  if (!uri) {
    throw new Error("MONGODB_URI is not set.");
  }

  const client = new MongoClient(uri);
  await client.connect();

  try {
    const db = client.db(dbName);
    const recipesCollection = db.collection<RecipeMethodRecord>("recipes");
    const cursor = recipesCollection.find({});

    let scannedCount = 0;
    let eligibleCount = 0;
    const updates: PlannedRecipeUpdate[] = [];

    while (await cursor.hasNext()) {
      const recipe = await cursor.next();
      if (!recipe) {
        continue;
      }

      scannedCount += 1;
      const currentMethod = parseMethodSteps(recipe.detail?.method);
      if (!needsMethodBackfill(currentMethod)) {
        continue;
      }

      eligibleCount += 1;
      const flattenedInstructions = flattenMethodBodiesToInstructions(currentMethod);
      const nextMethod = mergeInstructionsIntoActionBlocks(flattenedInstructions);
      if (!nextMethod.length) {
        continue;
      }

      if (methodsAreEqual(currentMethod, nextMethod)) {
        continue;
      }

      updates.push({
        recipe,
        previousMethod: currentMethod,
        nextMethod,
      });
    }

    if (options.apply) {
      if (options.backupFilePath && updates.length > 0) {
        await writeBackupSnapshot(options.backupFilePath, updates);
      }

      if (updates.length > 0) {
        const now = new Date();
        await recipesCollection.bulkWrite(
          updates.map(({ recipe, nextMethod }) => ({
            updateOne: {
              filter: { _id: recipe._id },
              update: {
                $set: {
                  "detail.method": nextMethod,
                  updatedAt: now,
                },
              },
            },
          }))
        );
      }
    }

    const summary = {
      mode: options.apply ? "apply" : "dry-run",
      scannedCount,
      eligibleCount,
      updatedCount: updates.length,
      sampleRecipeNames: updates
        .slice(0, 10)
        .map(({ recipe }) => (typeof recipe.name === "string" ? recipe.name : "(untitled recipe)")),
      backupFilePath: options.apply ? options.backupFilePath : null,
    };

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await client.close();
  }
};

run().catch((error) => {
  console.error("Recipe method-block backfill failed", error);
  process.exit(1);
});
