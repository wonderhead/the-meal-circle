import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { type Request, type Response } from "express";
import {
  AUTH_COOKIE_MAX_AGE_MS,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  CSRF_SECRET,
} from "../config/constants.js";
import { readCookieValue } from "../shared/cookies.js";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const signNonce = (nonce: string) =>
  createHmac("sha256", CSRF_SECRET).update(nonce).digest("base64url");

const getTokenParts = (token: string) => {
  const [nonce, signature] = token.split(".");
  if (!nonce || !signature) {
    return null;
  }

  return { nonce, signature };
};

const timingSafeEquals = (first: string, second: string) => {
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);
  if (firstBuffer.length !== secondBuffer.length) {
    return false;
  }

  return timingSafeEqual(firstBuffer, secondBuffer);
};

export const createCsrfToken = () => {
  const nonce = randomBytes(24).toString("base64url");
  const signature = signNonce(nonce);
  return `${nonce}.${signature}`;
};

export const verifyCsrfToken = (token: string) => {
  const parts = getTokenParts(token);
  if (!parts) {
    return false;
  }

  return timingSafeEquals(parts.signature, signNonce(parts.nonce));
};

export const setCsrfCookie = (res: Response, token: string) => {
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
    path: "/",
  });
};

export const clearCsrfCookie = (res: Response) => {
  res.cookie(CSRF_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    expires: new Date(0),
    path: "/",
  });
};

export const issueCsrfToken = (res: Response) => {
  const token = createCsrfToken();
  setCsrfCookie(res, token);
  return token;
};

export const verifyCsrfRequest = (req: Request) => {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return true;
  }

  const headerValue = req.headers[CSRF_HEADER_NAME];
  const requestToken = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const cookieToken = readCookieValue(req.headers.cookie, CSRF_COOKIE_NAME);

  if (!requestToken || !cookieToken) {
    return false;
  }

  if (!timingSafeEquals(requestToken, cookieToken)) {
    return false;
  }

  return verifyCsrfToken(requestToken);
};

