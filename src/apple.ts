import type { AppleEpisode, AppleLookupResult, AppleShow } from "./types.js";

const APPLE_API_ORIGIN = "https://itunes.apple.com";
const UPSTREAM_TIMEOUT_MS = 10_000;
const MAX_UPSTREAM_BYTES = 4 * 1024 * 1024;
const USER_AGENT = "apple-podcast-rss-generator/1.0";

type RawApplePayload = {
  readonly results?: unknown;
};

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asHttpUrl(value: unknown): string | undefined {
  const str = asNonEmptyString(value);
  if (!str) return undefined;
  try {
    const parsed = new URL(str);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function asIdString(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }
  if (typeof value === "string" && /^[0-9]{1,20}$/.test(value)) {
    const stripped = value.replace(/^0+/, "");
    return stripped.length > 0 ? stripped : undefined;
  }
  return undefined;
}

function asPositiveNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  return undefined;
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  if (/^[0-9]+$/.test(headerValue.trim())) {
    return Math.min(300, Math.max(1, Number(headerValue.trim())));
  }
  return undefined;
}

async function readTextBounded(response: Response, maxBytes: number): Promise<string | null> {
  if (!response.body) {
    const text = await response.text();
    return Buffer.byteLength(text, "utf-8") > maxBytes ? null : text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

type FetchAppleOutcome =
  | { readonly ok: true; readonly results: readonly Record<string, unknown>[] }
  | {
      readonly ok: false;
      readonly status: number;
      readonly retryAfterSeconds?: number;
      readonly reason: string;
    };

async function fetchAppleLookup(
  params: URLSearchParams,
  fetchImpl: typeof fetch,
  sleepImpl: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<FetchAppleOutcome> {
  const url = new URL("/lookup", APPLE_API_ORIGIN);
  url.search = params.toString();

  // Defense-in-depth invariant: upstream requests can never leave itunes.apple.com.
  if (url.origin !== APPLE_API_ORIGIN) {
    return { ok: false, status: 502, reason: "invalid_upstream_origin" };
  }

  let response: Response | undefined;
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetchImpl(url.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          Accept: "application/json",
          "User-Agent": USER_AGENT,
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      if (attempt < maxAttempts) {
        await sleepImpl(attempt * 3000);
        continue;
      }
      return {
        ok: false,
        status: 503,
        retryAfterSeconds: 30,
        reason: isTimeout ? "apple_timeout" : "apple_network_error",
      };
    }

    if ((response.status === 429 || response.status === 503) && attempt < maxAttempts) {
      const retryAfterSec = parseRetryAfter(response.headers.get("Retry-After"));
      const delayMs = retryAfterSec !== undefined ? Math.min(retryAfterSec, 30) * 1000 : attempt * 5000;
      await sleepImpl(delayMs);
      continue;
    }
    break;
  }

  if (!response) {
    return { ok: false, status: 503, retryAfterSeconds: 30, reason: "apple_network_error" };
  }

  if (response.status >= 300 && response.status < 400) {
    return { ok: false, status: 502, reason: `unexpected_upstream_redirect_${response.status}` };
  }

  if (response.status === 429 || response.status === 503) {
    const retryAfter = parseRetryAfter(response.headers.get("Retry-After"));
    return {
      ok: false,
      status: 503,
      ...(retryAfter !== undefined ? { retryAfterSeconds: retryAfter } : {}),
      reason: `apple_http_${response.status}`,
    };
  }

  if (!response.ok) {
    return { ok: false, status: 502, reason: `apple_http_${response.status}` };
  }

  const text = await readTextBounded(response, MAX_UPSTREAM_BYTES);
  if (text === null) {
    return { ok: false, status: 502, reason: "apple_payload_too_large" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, status: 502, reason: "invalid_apple_json" };
  }

  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as RawApplePayload).results)) {
    return { ok: false, status: 502, reason: "unexpected_apple_shape" };
  }

  const rawResults = (parsed as RawApplePayload).results as unknown[];
  const objects = rawResults.filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item),
  );
  return { ok: true, results: objects };
}

function parseShow(raw: Record<string, unknown>, expectedId: string): AppleShow | null {
  if (raw["kind"] !== "podcast") return null;
  const collectionId = asIdString(raw["collectionId"]) ?? asIdString(raw["trackId"]);
  if (collectionId !== expectedId) return null;

  const title = asNonEmptyString(raw["collectionName"]) ?? asNonEmptyString(raw["trackName"]);
  if (!title) return null;

  const artistName = asNonEmptyString(raw["artistName"]) ?? title;
  const viewUrl =
    asHttpUrl(raw["collectionViewUrl"]) ??
    asHttpUrl(raw["trackViewUrl"]) ??
    `https://podcasts.apple.com/podcast/id${expectedId}`;
  const artworkUrl =
    asHttpUrl(raw["artworkUrl600"]) ??
    asHttpUrl(raw["artworkUrl100"]) ??
    asHttpUrl(raw["artworkUrl60"]) ??
    asHttpUrl(raw["artworkUrl30"]);

  const genres = Array.isArray(raw["genres"])
    ? raw["genres"].filter((g): g is string => typeof g === "string" && g.trim().length > 0)
    : [];

  const explicit =
    raw["collectionExplicitness"] === "explicit" ||
    raw["contentAdvisoryRating"] === "Explicit";

  return {
    collectionId,
    title,
    artistName,
    viewUrl,
    feedUrl: asHttpUrl(raw["feedUrl"]),
    artworkUrl,
    primaryGenreName: asNonEmptyString(raw["primaryGenreName"]),
    genres,
    explicit,
    releaseDate: asNonEmptyString(raw["releaseDate"]),
    country: asNonEmptyString(raw["country"]),
  };
}

function parseEpisode(raw: Record<string, unknown>, expectedShowId: string): AppleEpisode | null {
  if (raw["wrapperType"] !== "podcastEpisode") return null;
  const collectionId = asIdString(raw["collectionId"]);
  if (collectionId !== expectedShowId) return null;

  const episodeUrl = asHttpUrl(raw["episodeUrl"]);
  if (!episodeUrl) return null;

  const trackId = asIdString(raw["trackId"]);
  const guid =
    asNonEmptyString(raw["episodeGuid"]) ??
    (trackId ? `apple-episode-${trackId}` : episodeUrl);
  const title = asNonEmptyString(raw["trackName"]) ?? "Untitled Episode";
  const description =
    (typeof raw["description"] === "string" ? raw["description"] : undefined) ??
    (typeof raw["shortDescription"] === "string" ? raw["shortDescription"] : undefined) ??
    title;

  return {
    trackId: trackId ?? guid,
    guid,
    title,
    viewUrl: asHttpUrl(raw["trackViewUrl"]) ?? asHttpUrl(raw["collectionViewUrl"]),
    episodeUrl,
    fileExtension: asNonEmptyString(raw["episodeFileExtension"])?.toLowerCase(),
    contentType: asNonEmptyString(raw["episodeContentType"])?.toLowerCase(),
    description,
    shortDescription: asNonEmptyString(raw["shortDescription"]),
    releaseDate: asNonEmptyString(raw["releaseDate"]),
    durationMillis: asPositiveNumber(raw["trackTimeMillis"]),
    artworkUrl:
      asHttpUrl(raw["artworkUrl600"]) ??
      asHttpUrl(raw["artworkUrl160"]) ??
      asHttpUrl(raw["artworkUrl60"]),
    explicit: raw["contentAdvisoryRating"] === "Explicit",
  };
}

async function lookupStorefront(
  podcastId: string,
  country: string,
  limit: number,
  fetchImpl: typeof fetch,
  sleepImpl?: (ms: number) => Promise<void>,
): Promise<AppleLookupResult> {
  const params = new URLSearchParams({
    id: podcastId,
    country,
    media: "podcast",
    entity: "podcastEpisode",
    limit: String(limit),
  });

  const fetched = await fetchAppleLookup(params, fetchImpl, sleepImpl);
  if (!fetched.ok) {
    return {
      kind: "upstream_error",
      status: fetched.status,
      ...(fetched.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: fetched.retryAfterSeconds }
        : {}),
      reason: fetched.reason,
    };
  }

  let show: AppleShow | null = null;
  const episodes: AppleEpisode[] = [];

  for (const item of fetched.results) {
    if (!show) {
      const candidateShow = parseShow(item, podcastId);
      if (candidateShow) {
        show = candidateShow;
        continue;
      }
    }
    const ep = parseEpisode(item, podcastId);
    if (ep) {
      episodes.push(ep);
    }
  }

  if (!show) {
    return { kind: "not_found" };
  }

  return {
    kind: "ok",
    show,
    episodes,
    resolvedCountry: country,
  };
}

export async function lookupApplePodcast(
  podcastId: string,
  explicitCountry: string | undefined,
  limit: number,
  fetchImpl: typeof fetch,
  sleepImpl?: (ms: number) => Promise<void>,
): Promise<AppleLookupResult> {
  if (explicitCountry !== undefined) {
    return lookupStorefront(podcastId, explicitCountry, limit, fetchImpl, sleepImpl);
  }

  const usResult = await lookupStorefront(podcastId, "us", limit, fetchImpl, sleepImpl);
  if (usResult.kind !== "not_found") {
    return usResult;
  }

  return lookupStorefront(podcastId, "cn", limit, fetchImpl, sleepImpl);
}
