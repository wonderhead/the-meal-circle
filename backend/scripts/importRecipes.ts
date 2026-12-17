import "../src/loadEnv.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient, type Db } from "mongodb";
import { dedupeRecipeCandidates } from "../src/recipes/import/dedupe.js";
import {
  fetchJsonLdCandidatesFromUrls,
  readUrlListFromFile,
} from "../src/recipes/import/sources/jsonLdScrapeSource.js";
import {
  filterBlockedRecipeSourceUrls,
  summarizeBlockedRecipeSourceHosts,
} from "../src/recipes/import/sources/sourcePolicy.js";
import { discoverRecipeUrlsFromInputs } from "../src/recipes/import/sources/siteDiscovery.js";
import { fetchTheMealDbCandidates } from "../src/recipes/import/sources/theMealDbSource.js";
import { persistImportedRecipes } from "../src/recipes/import/persistence.js";
import { normalizeSourceRecipe } from "../src/recipes/import/transform/normalizeRecipe.js";
import {
  createDbIngredientLookup,
  createNullIngredientLookup,
  type IngredientLookup,
} from "../src/recipes/import/transform/nutritionEstimate.js";
import { type SourceRecipeCandidate } from "../src/recipes/import/types.js";

type CliOptions = {
  apply: boolean;
  target: number;
  urlsFile: string;
  backupFilePath: string | null;
  perSiteCap: number;
  maxSitePages: number;
  siteDelayMs: number;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");
const defaultUrlsFile = path.join(backendDir, "src", "data", "import", "recipe_urls.txt");

const printUsage = () => {
  console.log(`
Usage:
  npm --workspace backend run import:recipes
  npm --workspace backend run import:recipes -- --apply
  npm --workspace backend run import:recipes -- --target 100 --urls-file backend/src/data/import/recipe_urls.txt
  npm --workspace backend run import:recipes -- --apply --backup-file ./tmp/recipe-backup.json

Flags:
  --dry-run            Run transform + summary only (default)
  --apply              Write imported data and reset recipe/community collections
  --target <number>    Target recipe count after dedupe (default: 100)
  --urls-file <path>   File path containing user-provided recipe pages and/or site URLs (default: backend/src/data/import/recipe_urls.txt)
  --per-site-cap <n>   Max discovered recipe page URLs per site input (default: max(15, target/2))
  --max-site-pages <n> Max HTML pages crawled per site during discovery (default: 12)
  --site-delay-ms <n>  Minimum delay between requests per site (default: 400ms, respects higher robots crawl-delay)
  --backup-file <path> Optional JSON backup snapshot output (apply mode only)
  --help               Show this message
`);
};

const parseArgs = (): CliOptions => {
  const args = process.argv.slice(2);

  let apply = false;
  let target = 100;
  let urlsFile = defaultUrlsFile;
  let backupFilePath: string | null = null;
  let perSiteCap = 0;
  let maxSitePages = 12;
  let siteDelayMs = 400;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }

    if (arg === "--apply") {
      apply = true;
      continue;
    }

    if (arg === "--dry-run") {
      apply = false;
      continue;
    }

    if (arg === "--target" && args[index + 1]) {
      const parsed = Number.parseInt(args[index + 1] ?? "", 10);
      if (!Number.isFinite(parsed) || parsed < 1) {
        throw new Error("--target must be a positive integer.");
      }
      target = parsed;
      index += 1;
      continue;
    }

    if (arg === "--urls-file" && args[index + 1]) {
      urlsFile = path.resolve(args[index + 1] ?? "");
      index += 1;
      continue;
    }

    if (arg === "--backup-file" && args[index + 1]) {
      backupFilePath = path.resolve(args[index + 1] ?? "");
      index += 1;
      continue;
    }

    if (arg === "--per-site-cap" && args[index + 1]) {
      const parsed = Number.parseInt(args[index + 1] ?? "", 10);
      if (!Number.isFinite(parsed) || parsed < 1) {
        throw new Error("--per-site-cap must be a positive integer.");
      }
      perSiteCap = parsed;
      index += 1;
      continue;
    }

    if (arg === "--max-site-pages" && args[index + 1]) {
      const parsed = Number.parseInt(args[index + 1] ?? "", 10);
      if (!Number.isFinite(parsed) || parsed < 1) {
        throw new Error("--max-site-pages must be a positive integer.");
      }
      maxSitePages = parsed;
      index += 1;
      continue;
    }

    if (arg === "--site-delay-ms" && args[index + 1]) {
      const parsed = Number.parseInt(args[index + 1] ?? "", 10);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error("--site-delay-ms must be a non-negative integer.");
      }
      siteDelayMs = parsed;
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    apply,
    target,
    urlsFile,
    backupFilePath,
    perSiteCap,
    maxSitePages,
    siteDelayMs,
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

const loadProvidedUrls = async (urlsFile: string) => {
  try {
    return await readUrlListFromFile(urlsFile);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.warn(`Could not read URL file (${urlsFile}): ${errorMessage}. Continuing with API-only input.`);
    return [];
  }
};

const fetchSourceCandidates = async (
  target: number,
  providedUrls: string[]
): Promise<SourceRecipeCandidate[]> => {
  const [theMealDbCandidates, urlCandidates] = await Promise.all([
    fetchTheMealDbCandidates({ target }).catch((error: unknown) => {
      console.warn(
        `TheMealDB import failed: ${error instanceof Error ? error.message : "Unknown error"}.`
      );
      return [];
    }),
    providedUrls.length > 0
      ? fetchJsonLdCandidatesFromUrls({ urls: providedUrls, logger: console }).catch(
          (error: unknown) => {
            console.warn(
              `JSON-LD URL import failed: ${
                error instanceof Error ? error.message : "Unknown error"
              }.`
            );
            return [];
          }
        )
      : Promise.resolve([]),
  ]);

  console.log(
    `Fetched source candidates: TheMealDB=${theMealDbCandidates.length}, URL JSON-LD=${urlCandidates.length}`
  );

  return [...urlCandidates, ...theMealDbCandidates];
};

const connectDatabaseIfAvailable = async (apply: boolean) => {
  const uri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DB ?? "health-app";

  if (!uri) {
    if (apply) {
      throw new Error("MONGODB_URI is required when using --apply.");
    }

    return {
      client: null as MongoClient | null,
      db: null as Db | null,
      ingredientLookup: createNullIngredientLookup() as IngredientLookup,
    };
  }

  const client = new MongoClient(uri);

  try {
    await client.connect();
    const db = client.db(dbName);

    return {
      client,
      db,
      ingredientLookup: createDbIngredientLookup(db) as IngredientLookup,
    };
  } catch (error) {
    await client.close().catch(() => undefined);

    if (apply) {
      throw error;
    }

    console.warn(
      `Database connection failed in dry-run mode (${error instanceof Error ? error.message : "Unknown error"}). Continuing with fallback nutrition estimation.`
    );

    return {
      client: null as MongoClient | null,
      db: null as Db | null,
      ingredientLookup: createNullIngredientLookup() as IngredientLookup,
    };
  }
};

const buildBatchId = () =>
  `import-${new Date().toISOString().replace(/[-:.]/g, "").replace("T", "-").slice(0, 15)}`;

const run = async () => {
  const options = parseArgs();
  const loadedUrls = await loadProvidedUrls(options.urlsFile);
  console.log(`Loaded ${loadedUrls.length} user-provided URLs from ${options.urlsFile}`);

  const providedUrlFilter = filterBlockedRecipeSourceUrls(loadedUrls);
  if (providedUrlFilter.blockedUrls.length > 0) {
    const blockedHostSummary = summarizeBlockedRecipeSourceHosts(providedUrlFilter.blockedUrls);
    console.log(
      `Skipped ${providedUrlFilter.blockedUrls.length} blocked user-provided URL(s): ${blockedHostSummary
        .map((entry) => `${entry.host} (${entry.count})`)
        .join(", ")}`
    );
  }

  const discoveredUrls = await discoverRecipeUrlsFromInputs({
    inputs: providedUrlFilter.allowedUrls,
    targetRecipeCount: options.target,
    perSiteRecipeLimit: options.perSiteCap > 0 ? options.perSiteCap : undefined,
    maxCrawlPagesPerSite: options.maxSitePages,
    defaultDelayMs: options.siteDelayMs,
    logger: console,
  });

  const discoveredUrlFilter = filterBlockedRecipeSourceUrls(discoveredUrls.allRecipeUrls);
  if (discoveredUrlFilter.blockedUrls.length > 0) {
    const blockedHostSummary = summarizeBlockedRecipeSourceHosts(discoveredUrlFilter.blockedUrls);
    console.log(
      `Skipped ${discoveredUrlFilter.blockedUrls.length} blocked discovered URL(s): ${blockedHostSummary
        .map((entry) => `${entry.host} (${entry.count})`)
        .join(", ")}`
    );
  }

  console.log(
    `URL discovery summary: direct=${discoveredUrls.directRecipeUrls.length}, discovered=${discoveredUrls.discoveredRecipeUrls.length}, total=${discoveredUrlFilter.allowedUrls.length}`
  );
  if (discoveredUrls.siteSummaries.length > 0) {
    discoveredUrls.siteSummaries.forEach((siteSummary) => {
      console.log(
        `  - ${siteSummary.siteUrl}: discovered=${siteSummary.discoveredCount}, sitemaps=${siteSummary.usedSitemaps}, crawledPages=${siteSummary.crawledPages}, blockedByRobots=${siteSummary.blockedByRobots}`
      );
    });
  }

  const sourceCandidates = await fetchSourceCandidates(options.target, discoveredUrlFilter.allowedUrls);
  const dedupedCandidates = dedupeRecipeCandidates(sourceCandidates);
  const selectedCandidates = dedupedCandidates.slice(0, options.target);

  console.log(
    `Candidate counts: raw=${sourceCandidates.length}, deduped=${dedupedCandidates.length}, selected=${selectedCandidates.length}`
  );

  const databaseContext = await connectDatabaseIfAvailable(options.apply);

  try {
    const normalizedResults = await mapWithConcurrency(selectedCandidates, 6, async (candidate) =>
      normalizeSourceRecipe(candidate, { lookupIngredient: databaseContext.ingredientLookup })
    );

    const drafts = normalizedResults.filter((recipe) => recipe !== null);
    const importBatchId = buildBatchId();

    const summary = await persistImportedRecipes(
      {
        drafts,
        importBatchId,
      },
      {
        apply: options.apply,
        db: databaseContext.db ?? undefined,
        backupFilePath: options.backupFilePath,
      }
    );

    console.log("Import summary:");
    console.log(
      JSON.stringify(
        {
          mode: summary.mode,
          recipeCount: summary.recipeCount,
          metadataCount: summary.metadataCount,
          categories: summary.categories,
          groups: summary.groups,
          sampleRecipeNames: summary.sampleRecipeNames,
          backupFilePath: summary.backupFilePath,
          importBatchId,
        },
        null,
        2
      )
    );

    if (!options.apply) {
      console.log("Dry run complete. No database writes were performed.");
    }
  } finally {
    if (databaseContext.client) {
      await databaseContext.client.close();
    }
  }
};

run().catch((error: unknown) => {
  console.error(`Recipe import failed: ${error instanceof Error ? error.message : "Unknown error"}`);
  process.exit(1);
});
