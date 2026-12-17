import { randomUUID } from "node:crypto";
import {
  createClerkClient,
  verifyToken,
  type UserJSON,
} from "@clerk/backend";
import { type Request } from "express";
import { type Collection, type Db } from "mongodb";
import { runtimeConfig } from "../config/runtime.js";
import {
  type UserRecord,
  type UserRole,
} from "../config/types.js";
import { readCookieValue } from "../shared/cookies.js";
import { logError, logWarn } from "../shared/logger.js";
import { cleanText, normalizeUserRole } from "../shared/text.js";
import { createUniqueDisplayName } from "./userProfile.js";

const CLERK_SESSION_COOKIE_NAME = "__session";

const toNormalizedEmail = (value: string) => value.trim().toLowerCase();

const toDisplayNameFallback = (email: string) => {
  const localPart = email.split("@")[0] ?? "Chef";
  const cleaned = cleanText(localPart.replace(/[^a-z0-9]+/gi, " "));
  return cleaned || "Chef";
};

const parseRoleFromMetadata = (metadata: unknown): UserRole => {
  if (!metadata || typeof metadata !== "object") {
    return "member";
  }

  const role = (metadata as Record<string, unknown>).role;
  return normalizeUserRole(role);
};

const parseDisplayName = (input: {
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  email: string;
}) => {
  const fullName = cleanText(`${input.firstName ?? ""} ${input.lastName ?? ""}`);
  if (fullName) {
    return fullName.slice(0, 40);
  }

  if (input.username) {
    const username = cleanText(input.username);
    if (username) {
      return username.slice(0, 40);
    }
  }

  return toDisplayNameFallback(input.email).slice(0, 40);
};

const getBearerToken = (authorizationHeader: string | undefined) => {
  if (!authorizationHeader) {
    return null;
  }

  const [scheme, token] = authorizationHeader.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return null;
  }

  return token.trim() || null;
};

const getClerkSessionToken = (req: Request) => {
  const authorizationHeader = Array.isArray(req.headers.authorization)
    ? req.headers.authorization[0]
    : req.headers.authorization;
  const bearerToken = getBearerToken(authorizationHeader);
  if (bearerToken) {
    return bearerToken;
  }

  return readCookieValue(req.headers.cookie, CLERK_SESSION_COOKIE_NAME);
};

const isVerificationVerified = (verification: unknown) => {
  if (!verification || typeof verification !== "object") {
    return false;
  }

  return (verification as { status?: unknown }).status === "verified";
};

type PrimaryEmail = {
  email: string;
  emailVerified: boolean;
};

const getPrimaryEmailFromClerkUserJson = (user: UserJSON): PrimaryEmail | null => {
  const byPrimaryId = user.primary_email_address_id
    ? user.email_addresses.find((address) => address.id === user.primary_email_address_id)
    : null;
  const selected = byPrimaryId ?? user.email_addresses[0];
  if (!selected?.email_address) {
    return null;
  }

  return {
    email: toNormalizedEmail(selected.email_address),
    emailVerified: isVerificationVerified(selected.verification),
  };
};

const getPrimaryEmailFromClerkUser = (
  user: Awaited<ReturnType<ReturnType<typeof createClerkClient>["users"]["getUser"]>>
): PrimaryEmail | null => {
  const selected = user.primaryEmailAddress ?? user.emailAddresses[0];
  if (!selected?.emailAddress) {
    return null;
  }

  return {
    email: toNormalizedEmail(selected.emailAddress),
    emailVerified: isVerificationVerified(selected.verification),
  };
};

type ClerkResolvedIdentity = {
  clerkUserId: string;
  email: string;
  displayName: string;
  role: UserRole;
  emailVerified: boolean;
};

let clerkClient: ReturnType<typeof createClerkClient> | null = null;

const getClerkClient = () => {
  if (!runtimeConfig.clerkSecretKey) {
    return null;
  }

  if (!clerkClient) {
    clerkClient = createClerkClient({
      secretKey: runtimeConfig.clerkSecretKey,
      publishableKey: runtimeConfig.clerkPublishableKey ?? undefined,
    });
  }

  return clerkClient;
};

const parseClerkIdentityFromWebhookUser = (user: UserJSON): ClerkResolvedIdentity | null => {
  if (!user.id) {
    return null;
  }

  const primaryEmail = getPrimaryEmailFromClerkUserJson(user);
  if (!primaryEmail) {
    return null;
  }

  return {
    clerkUserId: user.id,
    email: primaryEmail.email,
    emailVerified: primaryEmail.emailVerified,
    role: parseRoleFromMetadata(user.private_metadata),
    displayName: parseDisplayName({
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.username,
      email: primaryEmail.email,
    }),
  };
};

export const hasClerkSession = (req: Request) => Boolean(getClerkSessionToken(req));

export const resolveClerkIdentity = async (req: Request): Promise<ClerkResolvedIdentity | null> => {
  const token = getClerkSessionToken(req);
  if (!token) {
    return null;
  }

  if (!runtimeConfig.clerkSecretKey) {
    logWarn("Clerk token supplied but CLERK_SECRET_KEY is not configured.", {
      requestId: req.requestId ?? null,
    });
    return null;
  }

  try {
    const claims = await verifyToken(token, {
      secretKey: runtimeConfig.clerkSecretKey,
      audience: runtimeConfig.clerkAllowedAudience ?? undefined,
    });

    if (!claims.sub) {
      return null;
    }

    const client = getClerkClient();
    if (!client) {
      return null;
    }

    const clerkUser = await client.users.getUser(String(claims.sub));
    const primaryEmail = getPrimaryEmailFromClerkUser(clerkUser);
    if (!primaryEmail) {
      return null;
    }

    return {
      clerkUserId: clerkUser.id,
      email: primaryEmail.email,
      emailVerified: primaryEmail.emailVerified,
      role: parseRoleFromMetadata(clerkUser.privateMetadata),
      displayName: parseDisplayName({
        firstName: clerkUser.firstName,
        lastName: clerkUser.lastName,
        username: clerkUser.username,
        email: primaryEmail.email,
      }),
    };
  } catch (error) {
    logWarn("Failed to verify Clerk identity.", {
      requestId: req.requestId ?? null,
      error,
    });
    return null;
  }
};

const upsertClerkMappedUser = async (
  users: Collection<UserRecord>,
  existing: UserRecord,
  identity: ClerkResolvedIdentity
) => {
  const now = new Date();
  const updates: Partial<UserRecord> = {};

  if (existing.email !== identity.email) {
    updates.email = identity.email;
  }
  if (existing.authProvider !== "clerk") {
    updates.authProvider = "clerk";
  }
  if (existing.clerkUserId !== identity.clerkUserId) {
    updates.clerkUserId = identity.clerkUserId;
  }
  if (existing.emailVerified !== identity.emailVerified) {
    updates.emailVerified = identity.emailVerified;
  }
  if (normalizeUserRole(existing.role) !== identity.role) {
    updates.role = identity.role;
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = now;
    await users.updateOne({ id: existing.id }, { $set: updates });
  }

  return {
    ...existing,
    ...updates,
  } as UserRecord;
};

export const upsertOrLinkClerkUser = async (
  db: Db,
  identity: ClerkResolvedIdentity
): Promise<UserRecord> => {
  const users = db.collection<UserRecord>("users");
  const existingByClerkId = await users.findOne({ clerkUserId: identity.clerkUserId });
  if (existingByClerkId) {
    return upsertClerkMappedUser(users, existingByClerkId, identity);
  }

  if (identity.emailVerified) {
    const existingByEmail = await users.findOne({ email: identity.email });
    if (existingByEmail) {
      const now = new Date();
      const updates: Partial<UserRecord> = {
        authProvider: "clerk",
        clerkUserId: identity.clerkUserId,
        emailVerified: identity.emailVerified,
        role: identity.role,
        updatedAt: now,
      };

      if (!existingByEmail.migratedFromLegacyAt) {
        updates.migratedFromLegacyAt = now;
      }

      await users.updateOne({ id: existingByEmail.id }, { $set: updates });
      return {
        ...existingByEmail,
        ...updates,
      } as UserRecord;
    }
  }

  const now = new Date();
  const displayName = await createUniqueDisplayName(db, identity.displayName, identity.email);
  const createdUser: UserRecord = {
    id: randomUUID(),
    email: identity.email,
    passwordHash: null,
    displayName: displayName.displayName,
    displayNameNormalized: displayName.displayNameNormalized,
    role: identity.role,
    authProvider: "clerk",
    clerkUserId: identity.clerkUserId,
    emailVerified: identity.emailVerified,
    migratedFromLegacyAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await users.insertOne(createdUser);
  return createdUser;
};

export const syncUserFromClerkWebhook = async (db: Db, user: UserJSON) => {
  const identity = parseClerkIdentityFromWebhookUser(user);
  if (!identity) {
    return;
  }

  await upsertOrLinkClerkUser(db, identity);
};

export const unlinkClerkUser = async (db: Db, clerkUserId: string) => {
  const users = db.collection<UserRecord>("users");
  await users.updateOne(
    { clerkUserId },
    {
      $set: {
        clerkUserId: null,
        authProvider: "legacy",
        updatedAt: new Date(),
      },
    }
  );
};

export const ensureClerkUserRoleMetadata = async (clerkUserId: string, role: UserRole) => {
  const client = getClerkClient();
  if (!client) {
    return;
  }

  try {
    await client.users.updateUserMetadata(clerkUserId, {
      privateMetadata: {
        role,
      },
    });
  } catch (error) {
    logError("Failed to sync role metadata to Clerk.", {
      clerkUserId,
      role,
      error,
    });
  }
};
