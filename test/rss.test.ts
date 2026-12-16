import { XMLParser, XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { buildPodcastRss, detectFeedLanguage, resolveEnclosureMimeType } from "../src/rss.js";
import type { AppleEpisode, AppleShow } from "../src/types.js";

const BASE_SHOW: AppleShow = {
  collectionId: "1591595410",
  title: "乱翻书 & <科技>",
  artistName: "潘乱",
  viewUrl: "https://podcasts.apple.com/us/podcast/id1591595410?uo=4&a=1",
  feedUrl: "https://feed.xyzfm.space/yxuruh3f9mc4",
  artworkUrl: "https://is1-ssl.mzstatic.com/image/600x600bb.jpg",
  primaryGenreName: "Technology",
  genres: ["Technology", "Podcasts", "Leisure"],
  explicit: false,
  releaseDate: "2026-12-12T09:35:00Z",
  country: "USA",
};

const BASE_EPISODES: AppleEpisode[] = [
  {
    trackId: "1000807566264",
    guid: "6b20ad921cf81347ed92befa",
    title: "292.对话即梦AI\u0007：短剧只是开始",
    viewUrl: "https://podcasts.apple.com/us/podcast/id1591595410?i=1000807566264",
    episodeUrl:
      "https://dts-api.xiaoyuzhoufm.com/track/show/ep/media.xyzcdn.net/audio.m4a?a=1&b=2",
    fileExtension: "m4a",
    contentType: "audio",
    description: "第一段\u000b带控制符与 ]]> 结束标记\n\n第二段 <script>alert(1)</script>",
    shortDescription: "第一段摘要",
    releaseDate: "2026-12-15T03:08:01Z",
    durationMillis: 2405000,
    artworkUrl: "https://is1-ssl.mzstatic.com/image/ep600x600bb.jpg",
    explicit: false,
  },
  {
    trackId: "1000800000001",
    guid: "older-guid-1",
    title: "Older Episode",
    viewUrl: undefined,
    episodeUrl: "https://cdn.example.com/ep1.mp3",
    fileExtension: "mp3",
    contentType: "audio",
    description: "",
    shortDescription: undefined,
    releaseDate: "2026-12-01T05:07:05Z",
    durationMillis: undefined,
    artworkUrl: undefined,
    explicit: true,
  },
];

describe("buildPodcastRss", () => {
  it("produces well-formed RSS 2.0 + iTunes XML with escaped text, safe CDATA, and RFC 2822 dates", () => {
    const { xml } = buildPodcastRss({
      show: BASE_SHOW,
      episodes: BASE_EPISODES,
      canonicalUrl: "https://byheaven.github.io/apple-podcast-rss/apple/1591595410.xml",
      resolvedCountry: "us",
      explicitLang: undefined,
    });

    expect(XMLValidator.validate(xml)).toBe(true);

    const parsed = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      processEntities: true,
    }).parse(xml);
    const channel = parsed.rss.channel;

    expect(channel.title).toBe("乱翻书 & <科技>");
    expect(channel.language).toBe("zh-cn");
    expect(channel["itunes:author"]).toBe("潘乱");
    expect(channel["itunes:explicit"]).toBe(false);
    expect(channel["atom:link"]["@_href"]).toBe(
      "https://byheaven.github.io/apple-podcast-rss/apple/1591595410.xml",
    );
    expect(channel.lastBuildDate).toBeUndefined();
    expect(channel["itunes:owner"]).toBeUndefined();

    const newest = channel.item[0];
    expect(newest.title).toBe("292.对话即梦AI：短剧只是开始");
    expect(newest.guid["#text"]).toBe("6b20ad921cf81347ed92befa");
    expect(newest.guid["@_isPermaLink"]).toBe("false");
    expect(newest.pubDate).toBe("Tue, 15 Dec 2026 03:08:01 GMT");
    expect(newest["itunes:duration"]).toBe(2405);
    expect(newest.enclosure["@_url"]).toBe(BASE_EPISODES[0]!.episodeUrl);
    expect(newest.enclosure["@_length"]).toBe("0");
    expect(newest.enclosure["@_type"]).toBe("audio/mp4");
    expect(newest["content:encoded"]).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(newest["content:encoded"]).toContain("]]&gt;");

    const older = channel.item[1];
    expect(older.enclosure["@_type"]).toBe("audio/mpeg");
    expect(older["itunes:duration"]).toBeUndefined();
    expect(older["itunes:explicit"]).toBe(true);
  });

  it("sorts newest-first and deduplicates episodes by both GUID and enclosure URL", () => {
    const episodes: AppleEpisode[] = [
      {
        ...BASE_EPISODES[1]!,
        trackId: "1",
        guid: "dup-guid",
        episodeUrl: "https://cdn.example.com/a.mp3",
        releaseDate: "2026-11-01T00:00:00Z",
      },
      {
        ...BASE_EPISODES[1]!,
        trackId: "2",
        guid: "dup-guid",
        episodeUrl: "https://cdn.example.com/b.mp3",
        releaseDate: "2026-12-10T00:00:00Z",
      },
      {
        ...BASE_EPISODES[1]!,
        trackId: "3",
        guid: "unique-guid-same-url",
        episodeUrl: "https://cdn.example.com/b.mp3",
        releaseDate: "2026-12-09T00:00:00Z",
      },
      {
        ...BASE_EPISODES[1]!,
        trackId: "4",
        guid: "no-date-guid",
        episodeUrl: "https://cdn.example.com/c.mp3",
        releaseDate: undefined,
      },
    ];

    const { xml } = buildPodcastRss({
      show: BASE_SHOW,
      episodes,
      canonicalUrl: "https://byheaven.github.io/apple-podcast-rss/apple/1591595410.xml",
      resolvedCountry: "us",
      explicitLang: undefined,
    });

    expect(XMLValidator.validate(xml)).toBe(true);
    const items = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" }).parse(xml).rss
      .channel.item;
    expect(items).toHaveLength(2);
    expect(items[0].guid["#text"]).toBe("dup-guid");
    expect(items[0].enclosure["@_url"]).toBe("https://cdn.example.com/b.mp3");
    expect(items[1].guid["#text"]).toBe("no-date-guid");
  });
});

describe("detectFeedLanguage & resolveEnclosureMimeType", () => {
  it("prioritizes explicit lang, Kana/Hangul before Han, then storefront", () => {
    expect(detectFeedLanguage({ ...BASE_SHOW, title: "日本語のポッドキャスト" }, [], undefined, "us")).toBe(
      "ja",
    );
    expect(detectFeedLanguage({ ...BASE_SHOW, title: "한국어 팟캐스트" }, [], undefined, "us")).toBe("ko");
    expect(detectFeedLanguage({ ...BASE_SHOW, title: "乱翻书" }, [], undefined, "us")).toBe("zh-cn");
    expect(detectFeedLanguage({ ...BASE_SHOW, title: "乱翻书" }, [], undefined, "tw")).toBe("zh-tw");
    expect(
      detectFeedLanguage(
        { ...BASE_SHOW, title: "The Daily", artistName: "The New York Times" },
        [],
        undefined,
        "us",
      ),
    ).toBe("en-us");
    expect(detectFeedLanguage({ ...BASE_SHOW, title: "乱翻书" }, [], "en-gb", "cn")).toBe("en-gb");
  });

  it("maps standard podcast media MIME types", () => {
    expect(resolveEnclosureMimeType("m4a", "audio", "https://a.com/x.m4a")).toBe("audio/mp4");
    expect(resolveEnclosureMimeType("mp3", "audio", "https://a.com/x.mp3")).toBe("audio/mpeg");
    expect(resolveEnclosureMimeType("mp4", "video", "https://a.com/x.mp4")).toBe("video/mp4");
    expect(resolveEnclosureMimeType("mp4", "audio", "https://a.com/x.mp4")).toBe("audio/mp4");
    expect(resolveEnclosureMimeType(undefined, undefined, "https://a.com/x.ogg?t=1")).toBe("audio/ogg");
  });
});
