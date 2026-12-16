import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { XMLValidator } from "fast-xml-parser";
import { afterEach, describe, expect, it } from "vitest";
import { generateStaticSite } from "../src/generate.js";
import type { ShowsConfig } from "../src/types.js";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true });
  }
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "apple-podcast-rss-test-"));
  tempDirs.push(dir);
  return dir;
}

function makeApplePayload(podcastId: string, title: string, episodes: Array<{ id: number; guid: string; name: string; date: string }>) {
  return JSON.stringify({
    resultCount: 1 + episodes.length,
    results: [
      {
        wrapperType: "track",
        kind: "podcast",
        collectionId: Number(podcastId),
        trackId: Number(podcastId),
        artistName: "潘乱",
        collectionName: title,
        trackName: title,
        collectionViewUrl: `https://podcasts.apple.com/us/podcast/id${podcastId}`,
        feedUrl: "https://feed.xyzfm.space/yxuruh3f9mc4",
        artworkUrl600: "https://is1-ssl.mzstatic.com/image/600x600bb.jpg",
        primaryGenreName: "Technology",
        genres: ["Technology", "Podcasts"],
        collectionExplicitness: "notExplicit",
        country: "USA",
      },
      ...episodes.map((ep) => ({
        wrapperType: "podcastEpisode",
        kind: "podcast-episode",
        collectionId: Number(podcastId),
        trackId: ep.id,
        trackName: ep.name,
        episodeGuid: ep.guid,
        episodeUrl: `https://dts-api.xiaoyuzhoufm.com/track/show/${ep.guid}.m4a`,
        episodeFileExtension: "m4a",
        episodeContentType: "audio",
        description: `Show notes for ${ep.name}`,
        releaseDate: ep.date,
        trackTimeMillis: 2400000,
        artworkUrl600: "https://is1-ssl.mzstatic.com/image/ep600.jpg",
        contentAdvisoryRating: "Clean",
      })),
    ],
  });
}

const CONFIG: ShowsConfig = {
  baseUrl: "https://byheaven.github.io/apple-podcast-rss",
  defaultLimit: 100,
  shows: [{ id: "1591595410", name: "乱翻书" }],
};

describe("generateStaticSite", () => {
  it("generates validated RSS XML, feeds.json, index.html, and .nojekyll while rejecting upstream 3xx redirects", async () => {
    const outDir = await makeTempDir();
    const seenRedirects: Array<string | undefined> = [];

    const outcome = await generateStaticSite({
      config: CONFIG,
      outDir,
      sleepMs: 0,
      now: () => new Date("2026-12-16T04:30:00Z"),
      fetchImpl: async (_url, init) => {
        seenRedirects.push(init?.redirect);
        return new Response(
          makeApplePayload("1591595410", "乱翻书", [
            { id: 100, guid: "ep-1", name: "292.对话即梦AI", date: "2026-12-15T03:08:01Z" },
          ]),
          { status: 200, headers: { "Content-Type": "text/javascript" } },
        );
      },
    });

    expect(outcome.failures).toHaveLength(0);
    expect(outcome.catalog.feeds).toHaveLength(1);
    expect(outcome.catalog.feeds[0]?.status).toBe("fresh");
    expect(seenRedirects).toEqual(["manual"]);

    const xml = await readFile(path.join(outDir, "apple", "1591595410.xml"), "utf-8");
    expect(XMLValidator.validate(xml)).toBe(true);
    expect(xml).toContain("292.对话即梦AI");

    const html = await readFile(path.join(outDir, "index.html"), "utf-8");
    expect(html).toContain("乱翻书");
    expect(html).toContain("https://byheaven.github.io/apple-podcast-rss/apple/1591595410.xml");
    expect(html).toContain("Content-Security-Policy");
  });

  it("preserves previous valid XML on upstream 503, 3xx redirect, HTML response, or sudden empty episodes", async () => {
    const prevDir = await makeTempDir();
    await generateStaticSite({
      config: CONFIG,
      outDir: prevDir,
      sleepMs: 0,
      fetchImpl: async () =>
        new Response(
          makeApplePayload("1591595410", "乱翻书", [
            { id: 100, guid: "ep-1", name: "Preserved Episode", date: "2026-12-15T03:08:01Z" },
          ]),
          { status: 200, headers: { "Content-Type": "text/javascript" } },
        ),
    });

    const faultResponses: Array<() => Response> = [
      () => new Response("Unavailable", { status: 503 }),
      () => new Response(null, { status: 302, headers: { Location: "https://evil.example/" } }),
      () => new Response("<html>Bad Gateway</html>", { status: 200, headers: { "Content-Type": "text/html" } }),
      () => new Response(makeApplePayload("1591595410", "乱翻书", []), { status: 200 }),
    ];

    for (const makeResp of faultResponses) {
      const nextOut = await makeTempDir();
      const outcome = await generateStaticSite({
        config: CONFIG,
        outDir: nextOut,
        prevDir,
        sleepMs: 0,
        sleepImpl: async () => {},
        fetchImpl: async () => makeResp(),
      });

      expect(outcome.failures).toHaveLength(0);
      expect(outcome.catalog.feeds[0]?.status).toBe("stale");
      const preservedXml = await readFile(path.join(nextOut, "apple", "1591595410.xml"), "utf-8");
      expect(preservedXml).toContain("Preserved Episode");
    }
  });

  it("falls back from us to cn on clean empty us result, and fails loudly on cold non-podcast IDs", async () => {
    const outDir = await makeTempDir();
    const fetchedUrls: string[] = [];

    const cnOutcome = await generateStaticSite({
      config: CONFIG,
      outDir,
      sleepMs: 0,
      fetchImpl: async (input) => {
        const url = String(input);
        fetchedUrls.push(url);
        if (url.includes("country=cn")) {
          return new Response(
            makeApplePayload("1591595410", "乱翻书", [
              { id: 1, guid: "cn-ep", name: "CN Episode", date: "2026-12-15T00:00:00Z" },
            ]),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ resultCount: 0, results: [] }), { status: 200 });
      },
    });

    expect(cnOutcome.failures).toHaveLength(0);
    expect(cnOutcome.catalog.feeds[0]?.resolvedCountry).toBe("cn");
    expect(fetchedUrls).toHaveLength(2);

    const coldFailDir = await makeTempDir();
    const failOutcome = await generateStaticSite({
      config: { ...CONFIG, shows: [{ id: "284910350" }] },
      outDir: coldFailDir,
      sleepMs: 0,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            resultCount: 1,
            results: [{ wrapperType: "software", kind: "software", trackId: 284910350 }],
          }),
          { status: 200 },
        ),
    });

    expect(failOutcome.failures).toEqual([{ id: "284910350", reason: "apple_not_found" }]);
  });

  it("retries transient Apple 429 responses and succeeds on recovery", async () => {
    const outDir = await makeTempDir();
    let calls = 0;
    const outcome = await generateStaticSite({
      config: CONFIG,
      outDir,
      sleepMs: 0,
      sleepImpl: async () => {},
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return new Response("Too Many Requests", { status: 429, headers: { "Retry-After": "1" } });
        }
        return new Response(
          makeApplePayload("1591595410", "乱翻书", [
            { id: 100, guid: "ep-retry", name: "Recovered Ep", date: "2026-12-15T03:08:01Z" },
          ]),
          { status: 200 },
        );
      },
    });
    expect(calls).toBe(2);
    expect(outcome.failures).toHaveLength(0);
    expect(outcome.catalog.feeds[0]?.status).toBe("fresh");
  });
});
