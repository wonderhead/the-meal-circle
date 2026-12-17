import { type Express, type Request, type Response } from "express";
import { logError } from "../shared/logger.js";

export const registerErrorHandler = (app: Express) => {
  app.use(
    (
      error: unknown,
      req: Request,
      res: Response,
      _next: (error?: unknown) => void
    ) => {
      logError("Unhandled server error", {
        requestId: req.requestId ?? null,
        error,
      });
      res.status(500).json({ error: "Internal server error." });
    }
  );
};
