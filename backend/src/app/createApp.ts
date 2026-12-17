import cors from "cors";
import express from "express";
import { registerAuthRoutes } from "../auth/authRoutes.js";
import { registerClerkWebhookRoutes } from "../auth/clerkWebhookRoutes.js";
import { registerCommunityRoutes } from "../community/communityRoutes.js";
import { runtimeConfig } from "../config/runtime.js";
import { createDatabaseAccess } from "../db/databaseSetup.js";
import { registerMealPlanRoutes } from "../mealPlans/mealPlanRoutes.js";
import { registerNutritionRoutes } from "../nutrition/nutritionRoutes.js";
import { registerRecipeRoutes } from "../recipes/recipeRoutes.js";
import { logError } from "../shared/logger.js";
import { initializeRateLimiter } from "../shared/rateLimit.js";
import { createCorsOptions } from "./corsPolicy.js";
import { registerCsrfMiddleware } from "./csrfMiddleware.js";
import { registerErrorHandler } from "./errorHandler.js";
import { registerRequestContext } from "./requestContext.js";
import { registerSecurityHeaders } from "./securityHeaders.js";

export const createApp = () => {
  const app = express();
  const { ensureDatabaseSetup, getDatabase } = createDatabaseAccess();
  initializeRateLimiter();

  app.set("trust proxy", runtimeConfig.trustProxyHops);

  registerRequestContext(app);
  registerSecurityHeaders(app);
  app.use(cors(createCorsOptions()));
  registerClerkWebhookRoutes(app, getDatabase);
  app.use(express.json({ limit: "1mb" }));
  registerCsrfMiddleware(app);

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/health/live", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/health/ready", async (req, res) => {
    try {
      const db = await getDatabase();
      await db.command({ ping: 1 });
      res.json({ status: "ready" });
    } catch (error) {
      logError("Readiness check failed", {
        requestId: req.requestId ?? null,
        error,
      });
      res.status(503).json({ status: "not_ready" });
    }
  });

  registerAuthRoutes(app, getDatabase);
  registerRecipeRoutes(app, getDatabase);
  registerNutritionRoutes(app, getDatabase);
  registerCommunityRoutes(app, getDatabase);
  registerMealPlanRoutes(app, getDatabase);

  registerErrorHandler(app);

  return {
    app,
    ensureDatabaseSetup,
  };
};
