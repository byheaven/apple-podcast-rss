import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { XMLValidator } from "fast-xml-parser";
import { lookupApplePodcast } from "./apple.js";
import { buildPodcastRss, toRfc2822Utc } from "./rss.js";
import type { FeedsCatalog, GeneratedFeedMeta, ShowEntry, ShowsConfig } from "./types.js";
import { renderCatalogHtml } from "./ui.js";

export interface GenerateOptions {
  readonly config: ShowsConfig;
  readonly outDir: string;
  readonly prevDir?: string;
  readonly repoSlug?: string;
  readonly fetchImpl?: typeof fetch;
  readonly sleepMs?: number;
  readonly sleepImpl?: (ms: number) => Promise<void>;
  readonly now?: () => Date;
}

export interface GenerateOutcome {
  readonly catalog: FeedsCatalog;
  readonly failures: readonly { readonly id: string; readonly reason: string }[];
}

async function readPreviousCatalog(prevDir: string | undefined): Promise<Map<string, GeneratedFeedMeta>> {
  const map = new Map<string, GeneratedFeedMeta>();
  if (!prevDir) return map;
  try {
    const raw = await readFile(path.join(prevDir, "feeds.json"), "utf-8");
    const parsed = JSON.parse(raw) as Partial<FeedsCatalog>;
    if (Array.isArray(parsed.feeds)) {
      for (const feed of parsed.feeds) {
        if (feed && typeof feed.id === "string") {
          map.set(feed.id, feed);
        }
      }
    }
  } catch {
    // Missing or unreadable previous catalog is expected on cold builds.
  }
  return map;
}

async function readPreviousXml(prevDir: string | undefined, id: string): Promise<string | null> {
  if (!prevDir) return null;
  try {
    const xml = await readFile(path.join(prevDir, "apple", `${id}.xml`), "utf-8");
    return XMLValidator.validate(xml) === true ? xml : null;
  } catch {
    return null;
  }
}

function buildCanonicalRssUrl(baseUrl: string, show: ShowEntry): string {
  return `${baseUrl}/apple/${show.id}.xml`;
}

export async function generateStaticSite(options: GenerateOptions): Promise<GenerateOutcome> {
  const {
    config,
    outDir,
    prevDir,
    repoSlug = "byheaven/apple-podcast-rss",
    fetchImpl = globalThis.fetch.bind(globalThis),
    sleepMs = 2200,
    sleepImpl = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
    now = () => new Date(),
  } = options;

  const appleDir = path.join(outDir, "apple");
  await mkdir(appleDir, { recursive: true });

  const prevCatalog = await readPreviousCatalog(prevDir);
  const generatedAt = now().toISOString();
  const feeds: GeneratedFeedMeta[] = [];
  const failures: { readonly id: string; readonly reason: string }[] = [];

  for (let i = 0; i < config.shows.length; i++) {
    const entry = config.shows[i]!;
    if (i > 0 && sleepMs > 0) {
      await sleepImpl(sleepMs);
    }

    const limit = entry.limit ?? config.defaultLimit;
    const rssUrl = buildCanonicalRssUrl(config.baseUrl, entry);
    const prevMeta = prevCatalog.get(entry.id);
    const prevXml = await readPreviousXml(prevDir, entry.id);

    const preserveStale = async (reason: string): Promise<boolean> => {
      if (!prevXml) return false;
      await writeFile(path.join(appleDir, `${entry.id}.xml`), prevXml, "utf-8");
      feeds.push({
        id: entry.id,
        title: prevMeta?.title ?? entry.name ?? `Podcast ${entry.id}`,
        artistName: prevMeta?.artistName ?? "",
        artworkUrl: prevMeta?.artworkUrl,
        viewUrl: prevMeta?.viewUrl,
        originalFeedUrl: prevMeta?.originalFeedUrl,
        rssUrl,
        resolvedCountry: prevMeta?.resolvedCountry ?? entry.country ?? "us",
        episodeCount: prevMeta?.episodeCount ?? 0,
        latestEpisodeTitle: prevMeta?.latestEpisodeTitle,
        latestPubDate: prevMeta?.latestPubDate,
        status: "stale",
        staleReason: reason,
        updatedAt: prevMeta?.updatedAt ?? generatedAt,
      });
      return true;
    };

    const result = await lookupApplePodcast(entry.id, entry.country, limit, fetchImpl, sleepImpl);

    if (result.kind === "upstream_error") {
      if (!(await preserveStale(result.reason))) {
        failures.push({ id: entry.id, reason: result.reason });
      }
      continue;
    }

    if (result.kind === "not_found") {
      if (prevMeta && prevMeta.episodeCount > 0 && (await preserveStale("apple_not_found"))) {
        continue;
      }
      failures.push({ id: entry.id, reason: "apple_not_found" });
      continue;
    }

    // Protect existing subscribers against transient empty-episode responses.
    if (result.episodes.length === 0 && prevMeta && prevMeta.episodeCount > 0) {
      if (await preserveStale("empty_episode_guard")) {
        continue;
      }
    }

    const { xml, episodes } = buildPodcastRss({
      show: result.show,
      episodes: result.episodes,
      canonicalUrl: rssUrl,
      resolvedCountry: result.resolvedCountry,
      explicitLang: entry.lang,
    });

    if (XMLValidator.validate(xml) !== true) {
      if (!(await preserveStale("invalid_generated_xml"))) {
        failures.push({ id: entry.id, reason: "invalid_generated_xml" });
      }
      continue;
    }

    await writeFile(path.join(appleDir, `${entry.id}.xml`), xml, "utf-8");

    const newest = episodes[0];
    feeds.push({
      id: entry.id,
      title: result.show.title,
      artistName: result.show.artistName,
      artworkUrl: result.show.artworkUrl,
      viewUrl: result.show.viewUrl,
      originalFeedUrl: result.show.feedUrl,
      rssUrl,
      resolvedCountry: result.resolvedCountry,
      episodeCount: episodes.length,
      latestEpisodeTitle: newest?.title,
      latestPubDate: toRfc2822Utc(newest?.releaseDate) ?? newest?.releaseDate,
      status: "fresh",
      updatedAt: generatedAt,
    });
  }

  const catalog: FeedsCatalog = {
    generatedAt,
    baseUrl: config.baseUrl,
    repoSlug,
    feeds,
  };

  await writeFile(path.join(outDir, "feeds.json"), `${JSON.stringify(catalog, null, 2)}\n`, "utf-8");
  await writeFile(path.join(outDir, "index.html"), renderCatalogHtml(catalog), "utf-8");
  await writeFile(path.join(outDir, ".nojekyll"), "", "utf-8");

  return { catalog, failures };
}
