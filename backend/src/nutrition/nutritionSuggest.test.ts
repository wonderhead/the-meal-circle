import { describe, expect, it } from "vitest";
import { buildAnyOrderSuggestPattern } from "./nutritionRoutes.js";

describe("buildAnyOrderSuggestPattern", () => {
  it("returns null for single-token queries", () => {
    expect(buildAnyOrderSuggestPattern("olive")).toBeNull();
    expect(buildAnyOrderSuggestPattern("oil oil")).toBeNull();
  });

  it("matches token permutations for multi-word queries", () => {
    const pattern = buildAnyOrderSuggestPattern("olive oil");
    expect(pattern).not.toBeNull();

    const regex = new RegExp(pattern ?? "");
    expect(regex.test("olive oil extra virgin")).toBe(true);
    expect(regex.test("oil olive extra virgin")).toBe(true);
    expect(regex.test("sunflower oil")).toBe(false);
  });

  it("supports reversed food names like ground beef", () => {
    const pattern = buildAnyOrderSuggestPattern("ground beef");
    expect(pattern).not.toBeNull();

    const regex = new RegExp(pattern ?? "");
    expect(regex.test("beef ground 80 lean meat 20 fat raw")).toBe(true);
    expect(regex.test("ground turkey raw")).toBe(false);
  });
});
