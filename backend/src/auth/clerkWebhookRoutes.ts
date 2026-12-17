import express, { type Express, type Request } from "express";
import { verifyWebhook } from "@clerk/backend/webhooks";
import { type Db } from "mongodb";
import { runtimeConfig } from "../config/runtime.js";
import { type AuthWebhookEventRecord } from "../config/types.js";
import { logError, logInfo, logWarn } from "../shared/logger.js";
import { syncUserFromClerkWebhook, unlinkClerkUser } from "./clerkAuth.js";

type GetDatabase = () => Promise<Db>;

const CLERK_WEBHOOK_PATH = "/api/webhooks/clerk";

const buildWebhookRequest = (req: Request) => {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (!value) {
      continue;
    }

    if (Array.isArray(value)) {
      headers.set(key, value.join(","));
      continue;
    }

    headers.set(key, value);
  }

  const forwardedProtocol = Array.isArray(req.headers["x-forwarded-proto"])
    ? req.headers["x-forwarded-proto"][0]
    : req.headers["x-forwarded-proto"];
  const protocol =
    (typeof forwardedProtocol === "string" && forwardedProtocol.trim().split(",")[0]) ||
    req.protocol ||
    "https";
  const host = req.get("host") ?? "localhost";
  const body = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(JSON.stringify(req.body ?? {}), "utf8");

  return new Request(`${protocol}://${host}${req.originalUrl}`, {
    method: req.method,
    headers,
    body: new Uint8Array(body),
  });
};

const getWebhookEventId = (req: Request, event: { id?: unknown }) => {
  const headerValue = req.headers["svix-id"];
  const svixId = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (typeof svixId === "string" && svixId.trim()) {
    return svixId.trim();
  }

  if (typeof event.id === "string" && event.id.trim()) {
    return event.id.trim();
  }

  return null;
};

const processWebhookEvent = async (
  db: Db,
  event: Awaited<ReturnType<typeof verifyWebhook>>
) => {
  if (event.type === "user.created" || event.type === "user.updated") {
    await syncUserFromClerkWebhook(db, event.data);
    return;
  }

  if (event.type === "user.deleted" && typeof event.data.id === "string") {
    await unlinkClerkUser(db, event.data.id);
  }
};

export const registerClerkWebhookRoutes = (app: Express, getDatabase: GetDatabase) => {
  app.post(CLERK_WEBHOOK_PATH, express.raw({ type: "application/json" }), async (req, res) => {
    if (runtimeConfig.authProviderMode === "legacy_only") {
      res.status(204).end();
      return;
    }

    if (!runtimeConfig.clerkWebhookSecret) {
      logWarn("Clerk webhook received but CLERK_WEBHOOK_SECRET is not configured.", {
        requestId: req.requestId ?? null,
      });
      res.status(503).json({ error: "Clerk webhook is not configured." });
      return;
    }

    let event: Awaited<ReturnType<typeof verifyWebhook>>;
    try {
      event = await verifyWebhook(buildWebhookRequest(req), {
        signingSecret: runtimeConfig.clerkWebhookSecret,
      });
    } catch (error) {
      logWarn("Invalid Clerk webhook signature.", {
        requestId: req.requestId ?? null,
        error,
      });
      res.status(400).json({ error: "Invalid Clerk webhook event." });
      return;
    }

    try {
      const webhookEventId = getWebhookEventId(req, event as { id?: unknown });
      if (!webhookEventId) {
        res.status(400).json({ error: "Missing webhook event id." });
        return;
      }

      const db = await getDatabase();
      const events = db.collection<AuthWebhookEventRecord>("auth_webhook_events");
      const now = new Date();
      const existing = await events.findOne({ id: webhookEventId });

      if (existing?.processedAt) {
        res.json({ ok: true, duplicate: true });
        return;
      }

      if (!existing) {
        await events.insertOne({
          id: webhookEventId,
          type: event.type,
          processedAt: null,
          receivedAt: now,
          attempts: 1,
          lastAttemptAt: now,
        });
      } else {
        await events.updateOne(
          { id: webhookEventId },
          {
            $inc: { attempts: 1 },
            $set: {
              type: event.type,
              lastAttemptAt: now,
            },
          }
        );
      }

      await processWebhookEvent(db, event);

      await events.updateOne(
        { id: webhookEventId },
        {
          $set: {
            processedAt: new Date(),
            lastAttemptAt: new Date(),
          },
        }
      );

      res.json({ ok: true });
    } catch (error) {
      logError("Failed to process Clerk webhook event.", {
        requestId: req.requestId ?? null,
        error,
      });
      res.status(500).json({ error: "Failed to process webhook event." });
    }
  });

  logInfo("Clerk webhook route registered.", {
    path: CLERK_WEBHOOK_PATH,
  });
};
