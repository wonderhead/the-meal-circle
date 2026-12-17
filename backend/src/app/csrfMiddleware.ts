import { type Express } from "express";
import { verifyCsrfRequest } from "../auth/csrf.js";

const CSRF_EXEMPT_PATHS = new Set(["/api/auth/csrf", "/api/webhooks/clerk"]);

export const registerCsrfMiddleware = (app: Express) => {
  app.use((req, res, next) => {
    if (CSRF_EXEMPT_PATHS.has(req.path)) {
      next();
      return;
    }

    if (verifyCsrfRequest(req)) {
      next();
      return;
    }

    res.status(403).json({ error: "CSRF validation failed." });
  });
};
