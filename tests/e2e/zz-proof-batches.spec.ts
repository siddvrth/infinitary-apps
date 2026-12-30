import { expect, test } from "@playwright/test";
import { openDatabase } from "../../src/core/storage/db";
import { BATCH_HOLD_WORDS } from "../../src/renderer/src/settings/projectsWords";
import { scratchDir } from "../helpers/scratchDirs";
import { movableClockEntry } from "./appClock";
import { hostRepo, seedGitHubSignIn, seedRepo, startGitHubStub } from "./githubStub";
import { type LaunchedApp, launchApp, SHORT_TICK } from "./launch";
import { seedHostedOrigins, seedProject } from "./projectSeed";
import { promptInput } from "./prompt";
import { ownBatch, ownBatchFitted, ownBatchPrompt, ownBatchTitle } from "./scenarios/ownBatch";
import { completionAction, showCard } from "./stack";
import { pressKey } from "./windowKeys";
import { ID, ORIGIN, recorder, settingsOf, words } from "./zzProof";

const MINUTE = 60_000;
const check = (name: string, run: number, conclusion: string | null) => ({
  name,
  status: conclusion ? "completed" : "in_progress",
  conclusion,
  run,
});
/** Run 101 is workflow 1, ci, and run 102 is workflow 2, docs (the stand-in's answer on this branch). */
const ci = (browser: string) => [
  check("unit-tests", 101, "success"),
  check("browser-tests", 101, browser),
];
const DOCS = check("docs-build", 102, "success");

test("live proof: whole batches across renames, holds, a restart and the cleanup", async ({}, testInfo) => {
  test.setTimeout(8 * MINUTE);
  const { say, picture } = recorder(testInfo.outputPath("evidence"), "batches");
  const userDataDir = scratchDir("infinitary-proof-batches-");
  const { repoDir } = seedRepo(userDataDir);
  const github = await startGitHubStub();
  const hosted = hostRepo(github, repoDir, ORIGIN);
  const teammates = ["acme/batch-0badcafe", "team/merge-0badcafe", "infinitary-notes"];
  for (const branch of teammates) hosted("branch", branch, "main");
  github.setChecks([{ name: "unit-tests", status: "completed", conclusion: "success" }]);
  github.setOpenedChecks([check("unit-tests", 101, null)]);
  let refuseDeletionOf = "";
  const refusedDeletions: string[] = [];
  github.onBranchDelete((branch) => {
    if (branch === refuseDeletionOf) {
      refusedDeletions.push(branch);
      throw new Error("the host refuses this deletion");
    }
    hosted("update-ref", "-d", `refs/heads/${branch}`);
  });
  seedGitHubSignIn(userDataDir);
  const db = openDatabase(userDataDir);
  seedProject(db, {
    id: ID,
    path: repoDir,
    name: "meterlab",
    setupKind: "clone",
    origin: ORIGIN,
    runsOn: null,
    delivery: "queue-pr",
    rigor: "quick",
  });
  seedHostedOrigins(db, userDataDir);
  db.close();
  const launch = () =>
    launchApp({
      entry: movableClockEntry(),
      withMockProvider: true,
      scenarios: [ownBatch],
      userDataDir,
      env: { ...github.env, ...SHORT_TICK },
    });
  let launched: LaunchedApp | undefined = await launch();
  const page = () => {
    if (!launched) throw new Error("The app is open");
    return launched.page;
  };
  const clockAhead = async (ms: number) => {
    await launched?.app.evaluate((_, ahead) => {
      (globalThis as typeof globalThis & { clockAhead?: number }).clockAhead = ahead;
    }, ms);
    say(`the app's clock moved to ${ms / MINUTE} minutes ahead`);
  };
  const { field, held, inSettings, typeName } = settingsOf(page);
  const project = async () =>
    (await page().evaluate(() => window.infinitary.repos.list())).find((repo) => repo.id === ID);
  const open = async () => (await project())?.batch?.open;
  const cardTitles = async () =>
    (await page().evaluate(() => window.infinitary.cards.list())).map((card) => card.title);
  const approve = async (change: string) => {
    const title = ownBatchTitle(change);
    await showCard(page(), title);
    await pressKey(await completionAction(page(), title), "Enter");
    await expect.poll(cardTitles, { timeout: 20_000 }).not.toContain(title);
  };
  const fitted = (...changes: string[]) =>
    expect
      .poll(async () => ownBatchFitted((await project())?.batch), { timeout: 30_000 })
      .toEqual(changes.map(ownBatchTitle));
  const branches = () => github.pulls().map((pull) => pull.branch);
  const merged = () => github.merges().map((one) => one.number);
  const there = () =>
    hosted("for-each-ref", "--format=%(refname:short)", "refs/heads/")
      .split("\n")
      .filter((branch) => /batch|merge-|notes/.test(branch));
  const rename = (name: string) =>
    inSettings(async () => {
      await typeName(name);
      await pressKey(field(), "Enter");
      await expect
        .poll(async () => (await project())?.batchBranch ?? "infinitary-batch/")
        .toBe(name);
      say("batch branch name set by keyboard to", name);
    });
  const opened = async (count: number, shape: RegExp) => {
    await expect.poll(() => branches().length, { timeout: 40_000 }).toBe(count);
    const branch = branches()[count - 1] ?? "";
    expect(branch).toMatch(shape);
    say(`batch ${count} opened on`, branch);
    return branch;
  };
  const merges = async (number: number) => {
    await expect.poll(merged, { timeout: 40_000 }).toContain(number);
    say("merged pull requests now", merged());
  };
  const feedHold = async (part: string) => {
    const lines = async () =>
      (await page().evaluate(() => window.infinitary.feed.recent()))
        .map((line) => line.text)
        .filter((text) => text.includes(part));
    await expect.poll(async () => (await lines()).length).toBeGreaterThan(0);
    return (await lines()).at(-1);
  };

  try {
    const changes = ["legend", "axis", "grid", "dates", "export"];
    const input = promptInput(page());
    await input.fill(ownBatchPrompt("meterlab", changes));
    await input.press("Enter");
    await expect
      .poll(async () => (await cardTitles()).sort(), { timeout: 120_000 })
      .toEqual(changes.map(ownBatchTitle).sort());

    await approve("legend");
    const first = await opened(1, /^infinitary-batch\/[0-9a-f]{8}$/);
    await rename("acme/batch-");
    await approve("axis");
    await approve("grid");
    await fitted("axis", "grid");
    expect((await open())?.branch).toBe(first);
    say("with the name changed and two changes approved, the open batch is still on", first);
    github.setPullChecks(100, [...ci("success"), DOCS]);
    await merges(100);
    const second = await opened(2, /^acme\/batch-[0-9a-f]{8}$/);
    await expect.poll(there).not.toContain(first);
    say("batch branches where the project lives", there());

    // A check the last batch ran is only skipped under the new name.
    github.setPullChecks(101, [...ci("skipped"), DOCS]);
    await expect
      .poll(async () => (await open())?.hold !== undefined, { timeout: 30_000 })
      .toBe(true);
    expect((await open())?.hold).toMatchObject({
      reason: "checks",
      checks: ["browser-tests (skipped)"],
      notStarted: { checks: ["browser-tests"], branch: second, before: "infinitary-batch/" },
    });
    expect(merged()).toEqual([100]);
    say(
      "browser-tests ran on the last batch and is skipped here; the batch is held, saved as",
      (await open())?.hold?.notStarted,
    );
    say("the feed says", await feedHold("browser-tests"));
    await inSettings(async () => {
      await expect(held()).toContainText("browser-tests did not run on this batch's branch");
      say("Settings says", await words(held()));
      await picture(held(), "held-for-a-skipped-check");
    });

    // The name changes again while that batch is held, then the app restarts and it is tried again.
    await rename("team/merge-");
    expect((await open())?.branch).toBe(second);
    await launched.close();
    launched = undefined;
    launched = await launch();
    expect((await open())?.branch).toBe(second);
    expect((await open())?.hold).toBeDefined();
    say("after a restart the held batch is still held, on", (await open())?.branch);
    const before = (await open())?.head;
    await inSettings(async () => {
      await pressKey(held().getByRole("button", { name: BATCH_HOLD_WORDS.tryAgain }), "Enter");
    });
    await expect.poll(async () => (await open())?.head !== before, { timeout: 40_000 }).toBe(true);
    await expect.poll(async () => (await open())?.hold).toBeUndefined();
    expect((await open())?.branch).toBe(second);
    expect(branches()).toEqual([first, second]);
    say("Try again combined it again on the same branch and pull request", {
      branch: (await open())?.branch,
      number: (await open())?.number,
    });
    await approve("dates");
    await fitted("dates");
    refuseDeletionOf = second;
    await expect
      .poll(
        () => {
          // Each reading of the new version takes the checks set for the head it was set at.
          github.setPullChecks(101, [...ci("success"), DOCS]);
          return merged();
        },
        { timeout: 40_000 },
      )
      .toEqual([100, 101]);
    say("browser-tests ran and passed; merged pull requests now", merged());
    const third = await opened(3, /^team\/merge-[0-9a-f]{8}$/);
    await expect.poll(() => refusedDeletions.length).toBeGreaterThan(0);
    expect(there()).toContain(second);
    say("the host refused to delete the merged batch's branch, so it is left behind", second);
    say("batch branches where the project lives", there());

    // A workflow the last batch ran does not start under the new name.
    github.setPullChecks(102, ci("success"));
    await page().waitForTimeout(12_000);
    expect((await open())?.hold).toBeUndefined();
    expect(merged()).toEqual([100, 101]);
    say("docs has not started; after 12 seconds the batch is neither held nor merged");
    await clockAhead(9 * MINUTE);
    await page().waitForTimeout(8_000);
    expect((await open())?.hold).toBeUndefined();
    expect(merged()).toEqual([100, 101]);
    say("after nine minutes it is neither held nor merged");
    await clockAhead(10 * MINUTE);
    await expect
      .poll(async () => (await open())?.hold !== undefined, { timeout: 30_000 })
      .toBe(true);
    expect((await open())?.hold).toMatchObject({
      reason: "checks",
      checks: ["docs (not started)"],
      notStarted: { checks: ["docs"], branch: third, before: "acme/batch-" },
    });
    expect(merged()).toEqual([100, 101]);
    say("after ten minutes it is held, saved as", (await open())?.hold?.notStarted);
    say("the feed says", await feedHold("docs"));
    await inSettings(async () => {
      await expect(held()).toContainText("docs did not run on this batch's branch");
      say("Settings says", await words(held()));
      await picture(held(), "held-for-a-workflow-that-did-not-start");
    });
    await approve("export");
    await fitted("export");
    github.setPullChecks(102, [...ci("success"), DOCS]);
    await merges(102);

    // The next batch under the same name is read without a workflow that does not start, as today.
    const fourth = await opened(4, /^team\/merge-[0-9a-f]{8}$/);
    github.setPullChecks(103, ci("success"));
    await page().waitForTimeout(8_000);
    expect(merged()).toEqual([100, 101, 102]);
    await clockAhead(21 * MINUTE);
    await merges(103);
    say(
      "the next batch kept the name; docs did not start there either, and it merged without a hold",
      fourth,
    );

    // The cleanup, a day later: only the branch this home saved goes.
    await expect.poll(there).toEqual(expect.arrayContaining([second, ...teammates]));
    say("batch branches before the cleanup", there());
    say(
      "branches this home saved",
      (await project())?.batch?.ownBranches?.map((own) => own.branch),
    );
    refuseDeletionOf = "";
    await clockAhead(26 * 60 * MINUTE);
    await expect.poll(there, { timeout: 60_000 }).not.toContain(second);
    await expect.poll(async () => (await project())?.batch?.ownBranches ?? []).toEqual([]);
    expect(there()).toEqual(expect.arrayContaining(teammates));
    say("batch branches after the cleanup", there());
    say("branches this home saved", (await project())?.batch?.ownBranches ?? []);
    say("branches the app asked the host to delete", github.deletedBranches());
    expect(github.deletedBranches().every((branch) => !teammates.includes(branch))).toBe(true);
    say("done: every step above held");
  } finally {
    await launched?.close();
    await github.close();
  }
});
