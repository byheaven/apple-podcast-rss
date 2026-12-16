import type { ShowEntry, ShowsConfig } from "./types.js";
import {
  DEFAULT_FEED_LIMIT,
  extractApplePodcastFromInput,
  isValidStorefront,
  normalizeBaseUrl,
  normalizeLangTag,
  normalizeLimit,
  normalizePodcastId,
} from "./validation.js";

export function parseShowsConfig(raw: unknown): ShowsConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("shows.json must be a JSON object");
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj["baseUrl"] !== "string") {
    throw new Error("shows.json requires a string baseUrl");
  }
  const baseUrl = normalizeBaseUrl(obj["baseUrl"]);
  if (!baseUrl) {
    throw new Error(`Invalid baseUrl in shows.json: ${obj["baseUrl"]}`);
  }

  let defaultLimit = DEFAULT_FEED_LIMIT;
  if (obj["defaultLimit"] !== undefined) {
    if (typeof obj["defaultLimit"] !== "number") {
      throw new Error("defaultLimit must be an integer between 1 and 200");
    }
    const parsedLimit = normalizeLimit(obj["defaultLimit"]);
    if (parsedLimit === null) {
      throw new Error("defaultLimit must be an integer between 1 and 200");
    }
    defaultLimit = parsedLimit;
  }

  if (!Array.isArray(obj["shows"])) {
    throw new Error("shows.json requires a shows array");
  }

  const seenIds = new Set<string>();
  const shows: ShowEntry[] = [];

  for (const item of obj["shows"]) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Each entry in shows must be an object");
    }
    const entry = item as Record<string, unknown>;
    if (typeof entry["id"] !== "string") {
      throw new Error("Each show entry requires a string id");
    }
    const id = normalizePodcastId(entry["id"]);
    if (!id) {
      throw new Error(`Invalid Apple Podcast id: ${entry["id"]}`);
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate Apple Podcast id in shows.json: ${id}`);
    }
    seenIds.add(id);

    let name: string | undefined;
    if (entry["name"] !== undefined) {
      if (typeof entry["name"] !== "string" || entry["name"].trim().length === 0) {
        throw new Error(`Invalid name for show ${id}`);
      }
      name = entry["name"].trim();
    }

    let country: string | undefined;
    if (entry["country"] !== undefined) {
      if (typeof entry["country"] !== "string" || !isValidStorefront(entry["country"])) {
        throw new Error(`Unsupported storefront country for show ${id}: ${String(entry["country"])}`);
      }
      country = entry["country"].toLowerCase();
    }

    let limit: number | undefined;
    if (entry["limit"] !== undefined) {
      if (typeof entry["limit"] !== "number") {
        throw new Error(`Invalid limit for show ${id}`);
      }
      const parsed = normalizeLimit(entry["limit"]);
      if (parsed === null) {
        throw new Error(`limit for show ${id} must be an integer between 1 and 200`);
      }
      limit = parsed;
    }

    let lang: string | undefined;
    if (entry["lang"] !== undefined) {
      if (typeof entry["lang"] !== "string") {
        throw new Error(`Invalid lang for show ${id}`);
      }
      const parsed = normalizeLangTag(entry["lang"]);
      if (parsed === null) {
        throw new Error(`Invalid BCP-47 lang for show ${id}: ${entry["lang"]}`);
      }
      lang = parsed;
    }

    shows.push({
      id,
      ...(name !== undefined ? { name } : {}),
      ...(country !== undefined ? { country } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(lang !== undefined ? { lang } : {}),
    });
  }

  return { baseUrl, defaultLimit, shows };
}

export function addShowToConfig(
  config: ShowsConfig,
  rawInput: string,
  optionalName?: string,
): { readonly config: ShowsConfig; readonly entry: ShowEntry; readonly added: boolean } {
  const extracted = extractApplePodcastFromInput(rawInput);
  if (!extracted) {
    throw new Error(`Not a valid Apple Podcasts URL or numeric ID: ${rawInput}`);
  }

  const existing = config.shows.find((s) => s.id === extracted.podcastId);
  if (existing) {
    return { config, entry: existing, added: false };
  }

  // Only pin non-us/non-cn storefronts; omitting country enables automatic us -> cn fallback.
  const explicitCountry =
    extracted.country && extracted.country !== "us" && extracted.country !== "cn"
      ? extracted.country
      : undefined;

  const cleanName = optionalName?.trim();
  const entry: ShowEntry = {
    id: extracted.podcastId,
    ...(cleanName ? { name: cleanName } : {}),
    ...(explicitCountry ? { country: explicitCountry } : {}),
  };

  return {
    config: {
      ...config,
      shows: [...config.shows, entry],
    },
    entry,
    added: true,
  };
}
