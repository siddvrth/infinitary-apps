import { renameSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { openDatabase } from "../../src/core/storage/db";
import { seedTask } from "../../src/core/tasks/seedTask";
import { TaskService } from "../../src/core/tasks/taskService";
import * as m from "../../src/shared/i18n/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import { hostRepo, seedGitHubSignIn, seedRepo, startGitHubStub } from "./githubStub";
import { type LaunchedApp, launchApp } from "./launch";
import { seedHostedOrigins, seedProject } from "./projectSeed";
import { ID, ORIGIN, recorder, settingsOf, words } from "./zzProof";

test("live proof: the batch branch name set, cleared and refused by keyboard", async ({}, testInfo) => {
  test.setTimeout(4 * 60_000);
  const { say, picture } = recorder(testInfo.outputPath("evidence"), "setting");
  const userDataDir = scratchDir("infinitary-proof-setting-");
  const { repoDir } = seedRepo(userDataDir);
  const github = await startGitHubStub();
  const hosted = hostRepo(github, repoDir, ORIGIN);
  hosted("branch", "release/1.0", "main");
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
  seedTask(new TaskService({ db, strict: true }), {
    id: "t-legend",
    title: "Keep the legend inside the chart",
    repoId: ID,
    repoDir,
    branch: "acme/fix-legend",
    status: "idle",
    startPolicy: "on-request",
  });
  db.close();
  const launch = () => launchApp({ withMockProvider: true, userDataDir, env: github.env });
  let launched: LaunchedApp | undefined = await launch();
  const page = () => {
    if (!launched) throw new Error("The app is open");
    return launched.page;
  };
  const { row, field, refusal, inSettings, typeName } = settingsOf(page);
  const kept = async () =>
    (await page().evaluate(() => window.infinitary.repos.list())).find((repo) => repo.id === ID)
      ?.batchBranch;
  const enter = () => page().keyboard.press("Enter");
  try {
    say(
      "branches where the project lives",
      hosted("for-each-ref", "--format=%(refname:short)", "refs/heads/").split("\n"),
    );
    await inSettings(async () => {
      await expect(field()).toHaveValue("infinitary-batch/");
      say("the field at first", await words(row()));

      const refused = async (name: string, reason: string, shot: string) => {
        await typeName(name);
        await enter();
        await expect(refusal()).toContainText(reason);
        await expect(row()).not.toContainText(`${name}1a2b3c4d`);
        expect(await kept()).toBeUndefined();
        say(
          `typed ${JSON.stringify(name)} and pressed Enter; nothing saved; beside the field`,
          await words(refusal()),
        );
        await picture(row(), shot);
      };
      await refused(
        "acme batch/",
        m.settingsProjectsBatchBranchInvalid({ name: "acme batch/" }),
        "refused-by-git",
      );
      await refused(
        "release/1.0/",
        m.settingsProjectsBatchBranchBlocked({ branch: "release/1.0" }),
        "refused-under-a-branch",
      );
      await refused(
        "release/",
        m.settingsProjectsBatchBranchShared({ branch: "release/1.0" }),
        "refused-shared-start",
      );
      await refused(
        "acme/",
        m.settingsProjectsBatchBranchShared({ branch: "acme/fix-legend" }),
        "refused-task-branch",
      );
      await refused(
        "inf/",
        m.settingsProjectsBatchBranchTasks({ start: "inf/" }),
        "refused-crew-start",
      );
      const bare = `${repoDir}-on-github.git`;
      renameSync(bare, `${bare}.away`);
      await refused("merge-batch/", m.settingsProjectsBatchBranchUnread(), "refused-unreachable");
      renameSync(`${bare}.away`, bare);

      await typeName("merge-batch/");
      await expect(refusal()).toHaveCount(0);
      await expect(row()).toContainText(
        m.settingsProjectsBatchBranchPreview({ branch: "merge-batch/1a2b3c4d" }),
      );
      await expect(row()).toContainText(
        m.settingsProjectsBatchBranchChecks({ before: "infinitary-batch/", name: "merge-batch/" }),
      );
      expect(await kept()).toBeUndefined();
      say('the project reached again, typed "merge-batch/", before saving', await words(row()));
      await picture(row(), "typed");
      await enter();
      await expect.poll(kept).toBe("merge-batch/");
      say("pressed Enter; the saved name", await kept());
    });

    await launched.close();
    launched = undefined;
    launched = await launch();
    expect(await kept()).toBe("merge-batch/");
    await inSettings(async () => {
      await expect(field()).toHaveValue("merge-batch/");
      say("after a restart the field holds", await field().inputValue());
      await picture(row(), "after-restart");
      await typeName("");
      await expect(row()).toContainText(
        m.settingsProjectsBatchBranchPreview({ branch: "infinitary-batch/1a2b3c4d" }),
      );
      say("cleared the field, before saving", await words(row()));
      await enter();
      await expect.poll(kept).toBeUndefined();
      await expect(field()).toHaveValue("infinitary-batch/");
      say("pressed Enter; the field holds the app's own name again", await field().inputValue());
      await picture(row(), "cleared");
    });
    say("done: every step above held");
  } finally {
    await launched?.close();
    await github.close();
  }
});
