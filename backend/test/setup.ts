process.env.NODE_ENV = "test";
process.env.AUTH_PROVIDER_MODE = process.env.AUTH_PROVIDER_MODE ?? "legacy_only";
process.env.AUTH_JWT_SECRET = process.env.AUTH_JWT_SECRET ?? "unit-test-secret";
process.env.CSRF_SECRET = process.env.CSRF_SECRET ?? "unit-test-csrf-secret";
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? "error";
