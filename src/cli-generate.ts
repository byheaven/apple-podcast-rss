import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";
import { generateStaticSite } from "./generate.js";
import { parseShowsConfig } from "./shows.js";

function parseArgs(argv: readonly string[]): {
  configPath: string;
  outDir: string;
  prevDir: string | undefined;
  repoSlug: string;
} {
  let configPath = "shows.json";
  let outDir = "dist";
  let prevDir: string | undefined;
  let repoSlug = process.env["GITHUB_REPOSITORY"] || "byheaven/apple-podcast-rss";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--config" && argv[i + 1]) {
      configPath = argv[++i]!;
    } else if (arg === "--out" && argv[i + 1]) {
      outDir = argv[++i]!;
    } else if (arg === "--prev" && argv[i + 1]) {
      prevDir = argv[++i]!;
    } else if (arg === "--repo" && argv[i + 1]) {
      repoSlug = argv[++i]!;
    }
  }
  return { configPath, outDir, prevDir, repoSlug };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const rawConfig = JSON.parse(await readFile(path.resolve(args.configPath), "utf-8"));
  const config = parseShowsConfig(rawConfig);

  const outcome = await generateStaticSite({
    config,
    outDir: path.resolve(args.outDir),
    ...(args.prevDir ? { prevDir: path.resolve(args.prevDir) } : {}),
    repoSlug: args.repoSlug,
  });

  const summaryLines = [
    "## Apple Podcasts RSS Build Summary",
    "",
    "| Show | Apple ID | Status | Episodes | Latest | RSS |",
    "| --- | --- | --- | ---: | --- | --- |",
    ...outcome.catalog.feeds.map(
      (f) =>
        `| ${f.title} | \`${f.id}\` | ${f.status === "fresh" ? "fresh" : `stale (${f.staleReason})`} | ${f.episodeCount} | ${f.latestPubDate ?? "-"} | ${f.rssUrl} |`,
    ),
  ];

  if (outcome.failures.length > 0) {
    summaryLines.push("", "### Failures", "");
    for (const fail of outcome.failures) {
      summaryLines.push(`- \`${fail.id}\`: ${fail.reason}`);
    }
  }

  const summaryText = `${summaryLines.join("\n")}\n`;
  console.log(summaryText);

  const stepSummaryPath = process.env["GITHUB_STEP_SUMMARY"];
  if (stepSummaryPath) {
    await appendFile(stepSummaryPath, summaryText, "utf-8");
  }

  if (outcome.failures.length > 0) {
    process.exitCode = 1;
  }
}

await main();
