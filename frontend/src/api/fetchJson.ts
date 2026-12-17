export const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_PATH = "/api/auth/csrf";
const CSRF_HEADER = "X-CSRF-Token";
const SHOULD_ENFORCE_CSRF = import.meta.env.MODE !== "test";

type ErrorPayload = {
  error?: string;
};

type AccessTokenProvider = () => Promise<string | null>;

let csrfTokenCache: string | null = null;
let csrfTokenPromise: Promise<string> | null = null;
let accessTokenProvider: AccessTokenProvider | null = null;

const normalizeMethod = (value: string | undefined) => (value ?? "GET").toUpperCase();

export const setAccessTokenProvider = (provider: AccessTokenProvider | null) => {
  accessTokenProvider = provider;
};

const buildRequestHeaders = async (init: RequestInit) => {
  const headers: Record<string, string> = {};
  if (init.body) {
    headers["Content-Type"] = "application/json";
  }

  if (init.headers) {
    const existing = new Headers(init.headers);
    existing.forEach((value, key) => {
      headers[key === "content-type" ? "Content-Type" : key] = value;
    });
  }

  if (accessTokenProvider) {
    const token = await accessTokenProvider().catch(() => null);
    if (typeof token === "string" && token.trim()) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  return headers;
};

const requestJson = async <T,>(path: string, init: RequestInit = {}) => {
  const headers = await buildRequestHeaders(init);
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...init,
    headers,
  });

  const payload = (await response.json().catch(() => null)) as (T & ErrorPayload) | null;

  return {
    response,
    payload,
  };
};

const fetchCsrfToken = async () => {
  const { response, payload } = await requestJson<{ csrfToken?: string }>(CSRF_PATH, {
    method: "GET",
  });

  if (!response.ok || typeof payload?.csrfToken !== "string" || payload.csrfToken.length < 16) {
    throw new Error(payload?.error ?? "Unable to load CSRF token");
  }

  csrfTokenCache = payload.csrfToken;
  return payload.csrfToken;
};

const getCsrfToken = async () => {
  if (csrfTokenCache) {
    return csrfTokenCache;
  }

  if (!csrfTokenPromise) {
    csrfTokenPromise = fetchCsrfToken().finally(() => {
      csrfTokenPromise = null;
    });
  }

  return csrfTokenPromise;
};

const withCsrfHeader = (headers: HeadersInit | undefined, token: string): HeadersInit => {
  const normalized = new Headers(headers ?? {});
  normalized.set(CSRF_HEADER, token);
  return normalized;
};

const shouldRetryForCsrf = (
  isMutation: boolean,
  hasRetried: boolean,
  status: number,
  message: string | undefined
) => isMutation && !hasRetried && status === 403 && message?.toLowerCase().includes("csrf");

export const fetchJson = async <T,>(
  path: string,
  init: RequestInit = {},
  hasRetriedForCsrf = false
): Promise<T> => {
  const method = normalizeMethod(init.method);
  const isMutation = MUTATING_METHODS.has(method);

  let nextInit = init;
  if (SHOULD_ENFORCE_CSRF && isMutation && path !== CSRF_PATH) {
    const csrfToken = await getCsrfToken();
    nextInit = {
      ...init,
      headers: withCsrfHeader(init.headers, csrfToken),
    };
  }

  const { response, payload } = await requestJson<T>(path, nextInit);

  const csrfTokenFromPayload =
    payload &&
    typeof (payload as unknown as { csrfToken?: unknown }).csrfToken === "string"
      ? String((payload as unknown as { csrfToken: string }).csrfToken)
      : null;

  if (path === CSRF_PATH && csrfTokenFromPayload) {
    csrfTokenCache = csrfTokenFromPayload;
  }

  if (!response.ok) {
    const errorMessage = payload?.error ?? "Request failed";

    if (
      SHOULD_ENFORCE_CSRF &&
      shouldRetryForCsrf(isMutation, hasRetriedForCsrf, response.status, errorMessage)
    ) {
      csrfTokenCache = null;
      return fetchJson<T>(path, init, true);
    }

    throw new Error(errorMessage);
  }

  return payload as T;
};
