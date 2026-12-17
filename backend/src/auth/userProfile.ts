import { randomBytes } from "node:crypto";
import { type Db } from "mongodb";
import { type UserRecord } from "../config/types.js";
import { cleanText, normalizeDisplayName } from "../shared/text.js";

const toDisplayNameFallback = (email: string) => {
  const localPart = email.split("@")[0] ?? "Chef";
  const cleaned = localPart.replace(/[^a-z0-9]+/gi, " ").trim();
  if (!cleaned) {
    return "Chef";
  }

  return cleaned
    .split(" ")
    .map((word) => `${word[0]?.toUpperCase() ?? ""}${word.slice(1).toLowerCase()}`)
    .join(" ")
    .slice(0, 40);
};

const makeDisplayNameCandidate = (value: string) => {
  const cleaned = cleanText(value);
  if (!cleaned) {
    return "Chef";
  }

  return cleaned.slice(0, 40);
};

export const createUniqueDisplayName = async (
  db: Db,
  desiredDisplayName: string,
  email: string
): Promise<{ displayName: string; displayNameNormalized: string }> => {
  const baseDisplayName = makeDisplayNameCandidate(
    desiredDisplayName || toDisplayNameFallback(email)
  );
  const users = db.collection<UserRecord>("users");

  for (let index = 0; index < 100; index += 1) {
    const candidate =
      index === 0
        ? baseDisplayName
        : `${baseDisplayName.slice(0, 32).trim()} ${index + 1}`;
    const normalized = normalizeDisplayName(candidate);

    if (!normalized) {
      continue;
    }

    const exists = await users.findOne({ displayNameNormalized: normalized });
    if (!exists) {
      return {
        displayName: candidate,
        displayNameNormalized: normalized,
      };
    }
  }

  const randomDisplayName = `Chef ${randomBytes(3).toString("hex")}`;
  return {
    displayName: randomDisplayName,
    displayNameNormalized: normalizeDisplayName(randomDisplayName),
  };
};
