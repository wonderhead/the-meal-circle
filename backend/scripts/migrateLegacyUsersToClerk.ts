import "../src/loadEnv.js";
import { createClerkClient } from "@clerk/backend";
import { MongoClient } from "mongodb";
import { type UserRecord } from "../src/config/types.js";
import { normalizeUserRole } from "../src/shared/text.js";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "health-app";
const clerkSecretKey = process.env.CLERK_SECRET_KEY?.trim();

if (!uri) {
  throw new Error("MONGODB_URI is not set");
}

if (!clerkSecretKey) {
  throw new Error("CLERK_SECRET_KEY is required for migration script.");
}

const args = new Set(process.argv.slice(2));
const isApply = args.has("--apply");
const isDryRun = args.has("--dry-run") || !isApply;
const sendInvites = args.has("--send-invites");

const client = new MongoClient(uri);
const clerkClient = createClerkClient({ secretKey: clerkSecretKey });

const splitName = (displayName: string) => {
  const normalized = displayName.trim().replace(/\s+/g, " ");
  if (!normalized) {
    return {
      firstName: undefined,
      lastName: undefined,
    };
  }

  const [firstName, ...rest] = normalized.split(" ");
  const lastName = rest.join(" ").trim();

  return {
    firstName: firstName || undefined,
    lastName: lastName || undefined,
  };
};

const getEmailVerification = (
  user: Awaited<ReturnType<ReturnType<typeof createClerkClient>["users"]["getUser"]>>
) => {
  const primaryEmail = user.primaryEmailAddress ?? user.emailAddresses[0];
  if (!primaryEmail) {
    return false;
  }

  return primaryEmail.verification?.status === "verified";
};

const resolveClerkUserByEmail = async (email: string) => {
  const response = await clerkClient.users.getUserList({
    emailAddress: [email],
    limit: 1,
  });

  return response.data[0] ?? null;
};

const ensureClerkUser = async (user: UserRecord) => {
  const normalizedEmail = user.email.trim().toLowerCase();
  const existing = await resolveClerkUserByEmail(normalizedEmail);
  if (existing) {
    return { clerkUser: existing, created: false };
  }

  const name = splitName(user.displayName);
  const created = await clerkClient.users.createUser({
    emailAddress: [normalizedEmail],
    firstName: name.firstName,
    lastName: name.lastName,
    skipPasswordRequirement: true,
    skipPasswordChecks: true,
    privateMetadata: {
      role: normalizeUserRole(user.role),
    },
  });

  return { clerkUser: created, created: true };
};

const maybeSendInvite = async (email: string) => {
  if (!sendInvites || isDryRun) {
    return false;
  }

  await clerkClient.invitations.createInvitation({
    emailAddress: email,
    ignoreExisting: true,
    notify: true,
  });
  return true;
};

const run = async () => {
  await client.connect();
  const db = client.db(dbName);
  const users = db.collection<UserRecord>("users");

  const candidates = await users
    .find({
      $or: [
        { clerkUserId: { $exists: false } },
        { clerkUserId: null },
        { authProvider: { $ne: "clerk" } },
      ],
    })
    .toArray();

  let processed = 0;
  let linkedExisting = 0;
  let createdClerkUsers = 0;
  let missingEmail = 0;
  let inviteSent = 0;

  for (const user of candidates) {
    processed += 1;

    const email = user.email.trim().toLowerCase();
    if (!email) {
      missingEmail += 1;
      continue;
    }

    const { clerkUser, created } = await ensureClerkUser(user);
    if (created) {
      createdClerkUsers += 1;
    } else {
      linkedExisting += 1;
    }

    await clerkClient.users.updateUserMetadata(clerkUser.id, {
      privateMetadata: {
        role: normalizeUserRole(user.role),
      },
    });

    if (!isDryRun) {
      const now = new Date();
      await users.updateOne(
        { id: user.id },
        {
          $set: {
            clerkUserId: clerkUser.id,
            authProvider: "clerk",
            emailVerified: getEmailVerification(clerkUser),
            role: normalizeUserRole(user.role),
            migratedFromLegacyAt: user.migratedFromLegacyAt ?? now,
            updatedAt: now,
          },
        }
      );
    }

    const inviteWasSent = await maybeSendInvite(email);
    if (inviteWasSent) {
      inviteSent += 1;
    }
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        mode: isDryRun ? "dry-run" : "apply",
        sendInvites,
        processed,
        linkedExisting,
        createdClerkUsers,
        missingEmail,
        inviteSent,
      },
      null,
      2
    )
  );
};

run().catch((error) => {
  console.error("Legacy user migration to Clerk failed.", error);
  process.exit(1);
});
