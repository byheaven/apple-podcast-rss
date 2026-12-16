import { describe, expect, it } from "vitest";
import { isXiaoyuzhouFeedUrl, normalizeFeedUrl } from "../src/opml.js";
import { addShowToConfig, parseShowsConfig } from "../src/shows.js";
import {
  extractApplePodcastFromInput,
  isValidStorefront,
  normalizePodcastId,
} from "../src/validation.js";

describe("validation & shows config", () => {
  it("normalizes numeric IDs, id prefix, leading zeros, and rejects invalid IDs", () => {
    expect(normalizePodcastId("1591595410")).toBe("1591595410");
    expect(normalizePodcastId("id001591595410")).toBe("1591595410");
    expect(normalizePodcastId("0")).toBeNull();
    expect(normalizePodcastId("0000")).toBeNull();
    expect(normalizePodcastId("abc")).toBeNull();
    expect(normalizePodcastId("123456789012345678901")).toBeNull();
  });

  it("extracts podcast ID and storefront from Apple episode URLs while ignoring ?i=", () => {
    expect(
      extractApplePodcastFromInput(
        "https://podcasts.apple.com/cn/podcast/%E4%B9%B1%E7%BF%BB%E4%B9%A6/id1591595410?i=1000807566264",
      ),
    ).toEqual({ podcastId: "1591595410", country: "cn" });
    expect(extractApplePodcastFromInput("id1834069371")).toEqual({
      podcastId: "1834069371",
      country: undefined,
    });
    expect(extractApplePodcastFromInput("https://example.com/podcast/id1591595410")).toBeNull();
  });

  it("validates storefronts and rejects invalid shows.json configurations", () => {
    expect(isValidStorefront("us")).toBe(true);
    expect(isValidStorefront("cn")).toBe(true);
    expect(isValidStorefront("zz")).toBe(false);

    const valid = parseShowsConfig({
      baseUrl: "https://byheaven.github.io/apple-podcast-rss/",
      shows: [{ id: "001591595410", name: "乱翻书" }],
    });
    expect(valid.baseUrl).toBe("https://byheaven.github.io/apple-podcast-rss");
    expect(valid.shows[0]?.id).toBe("1591595410");

    expect(() =>
      parseShowsConfig({
        baseUrl: "https://byheaven.github.io/apple-podcast-rss",
        shows: [{ id: "1591595410" }, { id: "id1591595410" }],
      }),
    ).toThrow(/Duplicate/);

    expect(() =>
      parseShowsConfig({
        baseUrl: "https://byheaven.github.io/apple-podcast-rss",
        shows: [{ id: "1591595410", country: "zz" }],
      }),
    ).toThrow(/storefront/);
  });

  it("adds new shows idempotently from Apple URLs", () => {
    const base = parseShowsConfig({
      baseUrl: "https://byheaven.github.io/apple-podcast-rss",
      shows: [{ id: "1591595410", name: "乱翻书" }],
    });

    const dup = addShowToConfig(base, "https://podcasts.apple.com/cn/podcast/id1591595410");
    expect(dup.added).toBe(false);
    expect(dup.config.shows).toHaveLength(1);

    const added = addShowToConfig(
      base,
      "https://podcasts.apple.com/tw/podcast/show/id1834069371?i=999",
      "罗永浩的十字路口",
    );
    expect(added.added).toBe(true);
    expect(added.entry).toEqual({
      id: "1834069371",
      name: "罗永浩的十字路口",
      country: "tw",
    });
    expect(added.config.shows).toHaveLength(2);
  });

  it("detects Xiaoyuzhou blocked feed URLs accurately", () => {
    expect(isXiaoyuzhouFeedUrl("https://feed.xyzfm.space/yxuruh3f9mc4")).toBe(true);
    expect(isXiaoyuzhouFeedUrl("https://geniusgirls.typlog.io/feed/audio.xml")).toBe(false);
    expect(normalizeFeedUrl("HTTP://FEED.XYZFM.SPACE/yxuruh3f9mc4/")).toBe(
      "feed.xyzfm.space/yxuruh3f9mc4",
    );
  });
});
