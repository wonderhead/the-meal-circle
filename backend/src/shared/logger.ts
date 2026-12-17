import { runtimeConfig, type LogLevel } from "../config/runtime.js";

const LOG_LEVEL_WEIGHT: Record<LogLevel, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const shouldLog = (level: LogLevel) =>
  LOG_LEVEL_WEIGHT[level] <= LOG_LEVEL_WEIGHT[runtimeConfig.logLevel];

const sanitizeMeta = (meta: Record<string, unknown> | undefined) => {
  if (!meta) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(meta).map(([key, value]) => {
      if (value instanceof Error) {
        return [
          key,
          {
            name: value.name,
            message: value.message,
            stack: value.stack,
          },
        ];
      }

      return [key, value];
    })
  );
};

const writeLog = (level: LogLevel, message: string, meta?: Record<string, unknown>) => {
  if (!shouldLog(level)) {
    return;
  }

  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };

  const serialized = JSON.stringify(payload);
  if (level === "error") {
    console.error(serialized);
    return;
  }

  if (level === "warn") {
    console.warn(serialized);
    return;
  }

  console.log(serialized);
};

export const logError = (message: string, meta?: Record<string, unknown>) =>
  writeLog("error", message, meta);

export const logWarn = (message: string, meta?: Record<string, unknown>) =>
  writeLog("warn", message, meta);

export const logInfo = (message: string, meta?: Record<string, unknown>) =>
  writeLog("info", message, meta);

export const logDebug = (message: string, meta?: Record<string, unknown>) =>
  writeLog("debug", message, meta);

