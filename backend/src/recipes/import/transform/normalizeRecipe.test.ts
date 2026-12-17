import { describe, expect, it } from "vitest";
import { normalizeSourceRecipe } from "./normalizeRecipe.js";
import { isGenericMethodTitle } from "../../methodStructure.js";

describe("normalizeSourceRecipe", () => {
  it("normalizes source candidates into app recipe shape", async () => {
    const normalized = await normalizeSourceRecipe({
      source: "url_jsonld",
      sourceName: "example.com",
      sourceUrl: "https://example.com/recipe",
      licenseNote: "test",
      name: "Veggie Rice Bowl",
      image: "https://images.example/veggie-rice.jpg",
      timeMinutes: 25,
      servingsText: "2",
      summary: "Quick and balanced bowl.",
      intro: "Quick and balanced bowl.",
      creator: "Chef Example",
      tags: ["Quick", "Rice"],
      categoryHints: ["Lunch"],
      ingredients: ["1 cup rice", "1 carrot", "1 tbsp olive oil"],
      instructions: ["Cook rice.", "Saute vegetables.", "Assemble and serve."],
    });

    expect(normalized).not.toBeNull();
    expect(normalized?.name).toBe("Veggie Rice Bowl");
    expect(normalized?.groupId).toBe("lunch");
    expect(normalized?.detail.components.length).toBeGreaterThan(0);
    expect(normalized?.detail.shopping.length).toBeGreaterThan(0);
    expect(normalized?.detail.method).toHaveLength(3);
    expect(normalized?.detail.method.every((step) => !isGenericMethodTitle(step.title))).toBe(true);
    expect(normalized?.detail.nutrition.calories).toBeGreaterThan(0);
  });

  it("cleans markdown/prefix noise from imported instruction text", async () => {
    const normalized = await normalizeSourceRecipe({
      source: "url_jsonld",
      sourceName: "example.com",
      sourceUrl: "https://example.com/recipe",
      licenseNote: "test",
      name: "Spicy Bowl",
      image: null,
      timeMinutes: null,
      servingsText: null,
      summary: null,
      intro: null,
      creator: null,
      tags: [],
      categoryHints: ["Dinner"],
      ingredients: ["1 cup rice"],
      instructions: ["Step 1: **Toast** the spices.", "2) <strong>Simmer</strong> the sauce."],
    });

    expect(normalized).not.toBeNull();
    expect(normalized?.detail.method[0]).toMatchObject({
      title: "Build the aromatic base",
      body: "Toast the spices.",
    });
    expect(normalized?.detail.method[1]).toMatchObject({
      title: "Simmer and reduce",
      body: "Simmer the sauce.",
    });
  });

  it("merges long imported instruction lists into action blocks", async () => {
    const normalized = await normalizeSourceRecipe({
      source: "url_jsonld",
      sourceName: "example.com",
      sourceUrl: "https://example.com/recipe",
      licenseNote: "test",
      name: "Long Method Bowl",
      image: null,
      timeMinutes: null,
      servingsText: null,
      summary: null,
      intro: null,
      creator: null,
      tags: [],
      categoryHints: ["Dinner"],
      ingredients: ["1 cup rice"],
      instructions: [
        "Cook rice until tender.",
        "Then cool it slightly.",
        "Marinate chicken with yogurt and spices.",
        "Broil until charred in spots.",
        "Set the chicken aside.",
        "Blend onion, ginger, and garlic into a paste.",
        "Saute the paste in butter.",
        "Add tomatoes and blend smooth.",
        "Simmer until thickened.",
        "Combine the diced chicken with sauce and serve.",
      ],
    });

    expect(normalized).not.toBeNull();
    expect(normalized?.detail.method.length).toBeGreaterThanOrEqual(4);
    expect(normalized?.detail.method.length).toBeLessThanOrEqual(6);
    expect(normalized?.detail.method.every((step) => !isGenericMethodTitle(step.title))).toBe(true);
  });
});
