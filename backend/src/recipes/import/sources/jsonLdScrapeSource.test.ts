import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseJsonLdRecipeFromHtml, readUrlListFromFile } from "./jsonLdScrapeSource.js";

describe("parseJsonLdRecipeFromHtml", () => {
  it("extracts a Recipe node from JSON-LD graph", () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "BreadcrumbList",
                  "itemListElement": []
                },
                {
                  "@type": "Recipe",
                  "name": "Lemon Garlic Chicken",
                  "description": "Bright weeknight chicken dinner.",
                  "image": ["https://images.example/chicken.jpg"],
                  "recipeIngredient": ["2 chicken breasts", "1 tbsp olive oil", "1 lemon"],
                  "recipeInstructions": [
                    {"@type":"HowToStep","text":"Season the chicken."},
                    {"@type":"HowToStep","text":"Sear then roast until cooked."}
                  ],
                  "totalTime": "PT35M",
                  "recipeYield": "4 servings",
                  "keywords": "chicken,weeknight",
                  "recipeCategory": "Dinner",
                  "author": {"@type":"Person","name":"Chef Example"}
                }
              ]
            }
          </script>
        </head>
      </html>
    `;

    const candidate = parseJsonLdRecipeFromHtml(html, "https://example.com/chicken");

    expect(candidate).not.toBeNull();
    expect(candidate?.source).toBe("url_jsonld");
    expect(candidate?.name).toBe("Lemon Garlic Chicken");
    expect(candidate?.timeMinutes).toBe(35);
    expect(candidate?.ingredients).toHaveLength(3);
    expect(candidate?.instructions).toHaveLength(2);
    expect(candidate?.creator).toBe("Chef Example");
    expect(candidate?.sourceName).toBe("example.com");
  });

  it("returns null when no recipe node exists", () => {
    const candidate = parseJsonLdRecipeFromHtml(
      "<html><head><script type=\"application/ld+json\">{\"@type\":\"WebPage\"}</script></head></html>",
      "https://example.com/no-recipe"
    );

    expect(candidate).toBeNull();
  });
});

describe("readUrlListFromFile", () => {
  it("ignores comments and blank lines", async () => {
    const tempFile = path.join(os.tmpdir(), `recipe-urls-${Date.now()}.txt`);

    await fs.writeFile(
      tempFile,
      "# comment line\nhttps://example.com/a\n\n  https://example.com/b  \n"
    );

    const urls = await readUrlListFromFile(tempFile);

    expect(urls).toEqual(["https://example.com/a", "https://example.com/b"]);

    await fs.unlink(tempFile);
  });
});
