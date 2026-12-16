# apple-podcast-rss

Zero-scraping static Podcast RSS 2.0 + iTunes XML feed generator powered by Apple's official iTunes Lookup API, built hourly via GitHub Actions and hosted on GitHub Pages so Snipd (and any standard podcast app) can stay subscribed to Xiaoyuzhou-hosted Chinese podcasts whose `feed.xyzfm.space` endpoints enforce an IP whitelist.

Audio `<enclosure>` URLs point directly to the official media URLs returned by Apple — zero audio bytes are proxied.

## Hosted Feeds

- Landing page & local OPML helper: `https://byheaven.github.io/apple-podcast-rss/`
- Feed URL pattern: `https://byheaven.github.io/apple-podcast-rss/apple/<AppleID>.xml`

## Add a New Show

1. **Via GitHub Actions (web/mobile/CLI):**
   - Open **Actions → Update Apple Podcast RSS Feeds → Run workflow**, paste any Apple Podcasts URL (e.g. `https://podcasts.apple.com/cn/podcast/.../id1591595410`) or numeric ID into `add_show`, and run.
   - Or from terminal:
     ```bash
     gh workflow run update-feeds.yml -R byheaven/apple-podcast-rss -f add_show=1591595410
     ```
2. **Or edit `shows.json` directly:** add `{ "id": "<AppleID>", "name": "<Show Name>" }` and push to `main`.

## Local Development

```bash
npm ci
npm run typecheck
npm test
npm run generate -- --out dist
```

## Undo / Teardown

To disable or remove completely:
- Disable the workflow / GitHub Pages in repo settings, or delete the repo in one command:
  ```bash
  gh repo delete byheaven/apple-podcast-rss --yes
  ```
