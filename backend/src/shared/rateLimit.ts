import { type Request, type Response } from "express";
import { runtimeConfig } from "../config/runtime.js";
import { type RateBucket } from "../config/types.js";
import { logError, logInfo, logWarn } from "./logger.js";
import { consumeRedisRateLimit } from "./redisRateLimitStore.js";

type RateLimitResult = {
  allowed: boolean;
  count: number;
  resetAt: number;
};

type RateLimitStore = {
  consume: (key: string, max: number, windowMs: number) => Promise<RateLimitResult>;
};

const inMemoryRateBuckets = new Map<string, RateBucket>();

export const consumeRateLimit = (key: string, max: number, windowMs: number) => {
  const now = Date.now();
  const existing = inMemoryRateBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    inMemoryRateBuckets.set(key, {
      count: 1,
      resetAt: now + windowMs,
    });
    return true;
  }

  if (existing.count >= max) {
    return false;
  }

  existing.count += 1;
  return true;
};

const inMemoryStore: RateLimitStore = {
  consume: async (key, max, windowMs) => {
    const now = Date.now();
    const existing = inMemoryRateBuckets.get(key);

    if (!existing || existing.resetAt <= now) {
      const resetAt = now + windowMs;
      inMemoryRateBuckets.set(key, {
        count: 1,
        resetAt,
      });
      return {
        allowed: true,
        count: 1,
        resetAt,
      };
    }

    if (existing.count >= max) {
      return {
        allowed: false,
        count: existing.count,
        resetAt: existing.resetAt,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      count: existing.count,
      resetAt: existing.resetAt,
    };
  },
};

const buildRedisStore = (redisUrl: string): RateLimitStore => ({
  consume: async (key, max, windowMs) => {
    const result = await consumeRedisRateLimit(redisUrl, `health_app_rate:${key}`, windowMs);
    return {
      allowed: result.count <= max,
      count: result.count,
      resetAt: result.resetAt,
    };
  },
});

let activeRateLimitStore: RateLimitStore = inMemoryStore;
let rateLimiterInitialized = false;

export const initializeRateLimiter = () => {
  if (rateLimiterInitialized) {
    return;
  }

  if (!runtimeConfig.rateLimitRedisUrl) {
    logInfo("Rate limiter initialized with in-memory store.");
    rateLimiterInitialized = true;
    return;
  }

  try {
    activeRateLimitStore = buildRedisStore(runtimeConfig.rateLimitRedisUrl);
    logInfo("Rate limiter initialized with Redis store.");
  } catch (error) {
    if (runtimeConfig.isProduction) {
      throw error;
    }

    activeRateLimitStore = inMemoryStore;
    logWarn("Failed to initialize Redis rate limiter. Falling back to in-memory store.", {
      error,
    });
  } finally {
    rateLimiterInitialized = true;
  }
};

initializeRateLimiter();

export const enforceRateLimit = async (
  req: Request,
  res: Response,
  key: string,
  max: number,
  windowMs: number,
  userId?: string
) => {
  const sourceIp = req.ip ?? req.socket.remoteAddress ?? "unknown";
  const rateKey = `${key}:${userId ?? "anonymous"}:${sourceIp}`;

  try {
    const result = await activeRateLimitStore.consume(rateKey, max, windowMs);

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - result.count)));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(result.resetAt / 1000)));

    if (result.allowed) {
      return true;
    }

    res.status(429).json({ error: "Too many requests. Please try again shortly." });
    return false;
  } catch (error) {
    logError("Rate limiter store failure", {
      key,
      userId: userId ?? "anonymous",
      sourceIp,
      requestId: req.requestId ?? null,
      error,
    });

    if (runtimeConfig.isProduction) {
      res.status(503).json({ error: "Request protection is temporarily unavailable." });
      return false;
    }

    return true;
  }
};

