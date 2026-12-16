export function normalizeFeedUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const port =
      (parsed.protocol === "http:" && parsed.port === "80") ||
      (parsed.protocol === "https:" && parsed.port === "443")
        ? ""
        : parsed.port
          ? `:${parsed.port}`
          : "";
    const pathname = parsed.pathname.replace(/\/+$/, "");
    return `${host}${port}${pathname}${parsed.search}`;
  } catch {
    return trimmed.toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  }
}

export function isXiaoyuzhouFeedUrl(raw: string): boolean {
  try {
    const host = new URL(raw.trim()).hostname.toLowerCase();
    return host === "feed.xyzfm.space" || host.endsWith(".xyzfm.space");
  } catch {
    return false;
  }
}
