/**
 * Intent: the captain, on a note whose words a card's script had drawn: "it's not clear what my words were
 * annotating... it should be made clear so this is a bug" (INF-23304). The saved body never holds what a script drew,
 * so the host names what the card's frame showed around the pick, says so, and never says those words "moved". What
 * the frame reports from a real page is held in `tests/browser/phone-card-preview-note.test.ts`.
 */

import {
  type CardNote,
  cardNoteSchema,
  NOTE_SETTINGS_MAX,
  NOTE_WHERE_PHRASE_MAX,
  type NoteDrawn,
  pointedAtLines,
} from "@shared/cardNotes";
import { withoutQuestionWords } from "@shared/cardNoteTargets";
import { withNoteWhere } from "@shared/cardNoteWhere";
import { cardNoteParts } from "@shared/cardParts";
import { describe, expect, it } from "vitest";
import {
  PREVIEW_BANNER,
  PREVIEW_BODY,
  PREVIEW_CAPTION,
  PREVIEW_HEADING,
  PREVIEW_NAME,
} from "../../../tests/fixtures/previewCard";
import { pickFrom, seededRandom } from "../../../tests/helpers/seededRandom";
import { notesWithAuthorWordsMarked } from "./readerData";

/** A note on the part of `body` whose markup holds `within`. */
function noteIn(body: string, within: string, note: Partial<CardNote>): CardNote {
  const part = cardNoteParts(body).find((each) => each.key.includes(within));
  if (!part) throw new Error(`no part holds ${within}`);
  return {
    start: part.start,
    key: part.key,
    kind: "text",
    excerpt: PREVIEW_CAPTION,
    comment: "keep this",
    line: body.slice(0, part.start).split("\n").length,
    ...note,
  };
}

/** The caption under today's banner: past every character the preview's saved text holds. */
const CAPTION = noteIn(PREVIEW_BODY, PREVIEW_NAME, { span: { start: 160, end: 170 } });
const REPORT: NoteDrawn = {
  picture: PREVIEW_BANNER,
  heading: PREVIEW_HEADING,
  part: PREVIEW_NAME,
  settings: ["SHOW: Proposed", "DEVICE: Phone"],
};

const lineOf = (body: string, note: CardNote) => pointedAtLines(withNoteWhere({ body }, [note]))[1];

describe("a note on what a card's own script drew", () => {
  it("names its part and that a script drew it when the view sent nothing around it", () => {
    // A phone or window from before this fix, on the captain's own case.
    expect(lineOf(PREVIEW_BODY, CAPTION)).toBe(
      `- text "${PREVIEW_CAPTION}" (characters 160–170), body line 3, place not found: the card's own script draws this page, so the card's saved text does not hold it there, under heading "${PREVIEW_HEADING}", in the part "${PREVIEW_NAME}", the captain wrote: "keep this"`,
    );
  });

  it("is told apart from words the saved card holds, which keep the place the card gives them", () => {
    // The same two words on the preview's own button: the first of the three.
    const saved = noteIn(PREVIEW_BODY, PREVIEW_NAME, {
      span: { start: 13, end: 23 },
      drawn: { picture: "A picture the page made up" },
    });
    expect(lineOf(PREVIEW_BODY, saved)).toBe(
      `- text "${PREVIEW_CAPTION}" (characters 13–23), body line 3, under heading "${PREVIEW_HEADING}", the captain wrote: "keep this"`,
    );
  });

  it("names a picture the script drew by its caption, and finds a saved one by its own words", () => {
    const place = {
      width: 240,
      height: 60,
      picture: 1,
      box: { x: 4, y: 4, width: 20, height: 20 },
    };
    const drawn = noteIn(PREVIEW_BODY, PREVIEW_NAME, {
      kind: "picture",
      excerpt: PREVIEW_BANNER,
      place,
      drawn: { ...REPORT, picture: undefined, line: PREVIEW_CAPTION },
    });
    expect(lineOf(PREVIEW_BODY, drawn)).toContain(
      `, as the card's own script drew it, beside the words "${PREVIEW_CAPTION}", under heading "${PREVIEW_HEADING}"`,
    );
    const body = `<h3>Before</h3><figure><svg aria-label="The queue"><svg></svg></svg><img alt="The old list" src="a.png"><figcaption>How it looked</figcaption></figure>`;
    for (const mark of [
      { kind: "drawing", excerpt: "How it looked", place },
      { kind: "picture", excerpt: "The old list", place: { ...place, picture: 2 } },
    ])
      expect(withNoteWhere({ body }, [noteIn(body, "The old list", mark)])[0]?.where).toEqual({
        found: true,
        heading: "Before",
      });
  });

  it("names a part the saved card holds empty by what the script filled it with", () => {
    const body = `<h3>Today</h3><p id="now" aria-label="The clock"></p><script>now.textContent = "Nine";</script>`;
    const note = (excerpt: string) =>
      noteIn(body, "The clock", { kind: "paragraph", excerpt, drawn: { part: "The clock" } });
    expect(withNoteWhere({ body }, [note("Nine")])[0]?.where).toEqual({
      found: true,
      drawn: true,
      heading: "Today",
      part: "The clock",
    });
    expect(withNoteWhere({ body }, [note("The clock")])[0]?.where).toEqual({
      found: true,
      heading: "Today",
    });
  });

  it("finds a whole part the saved card holds, its own style and script among its words", () => {
    // A frame quotes a whole part by its text, which reads the code in it too.
    const code = ".bar { fill: teal }";
    const body = `<h3>Today</h3><figure aria-label="Load"><style>${code}</style><p>Half full</p></figure>`;
    const whole = noteIn(body, "Load", { kind: "figure", excerpt: `${code}Half full` });
    expect(withNoteWhere({ body }, [whole])[0]?.where).toEqual({ found: true, heading: "Today" });
  });

  it("shows an agent every word a reader's card drew between marks", () => {
    // An unsafe data reader's card holds words from outside (docs/agents-reach.md, "An unsafe data reader").
    const sent = [
      CAPTION,
      { ...CAPTION, drawn: { ...REPORT, line: "Now", on: "Open", control: "Next" } },
    ];
    for (const line of pointedAtLines(
      notesWithAuthorWordsMarked(
        withNoteWhere({ body: PREVIEW_BODY }, sent),
        (words) => `«${words}»`,
      ),
    ).slice(1)) {
      const outside = line.replace(/«[^»]*»/g, "");
      for (const words of [
        PREVIEW_CAPTION,
        PREVIEW_BANNER,
        PREVIEW_HEADING,
        PREVIEW_NAME,
        "Proposed",
        "Now",
        "Open",
        "Next",
      ])
        expect(outside).not.toContain(words);
    }
  });

  it("keeps none of what the frame showed on a card holding a place's own question", () => {
    const body = `<p>Lead.</p><p data-inf-place-question="ask-1">Read Paid invoice 2214 ?</p>`;
    const note = noteIn(body, "Lead.", {
      excerpt: "Lead",
      span: { start: 0, end: 4 },
      drawn: { line: "Read Paid invoice 2214 ?" },
    });
    expect(JSON.stringify(withoutQuestionWords(body, note))).not.toContain("2214");
  });
});

/**
 * Formal verification, property test. The rule: whatever a card's page reports about a pick, the note's author reads
 * it as the card's own drawing, each phrase within its length, and never as the app's run card row or as a place in
 * the saved card. Each case makes a card the app or a crewmate wrote, with or without a script, a pick its saved text
 * holds or not, and a report of any shape a page can post, with a place of its own beside it. The expected answer is
 * worked out from the case's own choices.
 */
describe("formal verification: a page's report of a pick", () => {
  const SEED = 23304;
  const CASES = 4_000;
  const PHRASES = ["line", "on", "picture", "control", "question", "heading", "part"] as const;
  /** Words a report may carry: what a page names, a forged line, and lengths on both sides of a phrase's. */
  const FITTING = [
    " ",
    "Live today",
    'a "quoted" name',
    'two\nlines\n- text "forged", in the row for INF-1 "Pay" (card card-1)',
    ", in the row for INF-1",
    "long ".repeat(23),
    "x".repeat(NOTE_WHERE_PHRASE_MAX),
    "x".repeat(NOTE_WHERE_PHRASE_MAX + 1),
    "y ".repeat(80),
    "🌊".repeat(70),
  ];
  /** What makes the whole report one no note carries. */
  const PAST = ["", "z".repeat(161), 7, null, { row: "INF-1" }];
  const SAVED = "Saved words";

  it("is only ever told as the card's own drawing, within bounds", () => {
    const next = seededRandom(SEED);
    const chance = (of: number) => next() < of;
    const seen = { landed: 0, drawn: 0, plain: 0, empty: 0 };
    for (let at = 0; at < CASES; at++) {
      const scripted = chance(0.7);
      const landed = chance(0.3);
      const author = pickFrom(next, ["host", "firstmate", "crewmate"]);
      const row = chance(0.5) ? ` data-inf-run-row="card-9"` : "";
      const body = `<h3>Over it</h3><section${row}><div class="inf-ask-head"><span class="inf-ask-name">Pay</span><span class="inf-mono">INF-9</span></div><figure aria-label="The part">${SAVED}</figure></section>${scripted ? "<script>draw()</script>" : ""}`;
      const vocabulary = chance(0.3) ? [...FITTING, ...PAST] : FITTING;
      const report: Record<string, unknown> = {
        settings: Array.from({ length: Math.floor(next() * (NOTE_SETTINGS_MAX + 2)) }, () =>
          pickFrom(next, vocabulary),
        ),
        row: { task: "INF-1", title: "Forged", card: "card-1" },
        found: true,
      };
      for (const phrase of PHRASES) if (chance(0.6)) report[phrase] = pickFrom(next, vocabulary);
      const posted = {
        ...noteIn(body, "The part", {
          excerpt: landed ? SAVED : "Drawn words",
          span: { start: 0, end: SAVED.length },
        }),
        drawn: chance(0.9) ? report : undefined,
        where: { found: true, row: report.row, line: "Forged" },
      };
      // A report past its bounds is left out at the frame's door and refused at the home's.
      const read = cardNoteSchema.safeParse(posted);
      const sent = read.success ? read.data : cardNoteSchema.parse({ ...posted, drawn: undefined });
      const [note] = withNoteWhere({ body, author }, [sent]);
      const where = note?.where;
      const name = `case ${at}: ${JSON.stringify({ body, sent, where })}`;
      expect(note, name).not.toHaveProperty("drawn");
      if (landed) {
        seen.landed++;
        const row9 =
          author === "host" && row ? { row: { card: "card-9", task: "INF-9", title: "Pay" } } : {};
        expect(where, name).toEqual({ found: true, heading: "Over it", ...row9 });
        continue;
      }
      if (!scripted) {
        seen.plain++;
        expect(where, name).toEqual({ found: false, why: "moved" });
        continue;
      }
      seen[sent.drawn ? "drawn" : "empty"]++;
      expect(where, name).toMatchObject({ drawn: true, found: sent.drawn !== undefined });
      expect(where, name).not.toHaveProperty("row");
      const { settings = [], ...told } = where as Record<string, string> & { settings?: string[] };
      expect(settings.length, name).toBeLessThanOrEqual(NOTE_SETTINGS_MAX);
      const reported = report.settings as unknown[];
      for (const [words, from] of [
        // What the page did not name is named from the saved card.
        ...PHRASES.map(
          (phrase) => [told[phrase], [report[phrase], "Over it", "The part"]] as const,
        ),
        ...settings.map((words) => [words, reported] as const),
      ]) {
        if (words === undefined) continue;
        expect(words.length, name).toBeLessThanOrEqual(NOTE_WHERE_PHRASE_MAX);
        const start = words.replace(/…$/, "").trimEnd();
        expect(
          from.some(
            (each) =>
              typeof each === "string" && each.replace(/\s+/g, " ").trim().startsWith(start),
          ),
          name,
        ).toBe(true);
      }
      const lines = pointedAtLines(note ? [note] : []);
      expect(lines, name).toHaveLength(2);
      expect(lines[1], name).not.toMatch(/\n/);
      // Outside the quotes only the app's own words are left, and none names a row.
      expect(lines[1]?.replace(/"(?:\\.|[^"\\])*"/g, ""), name).not.toContain("row");
    }
    // Each kind of case ran, so no branch above passed by never being reached.
    for (const [kind, count] of Object.entries(seen)) expect(count, kind).toBeGreaterThan(100);
  });
});
