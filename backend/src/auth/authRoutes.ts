import { randomUUID } from "node:crypto";
import { type Express, type Response } from "express";
import { type Db } from "mongodb";
import { runtimeConfig } from "../config/runtime.js";
import { type UserRecord } from "../config/types.js";
import { enforceRateLimit } from "../shared/rateLimit.js";
import { hashPassword, verifyPassword } from "./authCrypto.js";
import {
  clearAuthCookie,
  createUniqueDisplayName,
  getAuthUser,
  isAdminEmail,
  setAuthCookie,
  toClientUser,
} from "./authSession.js";
import { createAuthToken } from "./authToken.js";
import { clearCsrfCookie, issueCsrfToken } from "./csrf.js";

type GetDatabase = () => Promise<Db>;

const LEGACY_AUTH_RETIRED_PAYLOAD = {
  error: "Legacy authentication is no longer available. Continue with Clerk sign-in.",
  code: "legacy_auth_retired",
  authProviderMode: runtimeConfig.authProviderMode,
} as const;

const isLegacyAuthEnabled = () => runtimeConfig.authProviderMode !== "clerk_only";

const respondLegacyAuthRetired = (res: Response) => {
  res.status(410).json(LEGACY_AUTH_RETIRED_PAYLOAD);
};

export const registerAuthRoutes = (app: Express, getDatabase: GetDatabase) => {
  app.get("/api/auth/csrf", (_req, res) => {
    const csrfToken = issueCsrfToken(res);
    res.json({ csrfToken });
  });

  app.post("/api/auth/register", async (req, res) => {
    try {
      if (!isLegacyAuthEnabled()) {
        respondLegacyAuthRetired(res);
        return;
      }

      if (!(await enforceRateLimit(req, res, "auth-register", 10, 15 * 60 * 1000))) {
        return;
      }

      const db = await getDatabase();

      const emailRaw =
        typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const passwordRaw =
        typeof req.body?.password === "string" ? req.body.password : "";
      const displayNameRaw =
        typeof req.body?.displayName === "string" ? req.body.displayName : "";

      if (!/^\S+@\S+\.\S+$/.test(emailRaw)) {
        res.status(400).json({ error: "A valid email is required." });
        return;
      }

      if (passwordRaw.length < 8 || passwordRaw.length > 72) {
        res.status(400).json({ error: "Password must be 8-72 characters." });
        return;
      }

      const users = db.collection<UserRecord>("users");
      const existing = await users.findOne({ email: emailRaw });
      if (existing) {
        res.status(409).json({ error: "Email is already registered." });
        return;
      }

      const now = new Date();
      const displayName = await createUniqueDisplayName(db, displayNameRaw, emailRaw);

      const user: UserRecord = {
        id: randomUUID(),
        email: emailRaw,
        passwordHash: await hashPassword(passwordRaw),
        displayName: displayName.displayName,
        displayNameNormalized: displayName.displayNameNormalized,
        role: isAdminEmail(emailRaw) ? "admin" : "member",
        authProvider: "legacy",
        clerkUserId: null,
        emailVerified: false,
        migratedFromLegacyAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await users.insertOne(user);

      const token = createAuthToken(user);
      setAuthCookie(res, token);

      res.status(201).json({ user: toClientUser(user) });
    } catch (error) {
      console.error("Failed to register", error);
      res.status(500).json({ error: "Failed to register." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      if (!isLegacyAuthEnabled()) {
        respondLegacyAuthRetired(res);
        return;
      }

      if (!(await enforceRateLimit(req, res, "auth-login", 12, 15 * 60 * 1000))) {
        return;
      }

      const db = await getDatabase();
      const emailRaw =
        typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const passwordRaw =
        typeof req.body?.password === "string" ? req.body.password : "";

      if (!emailRaw || !passwordRaw) {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }

      const users = db.collection<UserRecord>("users");
      const user = await users.findOne({ email: emailRaw });
      if (!user) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      if (typeof user.passwordHash !== "string" || user.passwordHash.length === 0) {
        res.status(410).json({
          error:
            "This account now uses Clerk authentication. Use Clerk sign-in and reset your password there.",
          code: "legacy_password_unavailable",
        });
        return;
      }

      const matches = await verifyPassword(passwordRaw, user.passwordHash);
      if (!matches) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      if (isAdminEmail(user.email) && user.role !== "admin") {
        await users.updateOne(
          { id: user.id },
          {
            $set: {
              role: "admin",
              updatedAt: new Date(),
            },
          }
        );
        user.role = "admin";
      }

      const token = createAuthToken(user);
      setAuthCookie(res, token);

      res.json({ user: toClientUser(user) });
    } catch (error) {
      console.error("Failed to login", error);
      res.status(500).json({ error: "Failed to login." });
    }
  });

  app.post("/api/auth/logout", (_req, res) => {
    if (!isLegacyAuthEnabled()) {
      clearAuthCookie(res);
      clearCsrfCookie(res);
      respondLegacyAuthRetired(res);
      return;
    }

    clearAuthCookie(res);
    clearCsrfCookie(res);
    res.json({ ok: true });
  });

  app.get("/api/auth/me", async (req, res) => {
    try {
      const db = await getDatabase();
      const user = await getAuthUser(req, db);

      if (!user) {
        res.json({ user: null });
        return;
      }

      res.json({ user: toClientUser(user) });
    } catch (error) {
      console.error("Failed to load session", error);
      res.status(500).json({ error: "Failed to load session." });
    }
  });
};
