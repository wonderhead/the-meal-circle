import { describe, expect, it, vi } from "vitest";
import { __testables } from "./index";

const {
  parseSuggestLimit,
  parseLimit,
  parseOffsetCursor,
  parseCommunitySort,
  parseNutritionIngredients,
  containsProfanity,
  hashPassword,
  verifyPassword,
  createAuthToken,
  verifyAuthToken,
  createCsrfToken,
  verifyCsrfRequest,
  verifyCsrfToken,
  consumeRateLimit,
  validateReviewPayload,
  validateCommentBody,
  validateWeekStartDate,
  validateMealPlanEntries,
  validateMealPlanPayload,
  validateMealPlanVisibility,
  validatePantryStaples,
  validatePantryProfilePayload,
  validateCreateRecipePayload,
  buildMealPlanGroceryList,
  deriveCommunityMealPlanTemplates,
} = __testables;

describe("limit parsing", () => {
  it("applies defaults and caps for suggest limits", () => {
    expect(parseSuggestLimit(undefined)).toBe(10);
    expect(parseSuggestLimit("-1")).toBe(10);
    expect(parseSuggestLimit("2")).toBe(2);
    expect(parseSuggestLimit("100")).toBe(20);
  });

  it("parses generic limits and cursor", () => {
    expect(parseLimit(undefined, 10, 40)).toBe(10);
    expect(parseLimit("0", 10, 40)).toBe(10);
    expect(parseLimit("12", 10, 40)).toBe(12);
    expect(parseLimit("99", 10, 40)).toBe(40);

    expect(parseOffsetCursor(undefined)).toBe(0);
    expect(parseOffsetCursor("-10")).toBe(0);
    expect(parseOffsetCursor("15")).toBe(15);
  });

  it("defaults sort when unknown", () => {
    expect(parseCommunitySort("newest")).toBe("newest");
    expect(parseCommunitySort("top")).toBe("top");
    expect(parseCommunitySort("random")).toBe("top");
  });
});

describe("nutrition ingredient parser", () => {
  it("parses valid ingredients", () => {
    const parsed = parseNutritionIngredients({
      ingredients: [
        { name: "Chicken Breast", amount: 2, unit: "unit" },
        { fdcId: 12345, amount: 100, unit: "g" },
      ],
    });

    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      name: "Chicken Breast",
      amount: 2,
      unit: "unit",
      nameNormalized: "chicken breast",
    });
    expect(parsed[1]).toMatchObject({
      fdcId: 12345,
      amount: 100,
      unit: "g",
    });
  });

  it("rejects invalid payloads", () => {
    expect(() => parseNutritionIngredients({})).toThrow("ingredients array");
    expect(() => parseNutritionIngredients({ ingredients: [] })).toThrow(
      "Add at least one ingredient."
    );
    expect(() =>
      parseNutritionIngredients({
        ingredients: [{ amount: 1, unit: "g" }],
      })
    ).toThrow("either fdcId or name");
  });
});

describe("auth helpers", () => {
  it("hashes and verifies passwords", async () => {
    const hash = await hashPassword("very-secure-password");

    expect(hash).toContain(":");
    await expect(verifyPassword("very-secure-password", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", hash)).resolves.toBe(false);
  });

  it("creates and verifies JWT-like auth tokens", () => {
    const token = createAuthToken({
      id: "user-1",
      email: "chef@example.com",
      role: "member",
      passwordHash: "hash",
      displayName: "Chef",
      displayNameNormalized: "chef",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const claims = verifyAuthToken(token);
    expect(claims).not.toBeNull();
    expect(claims?.sub).toBe("user-1");
    expect(claims?.email).toBe("chef@example.com");
    expect(claims?.role).toBe("member");

    const [header, payload] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        sub: "user-2",
        email: "attacker@example.com",
        role: "admin",
        iat: 1,
        exp: 9999999999,
      }),
      "utf8"
    ).toString("base64url");

    expect(verifyAuthToken(`${header}.${tamperedPayload}.bad-signature`)).toBeNull();

    const originalPayload = JSON.parse(
      Buffer.from(payload ?? "", "base64url").toString("utf8")
    ) as { exp: number; iat: number; sub: string; email: string; role: string };
    const expiredPayload = Buffer.from(
      JSON.stringify({
        ...originalPayload,
        iat: 1,
        exp: 2,
      }),
      "utf8"
    ).toString("base64url");

    expect(verifyAuthToken(`${header}.${expiredPayload}.bad-signature`)).toBeNull();
  });

  it("creates and verifies CSRF tokens", () => {
    const token = createCsrfToken();
    expect(verifyCsrfToken(token)).toBe(true);

    const [nonce] = token.split(".");
    expect(verifyCsrfToken(`${nonce}.invalid-signature`)).toBe(false);
    expect(verifyCsrfToken("bad-token")).toBe(false);
  });

  it("verifies CSRF token + cookie pair on mutating requests", () => {
    const token = createCsrfToken();
    const validRequest = {
      method: "POST",
      headers: {
        "x-csrf-token": token,
        cookie: `health_app_csrf=${encodeURIComponent(token)}`,
      },
    };
    const invalidRequest = {
      method: "POST",
      headers: {
        "x-csrf-token": token,
        cookie: "health_app_csrf=invalid",
      },
    };

    expect(verifyCsrfRequest(validRequest as any)).toBe(true);
    expect(verifyCsrfRequest(invalidRequest as any)).toBe(false);
  });
});

describe("moderation and validation", () => {
  it("detects blocked language", () => {
    expect(containsProfanity("This recipe is great")).toBe(false);
    expect(containsProfanity("This is shit")).toBe(true);
  });

  it("validates recipe payload method steps", () => {
    const validPayload = validateCreateRecipePayload({
      name: "Butter Chicken Wrap",
      detail: {
        method: [
          {
            title: "Marinate the chicken",
            body: "Mix yogurt, spices, and salt. Coat the chicken and rest for 2 hours.",
          },
          {
            title: "Broil and finish",
            body: "Broil until lightly charred, then dice and simmer in the sauce.",
          },
        ],
      },
    });

    expect(validPayload.name).toBe("Butter Chicken Wrap");
    expect((validPayload.detail as { method: Array<{ title: string }> }).method).toHaveLength(2);

    expect(() =>
      validateCreateRecipePayload({
        name: "Bad method",
        detail: {
          method: [
            {
              title: "Step 1",
              body: "Do the thing.",
            },
          ],
        },
      })
    ).toThrow("descriptive title");

    expect(() =>
      validateCreateRecipePayload({
        name: "Missing body",
        detail: {
          method: [
            {
              title: "Prep ingredients",
              body: "",
            },
          ],
        },
      })
    ).toThrow("must include instructions");

    expect(() =>
      validateCreateRecipePayload({
        name: "Missing title",
        detail: {
          method: [
            {
              body: "Cook the base.",
            },
          ],
        },
      })
    ).toThrow("must include a title");
  });

  it("validates review and comment payloads", () => {
    expect(
      validateReviewPayload({
        rating: 5,
        body: "  Loved this. Added lemon zest. ",
      })
    ).toEqual({
      rating: 5,
      body: "Loved this. Added lemon zest.",
    });

    expect(() => validateReviewPayload({ rating: 6, body: "bad" })).toThrow("1 to 5");
    expect(() => validateReviewPayload({ rating: 4, body: "shit" })).toThrow(
      "blocked language"
    );

    expect(validateCommentBody({ body: "  Nice tip  " })).toBe("Nice tip");
    expect(() => validateCommentBody({ body: "" })).toThrow("must not be empty");
  });

  it("validates week start date and meal plan entries", () => {
    expect(validateWeekStartDate("2026-02-09")).toBe("2026-02-09");
    expect(() => validateWeekStartDate("02-09-2026")).toThrow("YYYY-MM-DD");

    const entries = validateMealPlanEntries([
      {
        day: "monday",
        mealSlot: "dinner",
        recipeId: "recipe-1",
      },
      {
        day: "tuesday",
        mealSlot: "lunch",
        recipeId: "recipe-2",
      },
    ]);

    expect(entries).toHaveLength(2);
    expect(() =>
      validateMealPlanEntries([
        {
          day: "mon",
          mealSlot: "dinner",
          recipeId: "recipe-1",
        },
      ])
    ).toThrow("invalid day");
  });

  it("validates meal plan payloads for create and patch", () => {
    const createPayload = validateMealPlanPayload(
      {
        title: "Protein week",
        description: "High-protein meals",
        weekStartDate: "2026-02-09",
        entries: [
          {
            day: "monday",
            mealSlot: "breakfast",
            recipeId: "recipe-a",
          },
        ],
        visibility: "public",
      },
      false
    );

    expect(createPayload).toMatchObject({
      title: "Protein week",
      weekStartDate: "2026-02-09",
      visibility: "public",
    });

    const patchPayload = validateMealPlanPayload(
      {
        description: "Updated description",
      },
      true
    );

    expect(patchPayload).toEqual({ description: "Updated description" });

    expect(() =>
      validateMealPlanPayload(
        {
          title: "",
          weekStartDate: "2026-02-09",
          entries: [
            {
              day: "monday",
              mealSlot: "dinner",
              recipeId: "recipe-1",
            },
          ],
        },
        false
      )
    ).toThrow("title");
    expect(validateMealPlanVisibility("public")).toBe("public");
    expect(validateMealPlanVisibility("anything-else")).toBe("private");
  });
});

describe("pantry profile validation", () => {
  it("normalizes, deduplicates, and validates pantry staples", () => {
    expect(validatePantryStaples([" Garlic  ", "garlic!!!", "Olive Oil"])).toEqual([
      "garlic",
      "olive oil",
    ]);

    expect(() =>
      validatePantryProfilePayload({
        staples: ["   "],
      })
    ).toThrow("must not be empty");

    expect(() =>
      validatePantryStaples(Array.from({ length: 201 }, () => "salt"))
    ).toThrow("up to 200");
  });
});

describe("grocery list builder", () => {
  it("aggregates by normalized name and unit while preserving unparsed amounts", () => {
    const groceryList = buildMealPlanGroceryList({
      planId: "plan-1",
      entries: [
        { day: "monday", mealSlot: "dinner", recipeId: "recipe-1" },
        { day: "tuesday", mealSlot: "dinner", recipeId: "recipe-2" },
      ],
      recipesById: new Map([
        [
          "recipe-1",
          {
            id: "recipe-1",
            detail: {
              shopping: [
                {
                  title: "Produce",
                  items: [
                    { name: "Onion", amount: "1 cup" },
                    { name: "Garlic", amount: "to taste" },
                  ],
                },
              ],
            },
          },
        ],
        [
          "recipe-2",
          {
            id: "recipe-2",
            detail: {
              shopping: [
                {
                  title: "Produce",
                  items: [
                    { name: "onion", amount: "2 cup" },
                    { name: "Onion", amount: "1 tbsp" },
                  ],
                },
              ],
            },
          },
        ],
      ]),
      excludePantry: false,
      pantryStaples: [],
    });

    const produceSection = groceryList.sections.find((section) => section.title === "Produce");
    expect(produceSection).toBeDefined();

    const cupItem = produceSection?.items.find(
      (item) => item.name.toLowerCase() === "onion" && item.unit === "cup"
    );
    expect(cupItem).toMatchObject({
      amount: "3 cup",
      quantity: 3,
      sourceCount: 2,
    });

    const tbspItem = produceSection?.items.find(
      (item) => item.name.toLowerCase() === "onion" && item.unit === "tbsp"
    );
    expect(tbspItem).toMatchObject({
      amount: "1 tbsp",
      quantity: 1,
      sourceCount: 1,
    });

    const unparsedItem = produceSection?.items.find((item) => item.name === "Garlic");
    expect(unparsedItem).toMatchObject({
      amount: "to taste",
      quantity: null,
      unit: null,
      sourceCount: 1,
    });
  });

  it("excludes pantry staples by normalized ingredient name", () => {
    const groceryList = buildMealPlanGroceryList({
      planId: "plan-2",
      entries: [{ day: "monday", mealSlot: "dinner", recipeId: "recipe-1" }],
      recipesById: new Map([
        [
          "recipe-1",
          {
            id: "recipe-1",
            detail: {
              shopping: [
                {
                  title: "Pantry",
                  items: [{ name: "Olive Oil", amount: "2 tbsp" }],
                },
              ],
            },
          },
        ],
      ]),
      excludePantry: true,
      pantryStaples: ["olive oil"],
    });

    expect(groceryList.sections).toHaveLength(0);
    expect(groceryList.excludedPantryItems).toEqual(["Olive Oil"]);
    expect(groceryList.summary.excludedPantryItemCount).toBe(1);
  });
});

describe("community template derivation", () => {
  it("creates template slots using recipe group/tag hints with meal-slot fallback", () => {
    const planDate = new Date("2026-02-09T00:00:00.000Z");
    const templates = deriveCommunityMealPlanTemplates(
      [
        {
          id: "plan-1",
          ownerUserId: "user-1",
          title: "Community Protein Week",
          description: "High-protein picks",
          weekStartDate: "2026-02-09",
          visibility: "public",
          entries: [
            { day: "monday", mealSlot: "breakfast", recipeId: "recipe-1" },
            { day: "monday", mealSlot: "dinner", recipeId: "recipe-2" },
            { day: "tuesday", mealSlot: "lunch", recipeId: "recipe-3" },
            { day: "wednesday", mealSlot: "dinner", recipeId: "recipe-4" },
            { day: "thursday", mealSlot: "snack", recipeId: "missing-recipe" },
          ],
          createdAt: planDate,
          updatedAt: planDate,
        },
      ],
      new Map([
        ["recipe-1", { id: "recipe-1", groupId: "breakfast", tag: "High Protein" }],
        [
          "recipe-2",
          {
            id: "recipe-2",
            groupId: "dinner",
            detail: { tags: ["Quick", "Meal Prep"] },
          },
        ],
        ["recipe-3", { id: "recipe-3", groupIds: ["lunch"], tag: "Fiber" }],
        ["recipe-4", { id: "recipe-4", groupId: "dinner" }],
      ])
    );

    expect(templates).toHaveLength(1);
    expect(templates[0]).toMatchObject({
      id: "community-plan-1",
      source: "community",
    });
    expect(templates[0].slots).toHaveLength(5);
    expect(templates[0].slots[0]).toMatchObject({
      day: "monday",
      mealSlot: "breakfast",
      groupHint: "breakfast",
      tagHints: ["high protein"],
    });
    expect(templates[0].slots[4]).toMatchObject({
      day: "thursday",
      mealSlot: "snack",
      groupHint: "dinner",
    });
  });
});

describe("in-memory rate limiting", () => {
  it("resets window after expiry", () => {
    const nowSpy = vi.spyOn(Date, "now");
    const key = `test-rate-${Math.random()}`;

    nowSpy.mockReturnValue(1000);
    expect(consumeRateLimit(key, 2, 1000)).toBe(true);
    expect(consumeRateLimit(key, 2, 1000)).toBe(true);
    expect(consumeRateLimit(key, 2, 1000)).toBe(false);

    nowSpy.mockReturnValue(2505);
    expect(consumeRateLimit(key, 2, 1000)).toBe(true);

    nowSpy.mockRestore();
  });
});
