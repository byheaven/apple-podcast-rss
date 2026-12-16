export interface ShowEntry {
  readonly id: string;
  readonly name?: string;
  readonly country?: string;
  readonly limit?: number;
  readonly lang?: string;
}

export interface ShowsConfig {
  readonly baseUrl: string;
  readonly defaultLimit: number;
  readonly shows: readonly ShowEntry[];
}

export interface AppleShow {
  readonly collectionId: string;
  readonly title: string;
  readonly artistName: string;
  readonly viewUrl: string;
  readonly feedUrl: string | undefined;
  readonly artworkUrl: string | undefined;
  readonly primaryGenreName: string | undefined;
  readonly genres: readonly string[];
  readonly explicit: boolean;
  readonly releaseDate: string | undefined;
  readonly country: string | undefined;
}

export interface AppleEpisode {
  readonly trackId: string;
  readonly guid: string;
  readonly title: string;
  readonly viewUrl: string | undefined;
  readonly episodeUrl: string;
  readonly fileExtension: string | undefined;
  readonly contentType: string | undefined;
  readonly description: string;
  readonly shortDescription: string | undefined;
  readonly releaseDate: string | undefined;
  readonly durationMillis: number | undefined;
  readonly artworkUrl: string | undefined;
  readonly explicit: boolean;
}

export type AppleLookupResult =
  | {
      readonly kind: "ok";
      readonly show: AppleShow;
      readonly episodes: readonly AppleEpisode[];
      readonly resolvedCountry: string;
    }
  | {
      readonly kind: "not_found";
    }
  | {
      readonly kind: "upstream_error";
      readonly status: number;
      readonly retryAfterSeconds?: number;
      readonly reason: string;
    };

export interface GeneratedFeedMeta {
  readonly id: string;
  readonly title: string;
  readonly artistName: string;
  readonly artworkUrl: string | undefined;
  readonly viewUrl: string | undefined;
  readonly originalFeedUrl: string | undefined;
  readonly rssUrl: string;
  readonly resolvedCountry: string;
  readonly episodeCount: number;
  readonly latestEpisodeTitle: string | undefined;
  readonly latestPubDate: string | undefined;
  readonly status: "fresh" | "stale";
  readonly staleReason?: string;
  readonly updatedAt: string;
}

export interface FeedsCatalog {
  readonly generatedAt: string;
  readonly baseUrl: string;
  readonly repoSlug: string;
  readonly feeds: readonly GeneratedFeedMeta[];
}
