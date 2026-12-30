import { FRAME_BRIDGE_VERSION, FRAME_DEMO_SOURCE } from "@shared/plugins/bridge";
import { frameCsp } from "@shared/plugins/containment";
import { guardFrameScripts } from "@shared/plugins/frameBodyGuard";
import { buildFrameDocument } from "@shared/plugins/frameDocument";
import { expect, test } from "vitest";
import { commands } from "vitest/browser";
import { sha256Pin } from "../../ios/Infinitary/CardRuntime/sha256";
import { cardBodyMarkup, cardStylesheet } from "../../src/renderer/src/cards/prototypeSrcdoc";
import { type CardNote, type NoteDrawn, pointedAtLines } from "../../src/shared/cardNotes";
import { withNoteWhere } from "../../src/shared/cardNoteWhere";
import { cardNoteParts } from "../../src/shared/cardParts";
import {
  LAYOUTS_BODY,
  LAYOUTS_NAME,
  LONG_PREVIEW_BODY,
  PREVIEW_HEADING,
  PREVIEW_NAME,
} from "../fixtures/previewCard";

/**
 * Intent: the captain, on a note whose words a card's script had drawn: "it's not clear what my words were
 * annotating... it should be made clear so this is a bug" (INF-23304), and its review (INF-23431): a place told
 * wrong is worse than none, since nobody asks. Each case draws a card in a sandboxed frame with the real bridge,
 * picks there as a pointer does, and reads the author's line. The test plays the host as `card-diagram-open.test.ts`
 * does.
 */

const FRAME = "preview-layouts";

type Target = Pick<CardNote, "start" | "kind" | "excerpt" | "span" | "drawn">;
type Heard = {
  type: string;
  document?: string;
  target?: Target;
  index?: number;
  pictures?: { alt: string; part?: number; of?: number; drawn?: NoteDrawn }[];
};

function inFrame<T, A>(read: (argument: A) => T, argument: A): Promise<Awaited<T>> {
  return commands.evaluateInFrame(FRAME, read.toString(), argument) as Promise<Awaited<T>>;
}

/** Draws `body`, with Point at on when `pointing`, and answers what its frame posts. */
async function mounted(body: string, pointing = false): Promise<Heard[]> {
  const heard: Heard[] = [];
  const frame = document.createElement("iframe");
  frame.name = FRAME;
  frame.title = FRAME;
  frame.setAttribute("sandbox", "allow-scripts");
  frame.style.cssText = "width:800px;height:900px;border:0";
  const { html, scripts } = guardFrameScripts(cardBodyMarkup(body).html);
  frame.srcdoc = buildFrameDocument({
    csp: frameCsp(scripts.map(sha256Pin)),
    theme: "dark",
    style: cardStylesheet(),
    html,
  });
  const ready = new Promise<void>((done) => {
    addEventListener("message", (event) => {
      if (event.source !== frame.contentWindow) return;
      const data = event.data as Heard;
      heard.push(data);
      if (data.type !== "ready") return;
      const post = (message: object) =>
        frame.contentWindow?.postMessage({ fm: FRAME_BRIDGE_VERSION, ...message }, "*");
      post({ type: "keys", pictures: true, escape: false });
      post({ type: "initialize", document: data.document });
      post({ type: "form", fill: [], readOnly: false });
      post({ type: "annotation", document: data.document, mode: pointing, queued: [] });
      done();
    });
  });
  document.body.replaceChildren(frame);
  await ready;
  // The messages above are handled in the order they were posted, before this one's answer.
  await inFrame(() => new Promise((done) => setTimeout(done, 0)), null);
  return heard;
}

/** The note a pick on `body` makes once the window puts words to it, as its author reads it. */
function lineOf(body: string, target: Target): string {
  const part = cardNoteParts(body).find((each) => each.start === target.start);
  if (!part) throw new Error(`no part starts at ${target.start}`);
  const { start, kind, excerpt, span, drawn } = target;
  const note = { start, kind, excerpt, span, drawn, key: part.key, line: 1, comment: "keep this" };
  return (pointedAtLines(withNoteWhere({ body }, [note]))[1] ?? "").replace(
    / \(characters \d+–\d+\), body line 1/,
    "",
  );
}

/** Selects all of `selector`'s words, as a drag over them does, and answers the author's line. */
async function selected(body: string, heard: Heard[], selector: string): Promise<string> {
  heard.length = 0;
  await inFrame((target: string) => {
    const element = document.querySelector(target);
    if (!element) throw new Error(`nothing is drawn at ${target}`);
    getSelection()?.selectAllChildren(element);
    element.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  }, selector);
  return picked(body, heard);
}

/** Presses `selector` with Point at on, which picks the whole part around it. */
async function pointed(body: string, heard: Heard[], selector: string): Promise<string> {
  heard.length = 0;
  await inFrame((target: string) => {
    document.querySelector<HTMLElement>(target)?.click();
  }, selector);
  return picked(body, heard);
}

async function picked(body: string, heard: Heard[]): Promise<string> {
  await expect.poll(() => heard.filter(({ type }) => type === "annotate").length).toBe(1);
  return lineOf(body, heard.find(({ type }) => type === "annotate")?.target as Target);
}

const WITHIN = `in the part "${LAYOUTS_NAME}", with "Which banner leads?: Dawn" chosen, the captain wrote: "keep this"`;

test("words a preview drew are placed by what is truly theirs, and by nothing when that says nothing", async () => {
  const heard = await mounted(LAYOUTS_BODY);
  const line = (selector: string) => selected(LAYOUTS_BODY, heard, selector);
  // Its own banner has no name, and the next one, a line below, does.
  expect(await line("[data-at=unnamed]")).toBe(
    `- text "Live today", as the card's own script drew it, under heading "${PREVIEW_HEADING}", ${WITHIN}`,
  );
  // Its own banner is named with the caption's own words, and the next one is named too.
  expect(await line("[data-at=repeated]")).toBe(
    `- text "Proposed", as the card's own script drew it, under heading "${PREVIEW_HEADING}", ${WITHIN}`,
  );
  // Its heading shares a box with the size, and the heading before that one is over the icons.
  expect(await line("[data-at=sized]")).toBe(
    `- text "every phone", as the card's own script drew it, in "Shown on every phone", under heading "${PREVIEW_HEADING}", ${WITHIN}`,
  );
  expect(await line("[data-at=icons]")).toBe(
    `- text "one per theme", as the card's own script drew it, in "Two sizes, one per theme", under heading "Icons", ${WITHIN}`,
  );
});

test("words on a control, beside one and in a question a preview drew say so", async () => {
  const heard = await mounted(LAYOUTS_BODY);
  const line = (selector: string) => selected(LAYOUTS_BODY, heard, selector);
  expect(await line("[data-at=shuffle]")).toBe(
    `- text "Shuffle", as the card's own script drew it, in "Shuffle Tries another order", on the control "Shuffle the banners", under heading "${PREVIEW_HEADING}", ${WITHIN}`,
  );
  expect(await line("[data-at=beside]")).toBe(
    `- text "Tries another order", as the card's own script drew it, in "Shuffle Tries another order", beside the control "Shuffle the banners", under heading "${PREVIEW_HEADING}", ${WITHIN}`,
  );
  expect(await line("[data-at=asked]")).toBe(
    `- text "in winter", as the card's own script drew it, in "Dawn sells more in winter", under question "Which banner leads?", under heading "${PREVIEW_HEADING}", ${WITHIN}`,
  );
  // A group with no name of its own is asked by the words before it, never by its first words.
  expect(await line("[data-at=grouped]")).toBe(
    `- text "in every city", as the card's own script drew it, in "After dark in every city", under question "When does it show?", under heading "${PREVIEW_HEADING}", ${WITHIN}`,
  );
});

test("a marked picture is not told as beside the words of a picture with no name next to it", async () => {
  const heard = await mounted(LAYOUTS_BODY);
  await inFrame(() => document.querySelector<HTMLElement>("[data-at=first]")?.click(), null);
  await expect.poll(() => heard.filter(({ type }) => type === "image").length).toBe(1);
  const { index = -1, pictures = [] } = heard.find(({ type }) => type === "image") ?? {};
  expect(pictures[index]?.alt).toBe("The harbour in fog");
  expect(pictures[index]?.drawn).toEqual({
    heading: PREVIEW_HEADING,
    part: LAYOUTS_NAME,
    settings: ["Which banner leads?: Dawn"],
  });
});

test("a whole preview whose fixed words fill the quote is still named, with its settings", async () => {
  const heard = await mounted(LONG_PREVIEW_BODY, true);
  const line = await pointed(LONG_PREVIEW_BODY, heard, "[data-out] p");
  expect(line.replace(/^- figure "(?:\\.|[^"\\])*", body line 1/, "- figure")).toBe(
    `- figure, under heading "${PREVIEW_HEADING}", in the part "${PREVIEW_NAME}", with "SHOW: The banner on a tablet held sideways" chosen, the captain wrote: "keep this"`,
  );
});

test("a demo's caption and the whole demo are found, the app's own Play button left out", async () => {
  const caption = "Move the harbour marker.";
  const body = `<h3>The moving marker</h3><figure data-inf-demo="${FRAME_DEMO_SOURCE}marker.mp4" data-inf-demo-duration="5000"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=" alt="The harbour marker"><figcaption>${caption}</figcaption></figure>`;
  const heard = await mounted(body);
  expect(await inFrame(() => document.querySelector("figure button")?.textContent, null)).toBe(
    "Play · 5 s",
  );
  expect(await selected(body, heard, "figcaption")).toBe(
    `- text "${caption}", under heading "The moving marker", the captain wrote: "keep this"`,
  );
  const whole = await mounted(body, true);
  expect(await pointed(body, whole, "figcaption")).toBe(
    `- figure "${caption}", body line 1, under heading "The moving marker", the captain wrote: "keep this"`,
  );
});

test("words after a select are found, the app's own lines under it left out", async () => {
  const body = `<h3>Before the release</h3><section aria-label="Rollout"><p>Pick who gets it.</p><select name="who"><option value="all" data-inf-current>Everyone</option><option value="few" data-inf-recommended>One in ten</option></select><p id="after">It can be widened later.</p></section>`;
  const heard = await mounted(body);
  await expect
    .poll(() =>
      inFrame(() => document.querySelector("select")?.nextElementSibling?.textContent, null),
    )
    .toBe("As built: Everyone");
  await inFrame(() => {
    const target = document.querySelector("section") as Element;
    getSelection()?.selectAllChildren(target);
    target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  }, null);
  const line = await picked(body, heard);
  expect(line).not.toContain("place not found");
  expect(line).not.toContain("As built");
});

test("a whole part is quoted by the words it shows, never its own style's code", async () => {
  const body = `<h3>Today</h3><figure aria-label="Load"><style>.bar { fill: teal }</style><p class="bar">Half full</p></figure>`;
  const heard = await mounted(body, true);
  expect(await pointed(body, heard, "figure")).toContain(`"Half full", body line 1, under heading`);
});
