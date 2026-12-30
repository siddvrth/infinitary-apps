import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import * as m from "../../src/shared/i18n/messages.generated";
import { leaveSettings } from "./handoverCards";
import { regionShot } from "./pictures";
import { projectLine, projectSettings } from "./projects";
import { pressKey, typeInto } from "./windowKeys";

export const ORIGIN = "https://github.com/o/meterlab.git";
export const ID = "repo-meterlab";

/** Writes what the run saw, line by line, and pictures beside it. */
export function recorder(dir: string, name: string) {
  mkdirSync(dir, { recursive: true });
  const began = Date.now();
  return {
    say: (words: string, seen?: unknown) => {
      const at = `${((Date.now() - began) / 1000).toFixed(1)}s`.padStart(7);
      const value =
        seen === undefined ? "" : `: ${typeof seen === "string" ? seen : JSON.stringify(seen)}`;
      appendFileSync(join(dir, `${name}.txt`), `${at}  ${words}${value}\n`);
    },
    picture: (region: Locator, shot: string) => regionShot(region, join(dir, `${shot}.png`)),
  };
}

export const words = async (at: Locator) => (await at.innerText()).replace(/\s*\n\s*/g, " | ");

export function settingsOf(page: () => Page) {
  const row = () => projectSettings(page(), ID).locator(`[data-batch-branch="${ID}"]`);
  const field = () => row().getByRole("textbox", { name: m.settingsProjectsBatchBranch() });
  return {
    row,
    field,
    refusal: () => row().getByRole("alert"),
    held: () => page().locator(`[data-batch-hold="${ID}"]`),
    /** Settings, Projects, the project, opened and closed again by keys around `act`. */
    inSettings: async (act: () => Promise<void>) => {
      await pressKey(page().getByRole("button", { name: "Settings" }), "Enter");
      await pressKey(page().getByRole("tab", { name: "Projects" }), "Enter");
      await pressKey(projectLine(page(), ID).getByRole("button"), "Enter");
      await act();
      await leaveSettings(page());
    },
    typeName: async (name: string) => {
      await pressKey(field(), "ControlOrMeta+a");
      if (name) await typeInto(field(), name);
      else await page().keyboard.press("Backspace");
      await expect(field()).toHaveValue(name);
    },
  };
}
