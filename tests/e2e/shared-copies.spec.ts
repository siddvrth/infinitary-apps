import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { APP_GIT_IDENTITY } from "../../src/core/workspace/git";
import * as m from "../../src/shared/i18n/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import { STUB_LOGIN, STUB_USER_ID, seedGitHubSignIn } from "./githubStub";
import { type LaunchedApp, launchApp, SHORT_TICK } from "./launch";
import { resizeWindow } from "./layout";
import { listing, standInIndex } from "./listedItems";
import { seedPersonalWorkspace } from "./personalFixtures";
import { heroShot, regionShot } from "./pictures";
import { joinByLink } from "./replacedPage";
import { startShareForge } from "./shareForge";
import { pressKey, runFromSearch } from "./windowKeys";

/**
 * A panel its person shared, whose two copies then move (docs/listing-share.md,
 * "Linked copies"; the approved plan: "Give each panel or runbook a person
 * made one saved link to its shared copy, and show ... which copy is ahead",
 * told in words and never as a line-by-line comparison, from every window).
 * The app reads the person's own files from their workspace's git and the
 * shared ones from a stand-in GitHub with real git repositories on disk.
 */

const HOME = `${STUB_LOGIN}/tokyo-clock`;
const REPORT = "The clock shows seconds beside the minutes.";
const FIX = "Fix the summer hour";
const evidence = process.env.INFINITARY_TASK_EVIDENCE_DIR;

let launched: LaunchedApp | undefined;
let closers: (() => Promise<void>)[] = [];

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  for (const close of closers) await close();
  closers = [];
});

const row = (page: Page) => page.locator('[data-setting="community-mine-panel-tokyo-clock"]');
const line = (page: Page) => row(page).locator("[data-mine-stands]");
const tab = (page: Page, id: string) => page.locator(`[data-community-tab="${id}"]`);
/** Commits the workspace as the app does at a turn's end, with the turn's report as the message. */
const commitTurn = (workspace: string, message: string) => {
  execFileSync("git", ["-C", workspace, "add", "--all"]);
  execFileSync("git", ["-C", workspace, ...APP_GIT_IDENTITY, "commit", "--quiet", "-m", message]);
};
/** Opening Mine is what asks GitHub again. */
async function openMine(page: Page) {
  await tab(page, "added").click();
  await tab(page, "mine").click();
}

test("Mine says which copy of a shared panel is ahead, and what changed in words", async () => {
  test.setTimeout(240_000);
  const userDataDir = scratchDir("infinitary-shared-copies-");
  const workspace = seedPersonalWorkspace(
    userDataDir,
    "tests/fixtures/personal-skills/tokyo-clock",
    "tokyo-clock",
  );
  seedGitHubSignIn(userDataDir);
  const forge = await startShareForge(scratchDir("infinitary-shared-copies-github-"));
  closers.push(forge.close);
  const { hub } = forge;
  const { id: repositoryId } = hub.make(HOME, { id: STUB_USER_ID, login: STUB_LOGIN });
  const source = join(workspace, "tokyo-clock", "panel.tsx");
  const panel = readFileSync(source, "utf8");
  const commit = hub.commit(HOME, "main", { "panel.tsx": panel }, "Share Tokyo 1.0.0");
  const index = await standInIndex([
    listing({
      id: "tokyo-clock",
      kind: "panel",
      name: "Tokyo",
      author: STUB_LOGIN,
      repository: `https://github.com/${HOME}`,
      repositoryId,
      folder: undefined,
      versions: [{ version: "1.0.0", commit, listedOn: "2026-12-24" }],
    }),
  ]);
  closers.push(index.close);
  launched = await launchApp({
    withMockProvider: true,
    userDataDir,
    env: { ...forge.env, ...SHORT_TICK, INFINITARY_LISTINGS_URL: index.url },
  });
  const { app, page } = launched;
  await resizeWindow(app, page, { width: 1280, height: 900 });
  const version = { version: "1.0.0" };

  await test.step("level copies read as shared", async () => {
    await runFromSearch(app, page, "settings.community");
    await tab(page, "mine").click();
    await expect(line(page)).toHaveText(m.communityMineShared(version), { timeout: 30_000 });
    await expect(row(page).locator('[data-copy="in-step"]')).toBeAttached({ timeout: 30_000 });
    if (evidence) await regionShot(row(page), join(evidence, "copies-in-step.png"));
  });

  await test.step("a change of the person's own opens in the words of the turn that made it", async () => {
    // e2e-fixture: input -- The person's own panel after a turn changed it, committed as the app commits a turn.
    writeFileSync(source, `${panel}\n// Seconds beside the minutes.\n`);
    commitTurn(workspace, REPORT);
    await openMine(page);
    await expect(line(page)).toHaveText(m.communityCopyYours(version), { timeout: 30_000 });
    const what = row(page).getByRole("button", {
      name: m.communityCopyWhatNamed({ name: "Tokyo" }),
      exact: true,
    });
    await pressKey(what, "Enter");
    await expect(what).toHaveAttribute("aria-expanded", "true");
    const told = row(page).locator('[data-copy-side="yours"]');
    await expect(told).toContainText(REPORT);
    await expect(told.locator("[data-copy-files]")).toContainText("panel.tsx");
    await expect(row(page)).not.toContainText("// Seconds");
    if (evidence) {
      await regionShot(row(page), join(evidence, "copies-yours.png"));
      await heroShot(app, page, {
        region: page.locator('[data-community-mine="panel"]'),
        anchors: [tab(page, "find"), tab(page, "mine")],
        name: "linked-shared-copies",
      });
    }
  });

  await test.step("kept to themself, it no longer counts", async () => {
    await pressKey(
      row(page).getByRole("button", {
        name: m.communityCopyKeepNamed({ name: "Tokyo" }),
        exact: true,
      }),
      "Enter",
    );
    await expect(line(page)).toHaveText(m.communityMineShared(version));
    await expect(line(page)).toBeFocused();
  });

  await test.step("a change on GitHub opens in its commit's words, there and on the item's page", async () => {
    hub.commit(HOME, "main", { "panel.tsx": `${panel}\n// Fixed.\n` }, FIX);
    hub.proposals.push({ repository: HOME, number: 7, files: ["panel.tsx"] });
    await openMine(page);
    await expect(line(page)).toHaveText(m.communityCopyTheirs(version), { timeout: 30_000 });
    // A version from the person's copy would undo it.
    await expect(
      row(page).getByRole("button", { name: m.communityShareNewVersionNamed({ name: "Tokyo" }) }),
    ).toHaveCount(0);
    await expect(row(page).locator("[data-copy-proposed]")).toHaveText(
      m.communityCopyProposed({ count: 1 }),
    );
    await pressKey(
      row(page).getByRole("button", {
        name: m.communityCopyWhatNamed({ name: "Tokyo" }),
        exact: true,
      }),
      "Enter",
    );
    await expect(row(page).locator('[data-copy-side="theirs"]')).toContainText(FIX);
    if (evidence) await regionShot(row(page), join(evidence, "copies-theirs.png"));

    await pressKey(row(page).getByRole("button", { name: "Tokyo", exact: true }), "Enter");
    const own = page.locator("[data-own-copy]");
    await expect(own).toContainText(m.communityCopyTheirs(version), { timeout: 30_000 });
    if (evidence) await regionShot(own, join(evidence, "copies-item-page.png"));
    await page.keyboard.press("Escape");
  });

  await test.step("another computer's window says that both changed", async () => {
    // e2e-fixture: input -- A second change of the person's own, committed as the app commits a turn.
    writeFileSync(source, `${panel}\n// Seconds and a date.\n`);
    commitTurn(workspace, "The clock shows the date.");
    const invite = await page.evaluate(() => window.infinitary.devices.invite({ kind: "mac" }));
    const view = await launchApp({ env: { INFINITARY_DEVICE_NAME: "MacBook Air" } });
    closers.push(async () => {
      await view.close();
    });
    await joinByLink(view.page, invite.link);
    await expect(view.page.locator("[data-remote-control]")).toHaveAttribute(
      "data-remote-control",
      "in-reach",
      { timeout: 30_000 },
    );
    await resizeWindow(view.app, view.page, { width: 1280, height: 900 });
    await runFromSearch(view.app, view.page, "settings.community");
    await tab(view.page, "mine").click();
    await expect(line(view.page)).toHaveText(m.communityCopyBoth(version), { timeout: 30_000 });
    if (evidence) await regionShot(row(view.page), join(evidence, "copies-both-other-window.png"));
  });

  // Nothing in all this wrote to GitHub.
  expect(hub.asked).toBe(0);
});
