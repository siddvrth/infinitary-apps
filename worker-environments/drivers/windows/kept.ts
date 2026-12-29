import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { providerFailed } from "../../lib/protocol.ts";
import { alive, type Found } from "../container/runtimes.ts";

/** What the driver keeps of an environment whose maker has no place for it. `more` is the runtime's own. */
export type Kept<More> = { labels: Record<string, string>; more: More };

/**
 * One folder for each environment, beside the ledger's own files: its disks,
 * and a record that is there from when it is whole until it is removed.
 * Neither WSL nor Hyper-V keeps labels, and neither makes an environment in
 * one step, which a second process could then meet half made.
 */
export class KeptFolders<More> {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  at(name: string, file: string): string {
    return join(this.#folder, name, file);
  }

  async read(name: string): Promise<Kept<More> | undefined> {
    const text = await readFile(this.at(name, "kept.json"), "utf8").catch(() => undefined);
    return text === undefined ? undefined : JSON.parse(text);
  }

  /** One process at a time; one that was killed leaves its number behind. */
  async #alone<T>(name: string, work: () => Promise<T>): Promise<T> {
    const lock = this.at(name, "lock");
    for (;;) {
      const mine = await open(lock, "wx").catch(() => undefined);
      if (mine) {
        try {
          await mine.writeFile(String(process.pid));
          await mine.close();
          return await work();
        } finally {
          await rm(lock, { force: true });
        }
      }
      if (await this.#held(name)) await setTimeout(100);
      else await rm(lock, { force: true });
    }
  }

  /** Whether a living process has it now. A lock just taken can be empty for a moment. */
  async #held(name: string): Promise<boolean> {
    const lock = this.at(name, "lock");
    const holder = Number(await readFile(lock, "utf8").catch(() => ""));
    if (holder) return alive(holder);
    const taken = await stat(lock).catch(() => undefined);
    return taken !== undefined && Date.now() - taken.mtimeMs < 5000;
  }

  /** Makes what `kept` tells of, all of it or, once cleared, nothing. */
  async make(
    name: string,
    labels: Record<string, string>,
    make: () => Promise<More>,
    clear: () => Promise<void>,
  ): Promise<void> {
    await mkdir(this.at(name, "disk"), { recursive: true });
    await this.#alone(name, async () => {
      if (await this.read(name)) throw providerFailed("another process made it first", true);
      const begun = this.at(name, "begun");
      if (await stat(begun).catch(() => undefined)) await clear();
      await writeFile(begun, "");
      let more: More;
      try {
        more = await make();
      } catch (error) {
        await this.#clear(name, clear);
        throw error;
      }
      const draft = this.at(name, "kept.new");
      await writeFile(draft, JSON.stringify({ labels, more } satisfies Kept<More>));
      await rename(draft, this.at(name, "kept.json"));
      await rm(begun, { force: true });
    });
  }

  async #clear(name: string, clear: () => Promise<void>): Promise<void> {
    await clear();
    // Windows holds a disk's file for a moment after its machine is gone.
    await rm(this.at(name, "disk"), {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
    // The record goes last, so a removal cut short is found and done again.
    for (const file of ["begun", "kept.json"]) await rm(this.at(name, file), { force: true });
  }

  remove(name: string, clear: () => Promise<void>): Promise<void> {
    return this.#alone(name, async () => {
      if (await this.read(name)) await this.#clear(name, clear);
    });
  }

  /** Clears what a create that was killed part way left behind, which nothing else would find. */
  async clearHalfMade(name: string, clear: () => Promise<void>): Promise<void> {
    if (!(await stat(this.at(name, "begun")).catch(() => undefined))) return;
    if (await this.#held(name)) return;
    await this.#alone(name, async () => {
      if (!(await this.read(name))) await this.#clear(name, clear);
    });
  }

  /** The names whose record has this label. */
  async labelled(label: string, value: string): Promise<string[]> {
    const names = await readdir(this.#folder).catch(() => []);
    const kept = await Promise.all(names.map((name) => this.read(name)));
    return names.filter((_, index) => kept[index]?.labels[label] === value);
  }

  /** Whether it ever started, and when. */
  async startedAt(name: string): Promise<string | undefined> {
    const started = await stat(this.at(name, "started")).catch(() => undefined);
    return started?.mtime.toISOString();
  }

  async markStarted(name: string): Promise<void> {
    await writeFile(this.at(name, "started"), "");
  }
}

export const foundIn = (
  name: string,
  labels: Record<string, string>,
  running: boolean,
  startedAt: string | undefined,
): Found => ({ handle: name, labels, running, ...(startedAt && { startedAt }) });
