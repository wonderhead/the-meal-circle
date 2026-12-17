import { describe, expect, it } from "vitest";
import {
  filterBlockedRecipeSourceUrls,
  isBlockedRecipeSourceUrl,
  summarizeBlockedRecipeSourceHosts,
} from "./sourcePolicy.js";

describe("sourcePolicy", () => {
  it("flags thegoldenbalance hosts as blocked", () => {
    expect(isBlockedRecipeSourceUrl("https://www.thegoldenbalance.com/recipes")).toBe(true);
    expect(isBlockedRecipeSourceUrl("https://thegoldenbalance.com/recipes/bakedspaghetti")).toBe(
      true
    );
    expect(isBlockedRecipeSourceUrl("https://blog.thegoldenbalance.com/recipes")).toBe(true);
    expect(isBlockedRecipeSourceUrl("https://nutrient-matters.com/recipe/adana-kebab")).toBe(false);
  });

  it("splits allowed vs blocked urls and summarizes blocked host counts", () => {
    const result = filterBlockedRecipeSourceUrls([
      "https://www.thegoldenbalance.com/recipes/a",
      "https://thegoldenbalance.com/recipes/b",
      "https://www.cookwell.com/recipe/c",
    ]);

    expect(result.allowedUrls).toEqual(["https://www.cookwell.com/recipe/c"]);
    expect(result.blockedUrls).toHaveLength(2);
    expect(summarizeBlockedRecipeSourceHosts(result.blockedUrls)).toEqual([
      { host: "thegoldenbalance.com", count: 2 },
    ]);
  });
});
