export type LogLevel = "error" | "warn" | "info" | "debug";
export type AuthProviderMode = "legacy_only" | "dual" | "clerk_only";

const parseCommaSeparated = (raw: string) =>
  raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => value.replace(/\/+$/, ""));

const parseTrustProxyHops = (raw: string | undefined) => {
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN;
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 1;
  }
  return parsed;
};

const parseLogLevel = (raw: string | undefined): LogLevel => {
  if (raw === "error" || raw === "warn" || raw === "info" || raw === "debug") {
    return raw;
  }
  return "info";
};

const parseAuthProviderMode = (raw: string | undefined): AuthProviderMode => {
  if (raw === "legacy_only" || raw === "dual" || raw === "clerk_only") {
    return raw;
  }

  return "dual";
};

const parseOptionalList = (raw: string | undefined) => {
  const value = raw?.trim();
  if (!value) {
    return null;
  }

  return value
    .split(",")
    .map((segment) => segment.trim())
    .filter(Boolean);
};

const NODE_ENV = process.env.NODE_ENV ?? "development";
const isProduction = NODE_ENV === "production";
const configuredCorsOrigins = parseCommaSeparated(process.env.CORS_ALLOWED_ORIGINS ?? "");
const fallbackCorsOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];
const corsAllowedOrigins =
  configuredCorsOrigins.length > 0 ? configuredCorsOrigins : fallbackCorsOrigins;

if (isProduction && configuredCorsOrigins.length === 0) {
  throw new Error("CORS_ALLOWED_ORIGINS is required in production.");
}

const rateLimitRedisUrl = process.env.RATE_LIMIT_REDIS_URL?.trim() || null;
if (isProduction && !rateLimitRedisUrl) {
  throw new Error("RATE_LIMIT_REDIS_URL is required in production.");
}

const authProviderMode = parseAuthProviderMode(process.env.AUTH_PROVIDER_MODE);
const clerkSecretKey = process.env.CLERK_SECRET_KEY?.trim() || null;
const clerkWebhookSecret = process.env.CLERK_WEBHOOK_SECRET?.trim() || null;
const clerkPublishableKey = process.env.CLERK_PUBLISHABLE_KEY?.trim() || null;
const clerkAllowedAudience = parseOptionalList(process.env.CLERK_ALLOWED_AUDIENCE);

if (isProduction && authProviderMode !== "legacy_only" && !clerkSecretKey) {
  throw new Error("CLERK_SECRET_KEY is required when AUTH_PROVIDER_MODE uses Clerk.");
}

if (isProduction && authProviderMode !== "legacy_only" && !clerkWebhookSecret) {
  throw new Error("CLERK_WEBHOOK_SECRET is required when AUTH_PROVIDER_MODE uses Clerk.");
}

if (isProduction && authProviderMode !== "legacy_only" && !clerkPublishableKey) {
  throw new Error("CLERK_PUBLISHABLE_KEY is required when AUTH_PROVIDER_MODE uses Clerk.");
}

export const runtimeConfig = {
  nodeEnv: NODE_ENV,
  isProduction,
  corsAllowedOrigins,
  trustProxyHops: parseTrustProxyHops(process.env.TRUST_PROXY_HOPS),
  rateLimitRedisUrl,
  logLevel: parseLogLevel(process.env.LOG_LEVEL),
  authProviderMode,
  clerkSecretKey,
  clerkWebhookSecret,
  clerkPublishableKey,
  clerkAllowedAudience,
} as const;
