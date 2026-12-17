import express from "express";
import { describe, expect, it } from "vitest";
import { type Db } from "mongodb";
import { registerMealPlanRoutes } from "./mealPlanRoutes.js";

type RouteHandler = (req: any, res: any, next?: (error?: unknown) => void) => unknown;

type MockResponse = {
  statusCode: number;
  payload: unknown;
  status: (code: number) => MockResponse;
  json: (payload: unknown) => MockResponse;
};

const findRouteHandler = (
  app: express.Express,
  method: "get" | "put",
  path: string
): RouteHandler => {
  const stack = (app as any)._router?.stack as Array<any>;
  if (!Array.isArray(stack)) {
    throw new Error("Express router stack not found.");
  }

  const layer = stack.find(
    (entry) => entry.route?.path === path && entry.route?.methods?.[method] === true
  );
  if (!layer) {
    throw new Error(`Route not found: ${method.toUpperCase()} ${path}`);
  }

  return layer.route.stack[0].handle as RouteHandler;
};

const createMockResponse = (): MockResponse => {
  const response: MockResponse = {
    statusCode: 200,
    payload: null,
    status(code: number) {
      response.statusCode = code;
      return response;
    },
    json(payload: unknown) {
      response.payload = payload;
      return response;
    },
  };

  return response;
};

const createMealPlansCursor = (rows: unknown[]) => {
  const cursor = {
    sort: () => cursor,
    limit: () => cursor,
    toArray: async () => rows,
  };

  return cursor;
};

describe("mealPlanRoutes", () => {
  it("requires auth for pantry profile", async () => {
    const app = express();
    registerMealPlanRoutes(app, async () => ({} as Db));

    const handler = findRouteHandler(app, "get", "/api/pantry-profile");
    const response = createMockResponse();

    await handler({ headers: {} }, response);

    expect(response.statusCode).toBe(401);
    expect(response.payload).toEqual({
      error: "Authentication required.",
    });
  });

  it("blocks private grocery-list access for unauthenticated viewers", async () => {
    const app = express();
    const fakeDb = {
      collection(name: string) {
        if (name === "meal_plans") {
          return {
            findOne: async () => ({
              id: "plan-1",
              ownerUserId: "owner-1",
              title: "Private plan",
              description: "",
              weekStartDate: "2026-02-09",
              entries: [{ day: "monday", mealSlot: "dinner", recipeId: "recipe-1" }],
              visibility: "private",
              createdAt: new Date("2026-02-09T00:00:00.000Z"),
              updatedAt: new Date("2026-02-09T00:00:00.000Z"),
            }),
          };
        }

        throw new Error(`Unexpected collection: ${name}`);
      },
    } as unknown as Db;

    registerMealPlanRoutes(app, async () => fakeDb);

    const handler = findRouteHandler(app, "get", "/api/meal-plans/:planId/grocery-list");
    const response = createMockResponse();

    await handler(
      {
        headers: {},
        params: { planId: "plan-1" },
        query: {},
      },
      response
    );

    expect(response.statusCode).toBe(403);
    expect(response.payload).toEqual({
      error: "This meal plan is private.",
    });
  });

  it("returns meal-plan templates payload", async () => {
    const app = express();
    const fakeDb = {
      collection(name: string) {
        if (name === "meal_plans") {
          return {
            find: () =>
              createMealPlansCursor([
                {
                  id: "plan-1",
                  ownerUserId: "owner-1",
                  title: "Public community plan",
                  description: "Shared publicly",
                  weekStartDate: "2026-02-09",
                  entries: [
                    { day: "monday", mealSlot: "breakfast", recipeId: "recipe-1" },
                    { day: "monday", mealSlot: "lunch", recipeId: "recipe-2" },
                    { day: "monday", mealSlot: "dinner", recipeId: "recipe-3" },
                    { day: "tuesday", mealSlot: "dinner", recipeId: "recipe-4" },
                    { day: "wednesday", mealSlot: "dinner", recipeId: "recipe-5" },
                  ],
                  visibility: "public",
                  createdAt: new Date("2026-02-09T00:00:00.000Z"),
                  updatedAt: new Date("2026-02-09T00:00:00.000Z"),
                },
              ]),
          };
        }

        if (name === "recipes") {
          return {
            find: () => ({
              toArray: async () => [
                { id: "recipe-1", groupId: "breakfast", tag: "Protein" },
                { id: "recipe-2", groupId: "lunch", tag: "Fiber" },
                { id: "recipe-3", groupId: "dinner", tag: "Quick" },
                { id: "recipe-4", groupId: "dinner", tag: "Meal Prep" },
                { id: "recipe-5", groupId: "dinner", tag: "Balanced" },
              ],
            }),
          };
        }

        throw new Error(`Unexpected collection: ${name}`);
      },
    } as unknown as Db;

    registerMealPlanRoutes(app, async () => fakeDb);

    const handler = findRouteHandler(app, "get", "/api/meal-plan-templates");
    const response = createMockResponse();

    await handler({}, response);

    expect(response.statusCode).toBe(200);
    expect(response.payload).toMatchObject({
      templates: expect.any(Array),
    });

    const payload = response.payload as { templates: Array<{ id: string; source: string }> };
    expect(payload.templates.some((template) => template.id === "curated-balanced-starter")).toBe(
      true
    );
    expect(payload.templates.some((template) => template.source === "community")).toBe(true);
  });
});
