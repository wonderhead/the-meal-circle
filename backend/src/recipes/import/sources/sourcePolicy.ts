const BLOCKED_SOURCE_HOSTS = ["thegoldenbalance.com"];

const normalizeHost = (value: string) => value.trim().toLowerCase().replace(/^www\./, "");

const getHostFromUrl = (url: string) => {
  try {
    return normalizeHost(new URL(url).hostname);
  } catch {
    return null;
  }
};

const isBlockedHost = (host: string) =>
  BLOCKED_SOURCE_HOSTS.some(
    (blockedHost) => host === blockedHost || host.endsWith(`.${blockedHost}`)
  );

export const isBlockedRecipeSourceUrl = (url: string) => {
  const host = getHostFromUrl(url);
  if (!host) {
    return false;
  }

  return isBlockedHost(host);
};

export const filterBlockedRecipeSourceUrls = (urls: string[]) => {
  const allowedUrls: string[] = [];
  const blockedUrls: string[] = [];

  for (const url of urls) {
    if (isBlockedRecipeSourceUrl(url)) {
      blockedUrls.push(url);
      continue;
    }

    allowedUrls.push(url);
  }

  return { allowedUrls, blockedUrls };
};

export const summarizeBlockedRecipeSourceHosts = (urls: string[]) => {
  const counts = new Map<string, number>();

  for (const url of urls) {
    const host = getHostFromUrl(url);
    if (!host) {
      continue;
    }

    counts.set(host, (counts.get(host) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([host, count]) => ({ host, count }));
};
