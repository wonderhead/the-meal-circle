import { randomUUID } from "node:crypto";
import { type Express } from "express";
import { logInfo } from "../shared/logger.js";

export const registerRequestContext = (app: Express) => {
  app.use((req, res, next) => {
    const requestId = randomUUID();
    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);

    const startedAt = Date.now();
    res.on("finish", () => {
      logInfo("HTTP request completed", {
        requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });

    next();
  });
};

