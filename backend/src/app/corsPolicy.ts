import { type CorsOptions } from "cors";
import { runtimeConfig } from "../config/runtime.js";

const normalizeOrigin = (value: string) => value.trim().replace(/\/+$/, "");

const allowedOriginSet = new Set(runtimeConfig.corsAllowedOrigins.map(normalizeOrigin));

export const createCorsOptions = (): CorsOptions => ({
  origin: (origin, callback) => {
    if (!origin) {
      callback(null, true);
      return;
    }

    const normalized = normalizeOrigin(origin);
    callback(null, allowedOriginSet.has(normalized));
  },
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token", "X-Request-Id"],
  exposedHeaders: ["X-Request-Id"],
  maxAge: 60 * 60,
});
