import { describe, expect, it } from "vitest";
import { dedupeRecipeCandidates } from "./dedupe.js";

describe("dedupeRecipeCandidates", () => {
  it("keeps URL-import candidates over TheMealDB when recipe names match", () => {
    const deduped = dedupeRecipeCandidates([
      {
        source: "themealdb",
        sourceName: "TheMealDB",
        sourceUrl: "https://themealdb.com/meal/1",
        licenseNote: "themealdb",
        name: "Chicken Soup",
        image: "https://images.example/themealdb.jpg",
        timeMinutes: null,
        servingsText: null,
        summary: "Simple soup",
        intro: null,
        creator: null,
        tags: ["Soup"],
        categoryHints: ["Chicken"],
        ingredients: ["1 chicken breast"],
        instructions: ["Cook everything"],
      },
      {
        source: "url_jsonld",
        sourceName: "example.com",
        sourceUrl: "https://example.com/chicken-soup",
        licenseNote: "provided url",
        name: "Chicken Soup",
        image: "https://images.example/url.jpg",
        timeMinutes: 45,
        servingsText: "4 servings",
        summary: "Richer soup",
        intro: "Richer soup",
        creator: "Chef Example",
        tags: ["Soup", "Cozy"],
        categoryHints: ["Dinner"],
        ingredients: ["2 chicken breasts", "carrot", "celery"],
        instructions: ["Saute", "Simmer"],
      },
    ]);

    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.source).toBe("url_jsonld");
    expect(deduped[0]?.sourceUrl).toBe("https://example.com/chicken-soup");
  });
});
