import { describe, expect, it } from "vitest";
import { app } from "./index.js";

type RouteHandler = (req: any, res: any, next?: (error?: unknown) => void) => unknown;

type MockResponse = {
  statusCode: number;
  payload: unknown;
  cookies: Array<{ name: string; value: string; options: Record<string, unknown> }>;
  status: (code: number) => MockResponse;
  json: (payload: unknown) => MockResponse;
  cookie: (name: string, value: string, options?: Record<string, unknown>) => MockResponse;
};

const findRouteHandler = (method: "get" | "post", path: string): RouteHandler => {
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
    cookies: [],
    status(code: number) {
      response.statusCode = code;
      return response;
    },
    json(payload: unknown) {
      response.payload = payload;
      return response;
    },
    cookie(name: string, value: string, options: Record<string, unknown> = {}) {
      response.cookies.push({ name, value, options });
      return response;
    },
  };

  return response;
};

describe("http smoke routes", () => {
  it("serves health endpoint", async () => {
    const handler = findRouteHandler("get", "/api/health");
    const response = createMockResponse();

    await handler({}, response);

    expect(response.statusCode).toBe(200);
    expect(response.payload).toEqual({ status: "ok" });
  });

  it("serves health liveness endpoint", async () => {
    const handler = findRouteHandler("get", "/api/health/live");
    const response = createMockResponse();

    await handler({}, response);

    expect(response.statusCode).toBe(200);
    expect(response.payload).toEqual({ status: "ok" });
  });

  it("issues csrf token and cookie", async () => {
    const handler = findRouteHandler("get", "/api/auth/csrf");
    const response = createMockResponse();

    await handler({}, response);

    expect(response.statusCode).toBe(200);
    expect(response.payload).toMatchObject({
      csrfToken: expect.any(String),
    });
    expect(response.cookies).toHaveLength(1);
    expect(response.cookies[0]).toMatchObject({
      name: "health_app_csrf",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      },
    });
  });

  it("clears auth cookie on logout", async () => {
    const handler = findRouteHandler("post", "/api/auth/logout");
    const response = createMockResponse();

    await handler({}, response);

    expect(response.statusCode).toBe(200);
    expect(response.payload).toEqual({ ok: true });

    expect(response.cookies).toHaveLength(2);
    expect(response.cookies[0]).toMatchObject({
      name: "health_app_auth",
      value: "",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      },
    });
    expect(response.cookies[1]).toMatchObject({
      name: "health_app_csrf",
      value: "",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      },
    });
  });

  it("returns 400 for invalid nutrition payload", async () => {
    const handler = findRouteHandler("post", "/api/nutrition/calculate");
    const response = createMockResponse();

    await handler(
      {
        body: {},
      },
      response
    );

    expect(response.statusCode).toBe(400);
    expect(response.payload).toEqual({
      error: "Body must include an ingredients array.",
    });
  });
});
