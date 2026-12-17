import { createHmac, timingSafeEqual } from "node:crypto";
import {
  AUTH_TOKEN_TTL_SECONDS,
  JWT_SECRET,
} from "../config/constants.js";
import {
  type SessionClaims,
  type UserRecord,
} from "../config/types.js";
import { normalizeUserRole } from "../shared/text.js";

const encodeBase64UrlJson = (value: unknown) =>
  Buffer.from(JSON.stringify(value), "utf8").toString("base64url");

const parseBase64UrlJson = (value: string) => {
  try {
    return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown;
  } catch {
    return null;
  }
};

export const createAuthToken = (user: UserRecord) => {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload: SessionClaims = {
    sub: user.id,
    email: user.email,
    role: normalizeUserRole(user.role),
    iat: issuedAt,
    exp: issuedAt + AUTH_TOKEN_TTL_SECONDS,
  };

  const header = encodeBase64UrlJson({ alg: "HS256", typ: "JWT" });
  const encodedPayload = encodeBase64UrlJson(payload);
  const signature = createHmac("sha256", JWT_SECRET)
    .update(`${header}.${encodedPayload}`)
    .digest("base64url");

  return `${header}.${encodedPayload}.${signature}`;
};

export const verifyAuthToken = (token: string): SessionClaims | null => {
  const [header, payload, signature] = token.split(".");
  if (!header || !payload || !signature) {
    return null;
  }

  const expectedSignature = createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);
  if (signatureBuffer.length !== expectedBuffer.length) {
    return null;
  }

  if (!timingSafeEqual(signatureBuffer, expectedBuffer)) {
    return null;
  }

  const parsedPayload = parseBase64UrlJson(payload);
  if (!parsedPayload || typeof parsedPayload !== "object") {
    return null;
  }

  const claims = parsedPayload as Partial<SessionClaims>;
  if (
    typeof claims.sub !== "string" ||
    typeof claims.email !== "string" ||
    (claims.role !== "member" && claims.role !== "admin") ||
    typeof claims.iat !== "number" ||
    typeof claims.exp !== "number"
  ) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (claims.exp <= nowSeconds) {
    return null;
  }

  return claims as SessionClaims;
};
