export const DEFAULT_FEED_LIMIT = 100;
export const MAX_FEED_LIMIT = 200;

// Official Apple Podcasts / App Store ISO-3166-1 alpha-2 storefront codes.
const APPLE_STOREFRONTS = new Set<string>([
  "ae", "af", "ag", "ai", "al", "am", "ao", "ar", "at", "au", "az",
  "ba", "bb", "be", "bf", "bg", "bh", "bj", "bm", "bn", "bo", "br", "bs", "bt", "bw", "by", "bz",
  "ca", "cd", "cg", "ch", "ci", "cl", "cm", "cn", "co", "cr", "cv", "cy", "cz",
  "de", "dk", "dm", "do", "dz",
  "ec", "ee", "eg", "es",
  "fi", "fj", "fm", "fr",
  "ga", "gb", "gd", "ge", "gh", "gm", "gr", "gt", "gw", "gy",
  "hk", "hn", "hr", "hu",
  "id", "ie", "il", "in", "iq", "is", "it",
  "jm", "jo", "jp",
  "ke", "kg", "kh", "kn", "kr", "kw", "ky", "kz",
  "la", "lb", "lc", "lk", "lr", "lt", "lu", "lv", "ly",
  "ma", "md", "me", "mg", "mk", "ml", "mm", "mn", "mo", "mr", "ms", "mt", "mu", "mv", "mw", "mx", "my", "mz",
  "na", "ne", "ng", "ni", "nl", "no", "np", "nr", "nz",
  "om",
  "pa", "pe", "pg", "ph", "pk", "pl", "pt", "pw", "py",
  "qa",
  "ro", "rs", "ru", "rw",
  "sa", "sb", "sc", "se", "sg", "si", "sk", "sl", "sn", "sr", "st", "sv", "sz",
  "tc", "td", "th", "tj", "tm", "tn", "to", "tr", "tt", "tw", "tz",
  "ua", "ug", "us", "uy", "uz",
  "vc", "ve", "vg", "vn", "vu",
  "xk",
  "ye",
  "za", "zm", "zw",
]);

const LANG_PATTERN = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/;

export function isValidStorefront(code: string): boolean {
  return APPLE_STOREFRONTS.has(code.toLowerCase());
}

export function normalizePodcastId(raw: string): string | null {
  const match = /^(?:id)?([0-9]{1,20})$/i.exec(raw.trim());
  if (!match?.[1]) return null;
  const stripped = match[1].replace(/^0+/, "");
  return stripped.length > 0 ? stripped : null;
}

export function normalizeLangTag(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 16 || !LANG_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed.toLowerCase();
}

export function normalizeLimit(raw: number): number | null {
  if (!Number.isInteger(raw) || raw < 1 || raw > MAX_FEED_LIMIT) {
    return null;
  }
  return raw;
}

export function normalizeBaseUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

export function extractApplePodcastFromInput(
  rawInput: string,
): { readonly podcastId: string; readonly country: string | undefined } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const directId = normalizePodcastId(trimmed);
  if (directId) {
    return { podcastId: directId, country: undefined };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (host !== "podcasts.apple.com" && host !== "itunes.apple.com") {
    return null;
  }

  const pathMatch = /(?:^|\/)id([0-9]{1,20})(?:\/|$)/i.exec(parsedUrl.pathname);
  if (!pathMatch?.[1]) {
    return null;
  }
  const podcastId = normalizePodcastId(pathMatch[1]);
  if (!podcastId) return null;

  const firstSegment = parsedUrl.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
  const country = firstSegment && isValidStorefront(firstSegment) ? firstSegment : undefined;
  return { podcastId, country };
}
