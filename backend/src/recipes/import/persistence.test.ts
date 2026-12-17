import { describe, expect, it, vi } from "vitest";
import {
  RESET_COLLECTION_NAMES,
  persistImportedRecipes,
  prepareImportRecords,
} from "./persistence.js";
import { type NormalizedRecipeDraft } from "./types.js";

const buildDraft = (
  name: string,
  groupId: "breakfast" | "lunch" | "dinner"
): NormalizedRecipeDraft => ({
  source: "themealdb",
  sourceName: "TheMealDB",
  sourceUrl: null,
  licenseNote: "test",
  name,
  time: "30 min",
  tag: "Test",
  image: "https://images.example/test.jpg",
  category: groupId,
  groupId,
  detail: {
    subtitle: "subtitle",
    summary: "summary",
    servings: "2 servings",
    tags: ["Test"],
    creator: "Test",
    photo: "Source: Test",
    intro: "intro",
    components: [{ title: "Base", items: [{ name: "rice", amount: "1 cup" }] }],
    shopping: [{ title: "Pantry", items: [{ name: "rice", amount: "1 cup" }] }],
    method: [{ title: "Cook", body: "Cook rice." }],
    nutrition: { calories: 100, carbs: 20, fat: 2, protein: 4 },
  },
});

const createMockCollection = () => ({
  deleteMany: vi.fn(async () => ({ deletedCount: 1 })),
  insertMany: vi.fn(async () => ({ insertedCount: 1 })),
  createIndex: vi.fn(async () => "index"),
  find: vi.fn(() => ({ toArray: async () => [] })),
});

const createMockDb = () => {
  const collections = new Map<string, ReturnType<typeof createMockCollection>>();
  const collection = vi.fn((name: string) => {
    const existing = collections.get(name);
    if (existing) {
      return existing;
    }

    const created = createMockCollection();
    collections.set(name, created);
    return created;
  });

  return {
    db: {
      collection,
    },
    collections,
  };
};

describe("prepareImportRecords", () => {
  it("generates recipe records and metadata with category counts", () => {
    const prepared = prepareImportRecords(
      {
        drafts: [
          buildDraft("Egg Scramble", "breakfast"),
          buildDraft("Chicken Salad", "lunch"),
          buildDraft("Steak Bowl", "dinner"),
        ],
        importBatchId: "batch-1",
      },
      new Date("2026-02-08T00:00:00.000Z")
    );

    expect(prepared.recipes).toHaveLength(3);
    expect(prepared.metadata).toHaveLength(3);
    expect(prepared.categories.map((category) => category.count)).toEqual([1, 1, 1]);
  });
});

describe("persistImportedRecipes", () => {
  it("returns a dry-run summary without database writes", async () => {
    const summary = await persistImportedRecipes(
      {
        drafts: [buildDraft("Dry Run Recipe", "dinner")],
        importBatchId: "batch-dry-run",
      },
      {
        apply: false,
      }
    );

    expect(summary.mode).toBe("dry-run");
    expect(summary.recipeCount).toBe(1);
    expect(summary.backupFilePath).toBeNull();
  });

  it("resets collections and writes imported records in apply mode", async () => {
    const mock = createMockDb();

    const summary = await persistImportedRecipes(
      {
        drafts: [buildDraft("Apply Recipe", "dinner")],
        importBatchId: "batch-apply",
      },
      {
        apply: true,
        db: mock.db as any,
      }
    );

    expect(summary.mode).toBe("apply");

    for (const collectionName of RESET_COLLECTION_NAMES) {
      const collection = mock.collections.get(collectionName);
      expect(collection?.deleteMany).toHaveBeenCalledTimes(1);
    }

    expect(mock.collections.get("recipes")?.insertMany).toHaveBeenCalledTimes(1);
    expect(mock.collections.get("categories")?.insertMany).toHaveBeenCalledTimes(1);
    expect(mock.collections.get("recipe_groups")?.insertMany).toHaveBeenCalledTimes(1);
    expect(mock.collections.get("recipe_import_metadata")?.insertMany).toHaveBeenCalledTimes(1);
    expect(mock.collections.get("recipe_import_metadata")?.createIndex).toHaveBeenCalledTimes(2);
  });
});
