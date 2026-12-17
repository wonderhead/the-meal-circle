import { describe, expect, it } from "vitest";
import { discoverRecipeUrlsFromInputs } from "./siteDiscovery.js";

const createResponse = (body: string, status = 200, contentType = "text/plain") =>
  new Response(body, {
    status,
    headers: {
      "content-type": contentType,
    },
  });

describe("discoverRecipeUrlsFromInputs", () => {
  it("discovers recipe URLs from sitemap and limited crawl while preserving direct recipe URLs", async () => {
    const responses = new Map<string, Response>([
      [
        "https://food.example.com/robots.txt",
        createResponse(
          [
            "User-agent: *",
            "Disallow: /private",
            "Crawl-delay: 0",
            "Sitemap: https://food.example.com/sitemap.xml",
          ].join("\n")
        ),
      ],
      [
        "https://food.example.com/sitemap.xml",
        createResponse(
          [
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
            "<urlset>",
            "  <url><loc>https://food.example.com/recipes/easy-soup</loc></url>",
            "  <url><loc>https://food.example.com/private/hidden-recipe</loc></url>",
            "  <url><loc>https://food.example.com/sitemap-recipes.xml</loc></url>",
            "</urlset>",
          ].join(""),
          200,
          "application/xml"
        ),
      ],
      [
        "https://food.example.com/sitemap-recipes.xml",
        createResponse(
          [
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
            "<urlset>",
            "  <url><loc>https://food.example.com/recipes/pasta-bake</loc></url>",
            "  <url><loc>https://food.example.com/recipes/veggie-tacos</loc></url>",
            "</urlset>",
          ].join(""),
          200,
          "application/xml"
        ),
      ],
      [
        "https://food.example.com/",
        createResponse(
          [
            "<html><body>",
            "<a href=\"/recipes\">Recipes</a>",
            "<a href=\"/recipes/pan-pizza\">Pan Pizza</a>",
            "</body></html>",
          ].join(""),
          200,
          "text/html"
        ),
      ],
      [
        "https://food.example.com/recipes",
        createResponse(
          [
            "<html><body>",
            "<a href=\"/recipes/veggie-wrap\">Veggie Wrap</a>",
            "</body></html>",
          ].join(""),
          200,
          "text/html"
        ),
      ],
    ]);

    const fetchImpl: typeof fetch = (async (input) => {
      const url = typeof input === "string" ? input : input.url;
      const response = responses.get(url);
      if (!response) {
        return createResponse("not found", 404);
      }
      return response;
    }) as typeof fetch;

    const result = await discoverRecipeUrlsFromInputs({
      inputs: ["https://food.example.com", "https://food.example.com/recipes/chili-lime-bowl"],
      targetRecipeCount: 10,
      fetchImpl,
      perSiteRecipeLimit: 4,
      maxCrawlPagesPerSite: 5,
      maxSitemapUrlsPerSite: 10,
      defaultDelayMs: 0,
      logger: console,
    });

    expect(result.directRecipeUrls).toEqual(["https://food.example.com/recipes/chili-lime-bowl"]);
    expect(result.discoveredRecipeUrls).toContain("https://food.example.com/recipes/easy-soup");
    expect(result.discoveredRecipeUrls).toContain("https://food.example.com/recipes/pasta-bake");
    expect(result.discoveredRecipeUrls).toContain("https://food.example.com/recipes/veggie-tacos");
    expect(result.discoveredRecipeUrls).not.toContain(
      "https://food.example.com/private/hidden-recipe"
    );
    expect(result.discoveredRecipeUrls.length).toBeLessThanOrEqual(4);
    expect(result.allRecipeUrls).toContain("https://food.example.com/recipes/chili-lime-bowl");
  });

  it("skips sites blocked by robots disallow all", async () => {
    const fetchImpl: typeof fetch = (async (input) => {
      const url = typeof input === "string" ? input : input.url;
      if (url === "https://blocked.example.com/robots.txt") {
        return createResponse(["User-agent: *", "Disallow: /"].join("\n"));
      }

      return createResponse("", 404);
    }) as typeof fetch;

    const result = await discoverRecipeUrlsFromInputs({
      inputs: ["https://blocked.example.com"],
      targetRecipeCount: 10,
      fetchImpl,
      defaultDelayMs: 0,
      logger: console,
    });

    expect(result.discoveredRecipeUrls).toEqual([]);
    expect(result.siteSummaries).toHaveLength(1);
    expect(result.siteSummaries[0]?.blockedByRobots).toBe(true);
  });

  it("excludes listing URLs from recipe classification when applying site recipe limit", async () => {
    const responses = new Map<string, Response>([
      [
        "https://limit.example.com/robots.txt",
        createResponse(["User-agent: *", "Sitemap: https://limit.example.com/sitemap.xml"].join("\n")),
      ],
      [
        "https://limit.example.com/sitemap.xml",
        createResponse(
          [
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
            "<urlset>",
            "  <url><loc>https://limit.example.com/recipes</loc></url>",
            "  <url><loc>https://limit.example.com/recipes/page/2</loc></url>",
            "  <url><loc>https://limit.example.com/recipes/page/3</loc></url>",
            "  <url><loc>https://limit.example.com/recipes/slow-cooker-chili</loc></url>",
            "  <url><loc>https://limit.example.com/recipes/lemon-garlic-salmon</loc></url>",
            "</urlset>",
          ].join(""),
          200,
          "application/xml"
        ),
      ],
      [
        "https://limit.example.com/",
        createResponse("<html><body>No links</body></html>", 200, "text/html"),
      ],
      [
        "https://limit.example.com/recipes",
        createResponse("<html><body>No links</body></html>", 200, "text/html"),
      ],
    ]);

    const fetchImpl: typeof fetch = (async (input) => {
      const url = typeof input === "string" ? input : input.url;
      return responses.get(url) ?? createResponse("not found", 404);
    }) as typeof fetch;

    const result = await discoverRecipeUrlsFromInputs({
      inputs: ["https://limit.example.com"],
      targetRecipeCount: 10,
      fetchImpl,
      perSiteRecipeLimit: 2,
      maxCrawlPagesPerSite: 1,
      maxSitemapUrlsPerSite: 10,
      defaultDelayMs: 0,
      logger: console,
    });

    expect(result.discoveredRecipeUrls).toContain("https://limit.example.com/recipes/slow-cooker-chili");
    expect(result.discoveredRecipeUrls).toContain("https://limit.example.com/recipes/lemon-garlic-salmon");
    expect(result.discoveredRecipeUrls).not.toContain("https://limit.example.com/recipes");
    expect(result.discoveredRecipeUrls).not.toContain("https://limit.example.com/recipes/page/2");
    expect(result.discoveredRecipeUrls).toHaveLength(2);
  });

  it("uses sitemap category URLs as crawl seeds without counting them as recipes", async () => {
    const responses = new Map<string, Response>([
      [
        "https://crawl-seed.example.com/robots.txt",
        createResponse(
          ["User-agent: *", "Sitemap: https://crawl-seed.example.com/sitemap.xml"].join("\n")
        ),
      ],
      [
        "https://crawl-seed.example.com/sitemap.xml",
        createResponse(
          [
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
            "<urlset>",
            "  <url><loc>https://crawl-seed.example.com/category/dinner</loc></url>",
            "</urlset>",
          ].join(""),
          200,
          "application/xml"
        ),
      ],
      [
        "https://crawl-seed.example.com/",
        createResponse("<html><body><a href=\"/about\">About</a></body></html>", 200, "text/html"),
      ],
      [
        "https://crawl-seed.example.com/category/dinner",
        createResponse(
          "<html><body><a href=\"/recipes/taco-skillet\">Taco Skillet</a></body></html>",
          200,
          "text/html"
        ),
      ],
      [
        "https://crawl-seed.example.com/recipes",
        createResponse("<html><body>No links</body></html>", 200, "text/html"),
      ],
    ]);

    const fetchImpl: typeof fetch = (async (input) => {
      const url = typeof input === "string" ? input : input.url;
      return responses.get(url) ?? createResponse("not found", 404);
    }) as typeof fetch;

    const result = await discoverRecipeUrlsFromInputs({
      inputs: ["https://crawl-seed.example.com"],
      targetRecipeCount: 10,
      fetchImpl,
      perSiteRecipeLimit: 4,
      maxCrawlPagesPerSite: 4,
      maxSitemapUrlsPerSite: 10,
      defaultDelayMs: 0,
      logger: console,
    });

    expect(result.discoveredRecipeUrls).toContain("https://crawl-seed.example.com/recipes/taco-skillet");
    expect(result.discoveredRecipeUrls).not.toContain("https://crawl-seed.example.com/category/dinner");
  });
});
