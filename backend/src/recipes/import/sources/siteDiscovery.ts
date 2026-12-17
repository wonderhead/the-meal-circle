import { cleanText } from "../../../shared/text.js";

type Logger = Pick<Console, "log" | "warn">;

type RobotsPolicy = {
  disallowPaths: string[];
  crawlDelayMs: number;
  sitemapUrls: string[];
  blockedAll: boolean;
};

export type SiteDiscoveryOptions = {
  inputs: string[];
  targetRecipeCount: number;
  fetchImpl?: typeof fetch;
  logger?: Logger;
  perSiteRecipeLimit?: number;
  maxSitemapUrlsPerSite?: number;
  maxCrawlPagesPerSite?: number;
  maxDiscoveredRecipeUrlsTotal?: number;
  defaultDelayMs?: number;
};

export type SiteDiscoveryResult = {
  directRecipeUrls: string[];
  discoveredRecipeUrls: string[];
  allRecipeUrls: string[];
  siteSummaries: Array<{
    siteUrl: string;
    discoveredCount: number;
    blockedByRobots: boolean;
    usedSitemaps: number;
    crawledPages: number;
  }>;
};

const RECIPE_PATH_HINTS = [
  "/recipe",
  "/recipes",
  "/meal",
  "/cooking",
  "/dish",
  "/kitchen",
  "/food",
];

const CATEGORY_PATH_HINTS = [
  "/recipes",
  "/recipe",
  "/category",
  "/collections",
  "/dinner",
  "/lunch",
  "/breakfast",
  "/meal",
  "/food",
];

const LISTING_ROOT_SEGMENTS = new Set([
  "recipe",
  "recipes",
  "category",
  "categories",
  "collection",
  "collections",
  "meal",
  "meals",
  "food",
  "cooking",
  "blog",
  "blogs",
]);

const LISTING_SECTION_SEGMENTS = new Set([
  "page",
  "pages",
  "category",
  "categories",
  "tag",
  "tags",
  "collection",
  "collections",
  "search",
  "archive",
  "index",
]);

const MAX_SITEMAP_CATEGORY_URLS = 40;

const ABSOLUTE_URL_PATTERN = /^https?:\/\//i;

const normalizeUrl = (value: string): string | null => {
  const trimmed = cleanText(value);
  if (!trimmed || !ABSOLUTE_URL_PATTERN.test(trimmed)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
};

const toSiteKey = (url: string) => {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.host}`;
};

const isLikelySiteUrl = (url: string) => {
  const parsed = new URL(url);
  const pathname = parsed.pathname.replace(/\/+$/, "") || "/";

  if (pathname === "/") {
    return true;
  }

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 1 && ["recipes", "recipe", "food", "cooking", "blog"].includes(segments[0])) {
    return true;
  }

  return false;
};

const normalizePath = (pathValue: string) => {
  if (!pathValue.startsWith("/")) {
    return `/${pathValue}`;
  }
  return pathValue;
};

const isListingLikeUrl = (url: string) => {
  const parsed = new URL(url);
  const normalizedPath = parsed.pathname.toLowerCase();
  const segments = normalizedPath.split("/").filter(Boolean);

  if (segments.length === 0) {
    return false;
  }

  const firstSegment = segments[0] ?? "";
  const secondSegment = segments[1] ?? "";

  if (segments.length === 1 && LISTING_ROOT_SEGMENTS.has(firstSegment)) {
    return true;
  }

  if ((firstSegment === "recipe" || firstSegment === "recipes") && segments.length >= 2) {
    if (secondSegment === "page") {
      return true;
    }

    if (LISTING_SECTION_SEGMENTS.has(secondSegment) && segments.length <= 3) {
      return true;
    }
  }

  const pageSegmentIndex = segments.indexOf("page");
  if (pageSegmentIndex > 0) {
    const pageValue = segments[pageSegmentIndex + 1];
    if (!pageValue || /^\d+$/.test(pageValue)) {
      return CATEGORY_PATH_HINTS.some((hint) => normalizedPath.includes(hint));
    }
  }

  const pageQueryValue = parsed.searchParams.get("page");
  if (pageQueryValue && /^\d+$/.test(pageQueryValue)) {
    return CATEGORY_PATH_HINTS.some((hint) => normalizedPath.includes(hint));
  }

  return false;
};

const isRecipeLikeUrl = (url: string) => {
  const parsed = new URL(url);
  const normalizedPath = parsed.pathname.toLowerCase();

  if (isListingLikeUrl(url)) {
    return false;
  }

  if (RECIPE_PATH_HINTS.some((hint) => normalizedPath.includes(hint))) {
    return true;
  }

  const slugParts = normalizedPath.split("/").filter(Boolean);
  if (slugParts.length >= 2) {
    const lastSegment = slugParts[slugParts.length - 1] ?? "";
    if (lastSegment.includes("-") && lastSegment.length > 14) {
      return true;
    }
  }

  return false;
};

const isCategoryLikeUrl = (url: string) => {
  const parsed = new URL(url);
  const normalizedPath = parsed.pathname.toLowerCase();

  return CATEGORY_PATH_HINTS.some((hint) => normalizedPath.includes(hint));
};

const extractXmlLocValues = (xml: string, tagName: "loc") => {
  const openTag = `<${tagName}>`;
  const closeTag = `</${tagName}>`;
  const normalizedXml = xml.toLowerCase();
  const matches: string[] = [];
  let searchIndex = 0;

  while (searchIndex < normalizedXml.length) {
    const valueStart = normalizedXml.indexOf(openTag, searchIndex);
    if (valueStart === -1) {
      break;
    }

    const contentStart = valueStart + openTag.length;
    const valueEnd = normalizedXml.indexOf(closeTag, contentStart);
    if (valueEnd === -1) {
      break;
    }

    const value = cleanText(xml.slice(contentStart, valueEnd));
    if (value) {
      matches.push(value);
    }

    searchIndex = valueEnd + closeTag.length;
  }

  return matches;
};

const extractAnchorHrefs = (html: string, baseUrl: string) => {
  const expression = /<a[^>]+href=["']([^"'#]+)["'][^>]*>/gi;
  const discovered = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = expression.exec(html))) {
    const href = cleanText(match[1] ?? "");
    if (!href) {
      continue;
    }

    try {
      const resolved = new URL(href, baseUrl);
      resolved.hash = "";
      discovered.add(resolved.toString());
    } catch {
      continue;
    }
  }

  return Array.from(discovered);
};

const sleep = async (durationMs: number) => {
  if (durationMs <= 0) {
    return;
  }

  await new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
};

const createRateLimitedFetcher = (
  fetchImpl: typeof fetch,
  minimumDelayMs: number
) => {
  let lastRequestTime = 0;

  return async (url: string) => {
    const now = Date.now();
    const waitMs = Math.max(0, minimumDelayMs - (now - lastRequestTime));
    if (waitMs > 0) {
      await sleep(waitMs);
    }

    const response = await fetchImpl(url);
    lastRequestTime = Date.now();
    return response;
  };
};

const parseRobotsTxt = (content: string, siteBaseUrl: string): RobotsPolicy => {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .map((line) => {
      const commentIndex = line.indexOf("#");
      return commentIndex >= 0 ? line.slice(0, commentIndex).trim() : line;
    })
    .filter(Boolean);

  const wildcardRules: { disallowPaths: string[]; crawlDelaySeconds: number | null } = {
    disallowPaths: [],
    crawlDelaySeconds: null,
  };

  let activeUserAgentMatchesWildcard = false;

  for (const rawLine of lines) {
    const separatorIndex = rawLine.indexOf(":");
    if (separatorIndex <= 0) {
      continue;
    }

    const directive = rawLine.slice(0, separatorIndex).trim().toLowerCase();
    const value = rawLine.slice(separatorIndex + 1).trim();

    if (directive === "user-agent") {
      activeUserAgentMatchesWildcard = value === "*";
      continue;
    }

    if (!activeUserAgentMatchesWildcard) {
      continue;
    }

    if (directive === "disallow") {
      if (!value) {
        continue;
      }

      wildcardRules.disallowPaths.push(normalizePath(value));
      continue;
    }

    if (directive === "crawl-delay") {
      const parsed = Number.parseFloat(value);
      if (Number.isFinite(parsed) && parsed >= 0) {
        wildcardRules.crawlDelaySeconds = parsed;
      }
      continue;
    }
  }

  const sitemapUrls = lines
    .filter((line) => /^sitemap\s*:/i.test(line))
    .map((line) => cleanText(line.replace(/^sitemap\s*:/i, "")))
    .map((value) => normalizeUrl(value))
    .filter((value): value is string => Boolean(value));

  if (sitemapUrls.length === 0) {
    sitemapUrls.push(`${siteBaseUrl}/sitemap.xml`);
  }

  const blockedAll = wildcardRules.disallowPaths.some((pathValue) => pathValue === "/");

  return {
    disallowPaths: wildcardRules.disallowPaths,
    crawlDelayMs:
      typeof wildcardRules.crawlDelaySeconds === "number"
        ? Math.round(wildcardRules.crawlDelaySeconds * 1000)
        : 0,
    sitemapUrls,
    blockedAll,
  };
};

const fetchRobotsPolicy = async (
  siteUrl: string,
  fetchImpl: typeof fetch,
  logger: Logger
): Promise<RobotsPolicy> => {
  const base = toSiteKey(siteUrl);
  const robotsUrl = `${base}/robots.txt`;

  try {
    const response = await fetchImpl(robotsUrl);
    if (!response.ok) {
      return {
        disallowPaths: [],
        crawlDelayMs: 0,
        sitemapUrls: [`${base}/sitemap.xml`],
        blockedAll: false,
      };
    }

    const text = await response.text();
    return parseRobotsTxt(text, base);
  } catch (error) {
    logger.warn(
      `Could not fetch robots.txt for ${base}: ${error instanceof Error ? error.message : "Unknown error"}`
    );

    return {
      disallowPaths: [],
      crawlDelayMs: 0,
      sitemapUrls: [`${base}/sitemap.xml`],
      blockedAll: false,
    };
  }
};

const isAllowedByRobots = (url: string, policy: RobotsPolicy, siteUrl: string) => {
  const parsed = new URL(url);
  const siteKey = toSiteKey(siteUrl);

  if (`${parsed.protocol}//${parsed.host}` !== siteKey) {
    return false;
  }

  const pathValue = parsed.pathname || "/";

  if (policy.disallowPaths.length === 0) {
    return true;
  }

  for (const blockedPath of policy.disallowPaths) {
    if (!blockedPath || blockedPath === "/") {
      continue;
    }

    if (pathValue.startsWith(blockedPath)) {
      return false;
    }
  }

  return !policy.blockedAll;
};

const discoverUrlsFromSitemaps = async (options: {
  siteUrl: string;
  sitemapUrls: string[];
  policy: RobotsPolicy;
  fetchWithRateLimit: (url: string) => Promise<Response>;
  logger: Logger;
  maxSitemapUrls: number;
  perSiteRecipeLimit: number;
}) => {
  const queue = [...options.sitemapUrls];
  const visited = new Set<string>();
  const discoveredRecipeUrls = new Set<string>();
  const discoveredCategoryUrls = new Set<string>();

  while (queue.length > 0 && visited.size < options.maxSitemapUrls) {
    const sitemapUrl = queue.shift();
    if (!sitemapUrl) {
      continue;
    }

    if (visited.has(sitemapUrl)) {
      continue;
    }

    visited.add(sitemapUrl);

    try {
      const response = await options.fetchWithRateLimit(sitemapUrl);
      if (!response.ok) {
        continue;
      }

      const xml = await response.text();
      const locValues = extractXmlLocValues(xml, "loc");

      for (const locValue of locValues) {
        const normalized = normalizeUrl(locValue);
        if (!normalized) {
          continue;
        }

        if (!isAllowedByRobots(normalized, options.policy, options.siteUrl)) {
          continue;
        }

        if (/\.xml(\?.*)?$/i.test(normalized)) {
          if (!visited.has(normalized)) {
            queue.push(normalized);
          }
          continue;
        }

        if (isRecipeLikeUrl(normalized)) {
          discoveredRecipeUrls.add(normalized);
          if (discoveredRecipeUrls.size >= options.perSiteRecipeLimit) {
            break;
          }
          continue;
        }

        if (
          discoveredCategoryUrls.size < MAX_SITEMAP_CATEGORY_URLS &&
          isCategoryLikeUrl(normalized)
        ) {
          discoveredCategoryUrls.add(normalized);
        }
      }

      if (discoveredRecipeUrls.size >= options.perSiteRecipeLimit) {
        break;
      }
    } catch (error) {
      options.logger.warn(
        `Skipping sitemap ${sitemapUrl}: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    }
  }

  return {
    recipeUrls: Array.from(discoveredRecipeUrls),
    categoryUrls: Array.from(discoveredCategoryUrls),
    usedSitemaps: visited.size,
  };
};

const crawlSiteForRecipeLinks = async (options: {
  siteUrl: string;
  policy: RobotsPolicy;
  fetchWithRateLimit: (url: string) => Promise<Response>;
  logger: Logger;
  maxPages: number;
  perSiteRecipeLimit: number;
  seedUrls: string[];
  existingRecipeUrls: string[];
}) => {
  const queue = [...options.seedUrls];
  const visited = new Set<string>();
  const recipeUrls = new Set<string>(options.existingRecipeUrls);

  while (queue.length > 0 && visited.size < options.maxPages) {
    const pageUrl = queue.shift();
    if (!pageUrl) {
      continue;
    }

    const normalizedPageUrl = normalizeUrl(pageUrl);
    if (!normalizedPageUrl || visited.has(normalizedPageUrl)) {
      continue;
    }

    if (!isAllowedByRobots(normalizedPageUrl, options.policy, options.siteUrl)) {
      continue;
    }

    visited.add(normalizedPageUrl);

    try {
      const response = await options.fetchWithRateLimit(normalizedPageUrl);
      if (!response.ok) {
        continue;
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("text/html")) {
        continue;
      }

      const html = await response.text();
      const hrefs = extractAnchorHrefs(html, normalizedPageUrl);

      for (const href of hrefs) {
        if (!isAllowedByRobots(href, options.policy, options.siteUrl)) {
          continue;
        }

        if (isRecipeLikeUrl(href)) {
          recipeUrls.add(href);
          if (recipeUrls.size >= options.perSiteRecipeLimit) {
            break;
          }
          continue;
        }

        if (isCategoryLikeUrl(href) && !visited.has(href) && queue.length < options.maxPages * 2) {
          queue.push(href);
        }
      }

      if (recipeUrls.size >= options.perSiteRecipeLimit) {
        break;
      }
    } catch (error) {
      options.logger.warn(
        `Skipping crawl page ${normalizedPageUrl}: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }

  return {
    recipeUrls: Array.from(recipeUrls).slice(0, options.perSiteRecipeLimit),
    crawledPages: visited.size,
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

const unique = (values: string[]) => Array.from(new Set(values));

export const discoverRecipeUrlsFromInputs = async (
  options: SiteDiscoveryOptions
): Promise<SiteDiscoveryResult> => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const logger = options.logger ?? console;

  const normalizedInputs = unique(
    options.inputs.map((value) => normalizeUrl(value)).filter((value): value is string => Boolean(value))
  );

  if (normalizedInputs.length === 0) {
    return {
      directRecipeUrls: [],
      discoveredRecipeUrls: [],
      allRecipeUrls: [],
      siteSummaries: [],
    };
  }

  const defaultPerSiteLimit = Math.max(15, Math.ceil(options.targetRecipeCount / 2));
  const perSiteRecipeLimit = Math.max(1, options.perSiteRecipeLimit ?? defaultPerSiteLimit);
  const maxSitemapUrls = Math.max(1, options.maxSitemapUrlsPerSite ?? 30);
  const maxCrawlPages = Math.max(1, options.maxCrawlPagesPerSite ?? 12);
  const maxDiscoveredTotal = Math.max(
    options.targetRecipeCount,
    options.maxDiscoveredRecipeUrlsTotal ?? options.targetRecipeCount * 3
  );
  const defaultDelayMs = Math.max(0, options.defaultDelayMs ?? 400);

  const directRecipeUrls = normalizedInputs.filter((url) => !isLikelySiteUrl(url));
  const siteSeedUrls = normalizedInputs.filter((url) => isLikelySiteUrl(url));

  const siteResults = await mapWithConcurrency(siteSeedUrls, 3, async (siteUrl) => {
    const policy = await fetchRobotsPolicy(siteUrl, fetchImpl, logger);

    if (policy.blockedAll) {
      logger.warn(`Skipping ${siteUrl}: robots.txt disallows all crawling for User-agent *.`);
      return {
        siteUrl,
        discoveredUrls: [] as string[],
        blockedByRobots: true,
        usedSitemaps: 0,
        crawledPages: 0,
      };
    }

    const effectiveDelayMs = Math.max(defaultDelayMs, policy.crawlDelayMs);
    const fetchWithRateLimit = createRateLimitedFetcher(fetchImpl, effectiveDelayMs);

    const sitemapDiscovery = await discoverUrlsFromSitemaps({
      siteUrl,
      sitemapUrls: policy.sitemapUrls,
      policy,
      fetchWithRateLimit,
      logger,
      maxSitemapUrls,
      perSiteRecipeLimit,
    });

    const crawlSeedUrls = unique([
      siteUrl,
      ...sitemapDiscovery.categoryUrls.slice(0, 8),
      `${toSiteKey(siteUrl)}/recipes`,
    ]);

    const crawlDiscovery = await crawlSiteForRecipeLinks({
      siteUrl,
      policy,
      fetchWithRateLimit,
      logger,
      maxPages: maxCrawlPages,
      perSiteRecipeLimit,
      seedUrls: crawlSeedUrls,
      existingRecipeUrls: sitemapDiscovery.recipeUrls,
    });

    return {
      siteUrl,
      discoveredUrls: crawlDiscovery.recipeUrls,
      blockedByRobots: false,
      usedSitemaps: sitemapDiscovery.usedSitemaps,
      crawledPages: crawlDiscovery.crawledPages,
    };
  });

  const discoveredRecipeUrls = unique(siteResults.flatMap((siteResult) => siteResult.discoveredUrls)).slice(
    0,
    maxDiscoveredTotal
  );

  const allRecipeUrls = unique([...directRecipeUrls, ...discoveredRecipeUrls]);

  return {
    directRecipeUrls,
    discoveredRecipeUrls,
    allRecipeUrls,
    siteSummaries: siteResults.map((siteResult) => ({
      siteUrl: siteResult.siteUrl,
      discoveredCount: siteResult.discoveredUrls.length,
      blockedByRobots: siteResult.blockedByRobots,
      usedSitemaps: siteResult.usedSitemaps,
      crawledPages: siteResult.crawledPages,
    })),
  };
};
