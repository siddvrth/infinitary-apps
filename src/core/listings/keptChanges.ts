import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileIn, type ItemPlace, isStamped, withoutStamp } from "./ownCopy";
import type { KeptChange } from "./sharedCopyStore";

/**
 * Holds a change the person kept to themself back from a new version
 * (docs/listing-share.md, "Linked copies"): a drafted file may not carry a
 * line that change brought and the shared copy still lacks.
 */

/** Shorter lines, such as a closing bracket, say nothing about where they came from. */
const TELLING_CHARS = 4;

const lines = (text = ""): Set<string> => new Set(text.split("\n").map((line) => line.trim()));

/** The kept changes a draft would publish, each by its files. */
export async function keptInDraft(
  place: ItemPlace,
  kept: readonly KeptChange[],
  draftFolder: string,
  /** One file as the shared copy has it now. */
  shared: (path: string) => Promise<string | undefined>,
): Promise<{ change: KeptChange; files: string[] }[]> {
  const found: { change: KeptChange; files: string[] }[] = [];
  for (const change of kept) {
    const files: string[] = [];
    for (const path of change.files) {
      const drafted = await readFile(join(draftFolder, path), "utf8").catch(() => undefined);
      if (drafted === undefined) continue;
      const was = lines(await fileIn(place, change.from, path));
      const plain = (text: string) => (isStamped(place.kind, path) ? withoutStamp(text) : text);
      const out = lines(plain((await shared(path)) ?? ""));
      const goes = lines(plain(drafted));
      const brought = [...lines(await fileIn(place, change.to, path))].filter(
        (line) => line.length >= TELLING_CHARS && !was.has(line) && !out.has(line),
      );
      if (brought.some((line) => goes.has(line))) files.push(path);
    }
    if (files.length > 0) found.push({ change, files });
  }
  return found;
}
