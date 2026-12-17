import fs from "node:fs/promises";
import path from "node:path";
import { cleanText } from "../../../shared/text.js";
import { type SourceRecipeCandidate } from "../types.js";

const JSON_LD_SCRIPT_PATTERN =
  /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

const stripWwwPrefix = (hostname: string) => hostname.replace(/^www\./i, "");

const safeUrl = (value: string | null | undefined) => {
  const trimmed = cleanText(value ?? "");
  if (!trimmed) {
    return null;
  }

  try {
    return new URL(trimmed).toString();
  } catch {
    return null;
  }
};

const toArray = <T>(value: T | T[] | null | undefined): T[] => {
  if (Array.isArray(value)) {
    return value;
  }

  if (value === null || value === undefined) {
    return [];
  }

  return [value];
};

const parseDurationToMinutes = (value: string | null | undefined) => {
  const cleaned = cleanText(value ?? "");
  if (!cleaned) {
    return null;
  }

  const match = cleaned.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) {
    return null;
  }

  const days = Number.parseInt(match[1] ?? "0", 10);
  const hours = Number.parseInt(match[2] ?? "0", 10);
  const minutes = Number.parseInt(match[3] ?? "0", 10);
  const seconds = Number.parseInt(match[4] ?? "0", 10);

  if (![days, hours, minutes, seconds].every(Number.isFinite)) {
    return null;
  }

  const totalMinutes = days * 24 * 60 + hours * 60 + minutes + Math.round(seconds / 60);
  return totalMinutes > 0 ? totalMinutes : null;
};

const asStringList = (value: unknown): string[] => {
  if (typeof value === "string") {
    const cleaned = cleanText(value);
    if (!cleaned) {
      return [];
    }

    return cleaned
      .split(",")
      .map((entry) => cleanText(entry))
      .filter(Boolean);
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === "string" ? cleanText(entry) : ""))
      .filter(Boolean);
  }

  return [];
};

const parseInstructionNodes = (value: unknown): string[] => {
  if (!value) {
    return [];
  }

  if (typeof value === "string") {
    return cleanText(value)
      .split(/\r?\n+|(?<=[.!?])\s+/)
      .map((instruction) => cleanText(instruction))
      .filter(Boolean);
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => parseInstructionNodes(item));
  }

  if (typeof value === "object") {
    const node = value as Record<string, unknown>;

    if (typeof node.text === "string") {
      return parseInstructionNodes(node.text);
    }

    if (typeof node.name === "string") {
      return parseInstructionNodes(node.name);
    }

    if (node.itemListElement) {
      return parseInstructionNodes(node.itemListElement);
    }
  }

  return [];
};

const parseImageUrl = (value: unknown): string | null => {
  if (typeof value === "string") {
    return safeUrl(value);
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const resolved = parseImageUrl(entry);
      if (resolved) {
        return resolved;
      }
    }
    return null;
  }

  if (value && typeof value === "object") {
    const node = value as Record<string, unknown>;
    if (typeof node.url === "string") {
      return safeUrl(node.url);
    }
  }

  return null;
};

const parseAuthorName = (value: unknown): string | null => {
  if (typeof value === "string") {
    const cleaned = cleanText(value);
    return cleaned || null;
  }

  if (Array.isArray(value)) {
    for (const author of value) {
      const parsed = parseAuthorName(author);
      if (parsed) {
        return parsed;
      }
    }
    return null;
  }

  if (value && typeof value === "object") {
    const node = value as Record<string, unknown>;
    if (typeof node.name === "string") {
      const cleaned = cleanText(node.name);
      return cleaned || null;
    }
  }

  return null;
};

const parseYield = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return `${value} ${value === 1 ? "serving" : "servings"}`;
  }

  if (typeof value === "string") {
    const cleaned = cleanText(value);
    return cleaned || null;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const parsed = parseYield(entry);
      if (parsed) {
        return parsed;
      }
    }
  }

  return null;
};

const parsePotentialJson = (rawScript: string): unknown | null => {
  const cleaned = rawScript
    .trim()
    .replace(/^<!--/, "")
    .replace(/-->$/, "")
    .trim();

  if (!cleaned) {
    return null;
  }

  try {
    return JSON.parse(cleaned) as unknown;
  } catch {
    return null;
  }
};

const hasRecipeType = (value: unknown): boolean => {
  const typeValues = toArray((value as Record<string, unknown>)["@type"]);

  return typeValues.some((typeValue) => {
    if (typeof typeValue !== "string") {
      return false;
    }

    return typeValue.toLowerCase() === "recipe";
  });
};

const collectRecipeNodes = (value: unknown): Array<Record<string, unknown>> => {
  if (!value) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => collectRecipeNodes(entry));
  }

  if (typeof value !== "object") {
    return [];
  }

  const node = value as Record<string, unknown>;
  const recipes: Array<Record<string, unknown>> = [];

  if (hasRecipeType(node)) {
    recipes.push(node);
  }

  if (node["@graph"]) {
    recipes.push(...collectRecipeNodes(node["@graph"]));
  }

  return recipes;
};

const extractJsonLdBlocks = (html: string) => {
  const blocks: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = JSON_LD_SCRIPT_PATTERN.exec(html))) {
    blocks.push(match[1] ?? "");
  }

  return blocks;
};

export const parseJsonLdRecipeFromHtml = (
  html: string,
  pageUrl: string
): SourceRecipeCandidate | null => {
  const blocks = extractJsonLdBlocks(html);
  const parsedBlocks = blocks.map((block) => parsePotentialJson(block)).filter(Boolean);
  const recipeNodes = parsedBlocks.flatMap((block) => collectRecipeNodes(block));

  if (recipeNodes.length === 0) {
    return null;
  }

  const recipeNode = recipeNodes[0];
  const name = cleanText(String(recipeNode.name ?? ""));
  if (!name) {
    return null;
  }

  const instructions = parseInstructionNodes(recipeNode.recipeInstructions);
  const ingredients = asStringList(recipeNode.recipeIngredient);

  const parsedPageUrl = safeUrl(pageUrl);
  const hostname = parsedPageUrl ? stripWwwPrefix(new URL(parsedPageUrl).hostname) : "provided URL";

  const totalTimeMinutes =
    parseDurationToMinutes(typeof recipeNode.totalTime === "string" ? recipeNode.totalTime : null) ??
    ((parseDurationToMinutes(typeof recipeNode.prepTime === "string" ? recipeNode.prepTime : null) ??
      0) +
      (parseDurationToMinutes(typeof recipeNode.cookTime === "string" ? recipeNode.cookTime : null) ??
        0) ||
      null);

  const tags = Array.from(
    new Set([
      ...asStringList(recipeNode.keywords),
      ...asStringList(recipeNode.recipeCategory),
      ...asStringList(recipeNode.recipeCuisine),
    ])
  );

  return {
    source: "url_jsonld",
    sourceName: hostname,
    sourceUrl: parsedPageUrl,
    licenseNote:
      "Imported from a user-provided URL. Validate rights and site terms before redistribution.",
    name,
    image: parseImageUrl(recipeNode.image),
    timeMinutes: totalTimeMinutes,
    servingsText: parseYield(recipeNode.recipeYield),
    summary: cleanText(String(recipeNode.description ?? "")) || instructions[0] || null,
    intro: cleanText(String(recipeNode.description ?? "")) || instructions[0] || null,
    creator: parseAuthorName(recipeNode.author),
    tags,
    categoryHints: [...asStringList(recipeNode.recipeCategory), ...asStringList(recipeNode.recipeCuisine)],
    ingredients,
    instructions,
  };
};

const mapWithConcurrency = async <TInput, TOutput>(
  items: TInput[],
  limit: number,
  mapper: (item: TInput, index: number) => Promise<TOutput>
) => {
  const results: TOutput[] = new Array(items.length);
  let currentIndex = 0;

  const workers = Array.from({ length: Math.max(1, limit) }, async () => {
    while (true) {
      const index = currentIndex;
      currentIndex += 1;

      if (index >= items.length) {
        return;
      }

      results[index] = await mapper(items[index], index);
    }
  });

  await Promise.all(workers);
  return results;
};

export const readUrlListFromFile = async (filePath: string) => {
  const absolutePath = path.resolve(filePath);
  const fileContent = await fs.readFile(absolutePath, "utf8");

  return fileContent
    .split(/\r?\n/)
    .map((line) => cleanText(line))
    .filter((line) => line.length > 0 && !line.startsWith("#"));
};

export type FetchJsonLdCandidatesOptions = {
  urls: string[];
  fetchImpl?: typeof fetch;
  concurrency?: number;
  logger?: Pick<Console, "warn">;
};

export const fetchJsonLdCandidatesFromUrls = async (
  options: FetchJsonLdCandidatesOptions
): Promise<SourceRecipeCandidate[]> => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const concurrency = Math.max(1, options.concurrency ?? 4);
  const logger = options.logger ?? console;

  const parsedUrls = options.urls
    .map((url) => safeUrl(url))
    .filter((url): url is string => Boolean(url));

  const candidates = await mapWithConcurrency(parsedUrls, concurrency, async (url) => {
    try {
      const response = await fetchImpl(url);
      if (!response.ok) {
        logger.warn(`Skipping ${url}: HTTP ${response.status}`);
        return null;
      }

      const html = await response.text();
      const candidate = parseJsonLdRecipeFromHtml(html, url);
      if (!candidate) {
        logger.warn(`Skipping ${url}: no parseable JSON-LD Recipe found.`);
      }
      return candidate;
    } catch (error) {
      logger.warn(
        `Skipping ${url}: ${(error instanceof Error ? error.message : "request failed")}`
      );
      return null;
    }
  });

  return candidates.filter((candidate): candidate is SourceRecipeCandidate => candidate !== null);
};
