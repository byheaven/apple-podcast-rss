import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { lookupApplePodcast } from "./apple.js";
import { addShowToConfig, parseShowsConfig } from "./shows.js";

async function main(): Promise<void> {
  const rawInput = process.argv[2] ?? process.env["ADD_SHOW_INPUT"] ?? "";
  if (!rawInput.trim()) {
    throw new Error("Usage: npm run add-show -- <apple-podcasts-url-or-id>");
  }

  const configPath = path.resolve(process.argv[3] ?? "shows.json");
  const current = parseShowsConfig(JSON.parse(await readFile(configPath, "utf-8")));

  const initial = addShowToConfig(current, rawInput);
  if (!initial.added) {
    console.log(`Show ${initial.entry.id} is already in shows.json`);
    return;
  }

  // Verify the Apple ID exists as a real podcast and populate its human-readable title.
  const lookup = await lookupApplePodcast(initial.entry.id, initial.entry.country, 1, globalThis.fetch.bind(globalThis));
  if (lookup.kind === "not_found") {
    throw new Error(`Apple Podcast ID ${initial.entry.id} was not found as a podcast`);
  }
  if (lookup.kind === "upstream_error") {
    throw new Error(`Could not verify Apple Podcast ID ${initial.entry.id}: ${lookup.reason}`);
  }

  const verified = addShowToConfig(current, rawInput, lookup.show.title);
  await writeFile(configPath, `${JSON.stringify(verified.config, null, 2)}\n`, "utf-8");
  console.log(
    `Added ${lookup.show.title} (${verified.entry.id}) -> ${verified.config.baseUrl}/apple/${verified.entry.id}.xml`,
  );
}

await main();
