import type { AppleEpisode, AppleShow } from "./types.js";

const XML_DISALLOWED_OR_SURROGATE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/;

// Strip XML 1.0 disallowed control chars and unpaired UTF-16 surrogates.
export function sanitizeXmlText(input: string): string {
  if (!XML_DISALLOWED_OR_SURROGATE.test(input)) {
    return input;
  }
  const chunks: string[] = [];
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd)
    ) {
      continue;
    }
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
        continue;
      }
    }
    if (i > start) {
      chunks.push(input.slice(start, i));
    }
    start = i + 1;
  }
  if (start === 0) {
    return input;
  }
  if (start < input.length) {
    chunks.push(input.slice(start));
  }
  return chunks.join("");
}

const XML_ENTITY_MAP: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

const HTML_ENTITY_MAP: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeSanitizedXml(sanitized: string): string {
  return sanitized.replace(/[&<>"']/g, (ch) => XML_ENTITY_MAP[ch] ?? ch);
}

function escapeSanitizedHtml(sanitized: string): string {
  return sanitized.replace(/[&<>"']/g, (ch) => HTML_ENTITY_MAP[ch] ?? ch);
}

export function escapeXml(input: string): string {
  return escapeSanitizedXml(sanitizeXmlText(input));
}

function wrapSanitizedCdata(sanitizedContent: string): string {
  return `<![CDATA[${sanitizedContent.replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;
}

function formatSanitizedShowNotesHtml(sanitizedText: string): string {
  const normalized = sanitizedText.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "";
  return normalized
    .split(/\n\s*\n+/)
    .map((block) => `<p>${escapeSanitizedHtml(block).replaceAll("\n", "<br/>")}</p>`)
    .join("");
}

export function toRfc2822Utc(isoDate: string | undefined): string | undefined {
  if (!isoDate) return undefined;
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms).toUTCString();
}

const STOREFRONT_LANGUAGE_HINTS: Readonly<Record<string, string>> = {
  cn: "zh-cn",
  tw: "zh-tw",
  hk: "zh-hk",
  mo: "zh-hk",
  jp: "ja",
  kr: "ko",
  gb: "en-gb",
  au: "en-au",
  ca: "en-ca",
  de: "de",
  fr: "fr",
  es: "es",
  it: "it",
  br: "pt-br",
  pt: "pt",
  ru: "ru",
};

export function detectFeedLanguage(
  show: AppleShow,
  episodes: readonly AppleEpisode[],
  explicitLang: string | undefined,
  resolvedCountry: string,
): string {
  if (explicitLang) {
    return explicitLang;
  }

  const sampleParts = [show.title, show.artistName];
  for (const ep of episodes.slice(0, 10)) {
    sampleParts.push(ep.title);
    if (ep.shortDescription) {
      sampleParts.push(ep.shortDescription);
    }
  }
  const sample = sampleParts.join(" ");

  // Check Kana and Hangul before Han because Japanese and Korean text can contain Han characters.
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) {
    return "ja";
  }
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(sample)) {
    return "ko";
  }
  if (/[\u4E00-\u9FFF]/.test(sample)) {
    if (resolvedCountry === "tw") return "zh-tw";
    if (resolvedCountry === "hk" || resolvedCountry === "mo") return "zh-hk";
    return "zh-cn";
  }

  return STOREFRONT_LANGUAGE_HINTS[resolvedCountry] ?? "en-us";
}

function extensionFromUrl(rawUrl: string): string | undefined {
  try {
    const pathname = new URL(rawUrl).pathname;
    const match = /\.([a-z0-9]{2,5})$/i.exec(pathname);
    return match?.[1]?.toLowerCase();
  } catch {
    return undefined;
  }
}

export function resolveEnclosureMimeType(
  extension: string | undefined,
  contentType: string | undefined,
  url: string,
): string {
  const ext = (extension ?? extensionFromUrl(url) ?? "").toLowerCase();
  switch (ext) {
    case "m4a":
      return "audio/mp4";
    case "mp3":
      return "audio/mpeg";
    case "mp4":
      return contentType === "video" ? "video/mp4" : "audio/mp4";
    case "m4v":
      return "video/x-m4v";
    case "mov":
      return "video/quicktime";
    case "aac":
      return "audio/aac";
    case "ogg":
    case "oga":
      return "audio/ogg";
    case "opus":
      return "audio/opus";
    case "wav":
      return "audio/wav";
    default:
      return contentType === "video" ? "video/mp4" : "audio/mpeg";
  }
}

function compareEpisodesNewestFirst(a: AppleEpisode, b: AppleEpisode): number {
  const aMs = a.releaseDate ? Date.parse(a.releaseDate) : Number.NaN;
  const bMs = b.releaseDate ? Date.parse(b.releaseDate) : Number.NaN;
  const aValid = Number.isFinite(aMs);
  const bValid = Number.isFinite(bMs);

  if (aValid && bValid && aMs !== bMs) {
    return bMs - aMs;
  }
  if (aValid !== bValid) {
    return aValid ? -1 : 1;
  }
  if (a.trackId.length !== b.trackId.length) {
    return b.trackId.length - a.trackId.length;
  }
  return b.trackId.localeCompare(a.trackId);
}

export function deduplicateAndSortEpisodes(episodes: readonly AppleEpisode[]): AppleEpisode[] {
  const sorted = [...episodes].sort(compareEpisodesNewestFirst);
  const seenGuids = new Set<string>();
  const seenUrls = new Set<string>();
  const unique: AppleEpisode[] = [];

  for (const ep of sorted) {
    if (seenGuids.has(ep.guid) || seenUrls.has(ep.episodeUrl)) {
      continue;
    }
    seenGuids.add(ep.guid);
    seenUrls.add(ep.episodeUrl);
    unique.push(ep);
  }
  return unique;
}

export function buildPodcastRss(params: {
  readonly show: AppleShow;
  readonly episodes: readonly AppleEpisode[];
  readonly canonicalUrl: string;
  readonly resolvedCountry: string;
  readonly explicitLang: string | undefined;
}): { readonly xml: string; readonly episodes: readonly AppleEpisode[] } {
  const { show, canonicalUrl, resolvedCountry, explicitLang } = params;
  const episodes = deduplicateAndSortEpisodes(params.episodes);
  const language = detectFeedLanguage(show, episodes, explicitLang, resolvedCountry);

  const channelDescription =
    show.artistName && show.artistName !== show.title
      ? `${show.title} — ${show.artistName}`
      : show.title;

  const categories = show.genres.filter((g) => g.toLowerCase() !== "podcasts");
  if (categories.length === 0 && show.primaryGenreName) {
    categories.push(show.primaryGenreName);
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    "  <channel>",
    `    <title>${escapeXml(show.title)}</title>`,
    `    <link>${escapeXml(show.viewUrl)}</link>`,
    `    <atom:link href="${escapeXml(canonicalUrl)}" rel="self" type="application/rss+xml"/>`,
    `    <description>${escapeXml(channelDescription)}</description>`,
    `    <language>${escapeXml(language)}</language>`,
    "    <generator>apple-podcast-rss</generator>",
    `    <itunes:author>${escapeXml(show.artistName)}</itunes:author>`,
    `    <itunes:summary>${escapeXml(channelDescription)}</itunes:summary>`,
    `    <itunes:explicit>${show.explicit ? "true" : "false"}</itunes:explicit>`,
    "    <itunes:type>episodic</itunes:type>",
  ];

  if (show.artworkUrl) {
    lines.push(`    <itunes:image href="${escapeXml(show.artworkUrl)}"/>`);
    lines.push("    <image>");
    lines.push(`      <url>${escapeXml(show.artworkUrl)}</url>`);
    lines.push(`      <title>${escapeXml(show.title)}</title>`);
    lines.push(`      <link>${escapeXml(show.viewUrl)}</link>`);
    lines.push("    </image>");
  }

  for (const category of categories) {
    lines.push(`    <itunes:category text="${escapeXml(category)}"/>`);
  }

  for (const ep of episodes) {
    const pubDate = toRfc2822Utc(ep.releaseDate);
    const mimeType = resolveEnclosureMimeType(ep.fileExtension, ep.contentType, ep.episodeUrl);
    const durationSeconds =
      ep.durationMillis !== undefined ? Math.round(ep.durationMillis / 1000) : undefined;
    const cleanDesc = sanitizeXmlText(ep.description);
    const htmlNotes = formatSanitizedShowNotesHtml(cleanDesc);

    lines.push("    <item>");
    lines.push(`      <title>${escapeXml(ep.title)}</title>`);
    if (ep.viewUrl) {
      lines.push(`      <link>${escapeXml(ep.viewUrl)}</link>`);
    }
    lines.push(`      <guid isPermaLink="false">${escapeXml(ep.guid)}</guid>`);
    if (pubDate) {
      lines.push(`      <pubDate>${pubDate}</pubDate>`);
    }
    lines.push(`      <description>${escapeSanitizedXml(cleanDesc)}</description>`);
    if (htmlNotes) {
      lines.push(`      <content:encoded>${wrapSanitizedCdata(htmlNotes)}</content:encoded>`);
    }
    // Apple Lookup API omits byte length and hard bounds forbid probing media hosts; 0 is the standard unknown fallback.
    lines.push(
      `      <enclosure url="${escapeXml(ep.episodeUrl)}" length="0" type="${escapeXml(mimeType)}"/>`,
    );
    if (durationSeconds !== undefined && durationSeconds > 0) {
      lines.push(`      <itunes:duration>${durationSeconds}</itunes:duration>`);
    }
    if (ep.artworkUrl) {
      lines.push(`      <itunes:image href="${escapeXml(ep.artworkUrl)}"/>`);
    }
    lines.push(`      <itunes:explicit>${ep.explicit ? "true" : "false"}</itunes:explicit>`);
    lines.push("    </item>");
  }

  lines.push("  </channel>");
  lines.push("</rss>");

  return { xml: lines.join("\n"), episodes };
}
