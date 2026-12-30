import { writeFile } from "node:fs/promises";
import { type ElectronApplication, expect, type Locator, type Page, test } from "@playwright/test";
import { Scheduler } from "../../src/core/orchestrator/scheduler";
import { ActivityStore } from "../../src/core/storage/activityStore";
import { openDatabase } from "../../src/core/storage/db";
import { ScheduleStore } from "../../src/core/storage/scheduleStore";
import { seedTask } from "../../src/core/tasks/seedTask";
import { TaskService } from "../../src/core/tasks/taskService";
import { ACTIONS } from "../../src/shared/actions";
import { TURN_IMAGE_MAX_BYTES } from "../../src/shared/cards";
import { FILE_WORDS } from "../../src/shared/composer";
import { UI_SIZES, type UiSize } from "../../src/shared/preferences";
import { scratchDir } from "../helpers/scratchDirs";
import { waitForFirstmateIdle } from "./crew";
import { HAS_APP_MENU } from "./desktop";
import { cardBody, cardBodyElement, panelBody } from "./frames";
import { type LaunchedApp, launchApp } from "./launch";
import { intersects, minimumWindowSize, type Rect, resizeWindow, settled, within } from "./layout";
import { readInMain } from "./mainProcess";
import { APP_CATALOG_PROMPT_MARKER, SPAWN_PROMPT_MARKER } from "./mockProvider";
import { seedHeaderStack, seedPlanUsagePanel, seedRightRailPanels } from "./personalFixtures";
import { pastePictures, promptInput } from "./prompt";
import { feedLineOf, newestFeedLine } from "./rails";
import {
  CARD_WIDTH_PROMPT_MARKER,
  cardWidths,
  WIDTH_CARD_REGULAR_TEXT,
  WIDTH_CARD_TITLES,
} from "./scenarios/cardWidths";
import {
  EMIT_CARDS_PROMPT_MARKER,
  everyCardKind,
  MOCK_CHOICE_CARD_TITLE,
  MOCK_CHOICE_DEFAULT_LABEL,
  MOCK_LONG_ACTION_LABEL,
} from "./scenarios/everyCardKind";
import {
  cardLeave,
  cardReply,
  cardSurface,
  clickInBody,
  pager,
  showCard,
  shownEntry,
} from "./stack";
import { MAC_ONLY_TAG } from "./tags";
import { pressWindowKey } from "./windowKeys";


test.describe.configure({ mode: "parallel" });
async function chooseSize(page: Page, size: UiSize) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await page.getByRole("radio", { name: `${size}%`, exact: true }).check();
  await page.keyboard.press("Escape");
}

const readState = (page: Page) =>
  page.evaluate(() => {
    const box = (q: string) => {
      const e = document.querySelector(q);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return {
        x: b.x, y: b.y, w: b.width, h: b.height,
        attrs: [...e.attributes].filter((a) => /^data-|hidden/.test(a.name)).map((a) => `${a.name}=${a.value}`).join(" ").slice(0, 400),
      };
    };
    const root = document.documentElement;
    const css = getComputedStyle(root);
    return {
      t: performance.now(), inner: [innerWidth, innerHeight],
      dock: box("[data-prompt-dock]"), activity: box('[data-side-panel="activity"]'), now: box('[data-side-panel="now"]'),
      railL: box('[data-rail="left"]'), railR: box('[data-rail="right"]'),
      vars: ["--prompt-panels", "--prompt-floor", "--prompt-floor-base", "--prompt-notices"].map((n) => `${n}=${css.getPropertyValue(n)}`),
      marks: [...root.attributes].map((a) => a.name).filter((n) => /rail|prompt|card/.test(n)),
    };
  });
for (let n = 0; n < 40; n++) {
  test(`header diagnosis ${n}`, async () => {
    const launched = await launchApp({ scenarios: [everyCardKind, cardWidths], withMockProvider: true });
    let bad = 0;
    try {
      const { page, app } = launched;
      await page.emulateMedia({ reducedMotion: "reduce" });
      await chooseSize(page, 150);
      const roomy = { width: 1200, height: 800 };
      const least = await minimumWindowSize(app);
      const input = promptInput(page);
      await input.fill(`${SPAWN_PROMPT_MARKER} keep the headers clear`);
      await input.press("Enter");
      await expect(page.locator('[data-side-panel="now"]')).toBeVisible({ timeout: 30_000 });
      for (let k = 0; k < 24; k++) {
        await resizeWindow(app, page, k % 2 ? least : roomy);
        const boxes = await settled(page, async () => ({
          input: await page.locator("[data-prompt-dock]").boundingBox(),
          header: await page.locator('[data-side-panel="activity"]').boundingBox(),
          other: await page.locator('[data-side-panel="now"]').boundingBox(),
        }));
        if (!boxes.input || !boxes.header || !boxes.other) continue;
        if (!intersects(boxes.header, boxes.input) && !intersects(boxes.other, boxes.input)) continue;
        bad++;
        const states = [await readState(page)];
        for (const wait of [50, 200, 1000]) {
          await page.waitForTimeout(wait);
          states.push(await readState(page));
        }
        console.log(`DIAG bad n=${n} k=${k} ${JSON.stringify({ boxes, states })}`);
      }
      console.log(`DIAG done n=${n} bad=${bad}`);
    } finally {
      await launched.close();
    }
  });
}
