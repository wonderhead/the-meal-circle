export const readCookieValue = (rawCookieHeader: string | undefined, cookieName: string) => {
  if (!rawCookieHeader) {
    return null;
  }

  const pairs = rawCookieHeader.split(";");
  for (const pair of pairs) {
    const [name, ...rest] = pair.trim().split("=");
    if (name !== cookieName) {
      continue;
    }

    const joined = rest.join("=");
    try {
      return decodeURIComponent(joined);
    } catch {
      return joined;
    }
  }

  return null;
};

