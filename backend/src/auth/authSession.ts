import { type Request, type Response } from "express";
import { type Db } from "mongodb";
import {
  ADMIN_EMAILS,
  AUTH_COOKIE_MAX_AGE_MS,
  AUTH_COOKIE_NAME,
} from "../config/constants.js";
import { runtimeConfig } from "../config/runtime.js";
import { type UserRecord } from "../config/types.js";
import { readCookieValue } from "../shared/cookies.js";
import { normalizeUserRole } from "../shared/text.js";
import { verifyAuthToken } from "./authToken.js";
import { resolveClerkIdentity, upsertOrLinkClerkUser } from "./clerkAuth.js";

export { createUniqueDisplayName } from "./userProfile.js";

export const isAdminEmail = (email: string) => ADMIN_EMAILS.has(email.toLowerCase());

export const setAuthCookie = (res: Response, token: string) => {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
    path: "/",
  });
};

export const clearAuthCookie = (res: Response) => {
  res.cookie(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    expires: new Date(0),
    path: "/",
  });
};

export const toClientUser = (user: UserRecord) => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  role: normalizeUserRole(user.role),
});

const getLegacyAuthUser = async (req: Request, db: Db) => {
  const token = readCookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
  if (!token) {
    return null;
  }

  const payload = verifyAuthToken(token);
  if (!payload) {
    return null;
  }

  const users = db.collection<UserRecord>("users");
  const user = await users.findOne({ id: payload.sub });
  if (!user) {
    return null;
  }

  if (isAdminEmail(user.email) && normalizeUserRole(user.role) !== "admin") {
    await users.updateOne(
      { id: user.id },
      {
        $set: {
          role: "admin",
          updatedAt: new Date(),
        },
      }
    );

    return {
      ...user,
      role: "admin",
    } as UserRecord;
  }

  return user;
};

const getClerkAuthUser = async (req: Request, db: Db) => {
  const clerkIdentity = await resolveClerkIdentity(req);
  if (!clerkIdentity) {
    return null;
  }

  return upsertOrLinkClerkUser(db, clerkIdentity);
};

export const getAuthUser = async (req: Request, db: Db) => {
  if (runtimeConfig.authProviderMode === "legacy_only") {
    return getLegacyAuthUser(req, db);
  }

  if (runtimeConfig.authProviderMode === "dual") {
    const clerkUser = await getClerkAuthUser(req, db);
    if (clerkUser) {
      return clerkUser;
    }

    return getLegacyAuthUser(req, db);
  }

  return getClerkAuthUser(req, db);
};

export const requireAuthUser = async (req: Request, res: Response, db: Db) => {
  const user = await getAuthUser(req, db);
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return null;
  }

  return user;
};

export const requireAdminUser = async (req: Request, res: Response, db: Db) => {
  const user = await requireAuthUser(req, res, db);
  if (!user) {
    return null;
  }

  if (normalizeUserRole(user.role) !== "admin") {
    res.status(403).json({ error: "Admin access required." });
    return null;
  }

  return user;
};
