// #516: an INVENTED card export in the shape of the owner's story-pipeline folder
// (`characters/<id>/export/app/companion.json` and `app/parts_and_cards.json`), written to the
// system's temporary directory, outside the repository. Shared by the unit tests, the database test
// and the e2e stand-in. Every text here is short and invented, never a text of the owner's files.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../..", import.meta.url));

/** The invented text of a new card, so a test can tell it from a placeholder. */
export const newCardText = (storyId, part, position) =>
  part === null
    ? `Invented new background of ${storyId}.`
    : `Invented new card ${position} of part ${part} in ${storyId}.`;

/** The invented title of a new part. */
export const newPartTitle = (part) => `Invented new aim ${part}`;

/** #526: the invented spoiler word of a slice of the new stage 0 (one slice per part). */
export const newLeakWord = (storyId, part) => `Inventaleak${part}${storyId.replace(/-/g, "")}`;

/**
 * #526: an invented new stage 0 file (app/stage0/<story>.stage0.json) for a story of `parts`
 * parts: one slice per part (sK = part K, as the story pipeline writes it), one step per part
 * covering its slice, and a scene. Its display texts are invented too; the import never reads them.
 */
export function newStageZero(storyId, parts) {
  return {
    who: `Invented export who line of ${storyId}.`,
    story: { title: `Invented title of ${storyId}`, goalShort: "Invented export goal sentence." },
    whereNow: { s1: "Invented export place." },
    slices: Array.from({ length: parts }, (_, at) => ({
      id: `s${at + 1}`,
      priority: 1,
      facts: [`Invented new fact of part ${at + 1}.`],
      leaks: [newLeakWord(storyId, at + 1)],
    })),
    steps: Array.from({ length: parts }, (_, at) => ({
      n: at + 1,
      title: newPartTitle(at + 1),
      covers: [`s${at + 1}`],
    })),
    scene: {
      present: ["Oppenheimer"],
      allowedWords: ["Invented"],
      pauseProp: "invented lamp",
      laterWords: [],
      props: ["invented lamp"],
    },
  };
}

/**
 * Writes an invented export folder and returns its path.
 * @param {{ companionId?: string, stories: { id: string, cards: number[] }[],
 *   stageZero?: boolean, change?: (files: Record<string, any>) => void }} options
 *   `cards` holds the number of cards of each part: [3, 4, 2] is a story with three parts.
 *   `stageZero` also writes each story's new stage 0 file (#526); without it the export is
 *   cards only, as #516's.
 */
export function writeInventedCardExport({
  companionId = "oppenheimer",
  stories,
  stageZero = false,
  change,
}) {
  const own = JSON.parse(readFileSync(path.join(repo, "src/content/companions.json"), "utf8")).find(
    (row) => row.id === companionId,
  );
  if (!own) throw new Error(`no Companion ${companionId}`);
  const code = own.keyCode;
  const files = {
    // As the owner's export: the short fields, but its own line and tags (they are not imported).
    "app/companion.json": { ...own, line: "Invented export line.", tags: "Invented, tags" },
    "app/parts_and_cards.json": {
      key_code: code,
      stories: stories.map(({ id, cards }) => ({
        id,
        title: `Invented title of ${id}`,
        goal: "Invented goal.",
        parts: cards.map((_, at) => ({ part: at + 1, title: newPartTitle(at + 1) })),
        merged_titles: [],
        cards: [
          {
            key: `crd.${code}.${id}.bg`,
            kind: "background",
            part: null,
            slice: null,
            position: 1,
            body: newCardText(id, null, 1),
          },
          ...cards.flatMap((count, at) =>
            Array.from({ length: count }, (_, index) => ({
              key: `crd.${code}.${id}.p${at + 1}.c${index + 1}`,
              kind: "part",
              part: at + 1,
              slice: `s${at + 1}`,
              position: index + 1,
              body: newCardText(id, at + 1, index + 1),
            })),
          ),
        ],
      })),
    },
  };
  if (stageZero) {
    for (const { id, cards } of stories) {
      files[`app/stage0/${id}.stage0.json`] = newStageZero(id, cards.length);
    }
  }
  change?.(files);
  const base = mkdtempSync(path.join(tmpdir(), "wp-invented-cards-"));
  for (const [file, value] of Object.entries(files)) {
    if (value === undefined) continue;
    mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
    writeFileSync(path.join(base, file), JSON.stringify(value, null, 2));
  }
  return base;
}

/** #527: the invented closing line and carry line of a story. */
export const newClosingLine = (storyId) => `Invented closing line of ${storyId}.`;
export const newCarryLine = (storyId) => `Invented carry line of ${storyId}.`;

/**
 * #527: an INVENTED closing-lines export (app/companion.json and app/closing_lines.json, the shape
 * of the story pipeline's `characters/<id>/export/app/closing_lines.json`) in the system's
 * temporary directory, outside the repository. Returns its path.
 * @param {{ companionId?: string, storyIds: string[], change?: (lines: Record<string, any>) => void }} options
 */
export function writeInventedClosingLines({ companionId = "oppenheimer", storyIds, change }) {
  const own = JSON.parse(readFileSync(path.join(repo, "src/content/companions.json"), "utf8")).find(
    (row) => row.id === companionId,
  );
  if (!own) throw new Error(`no Companion ${companionId}`);
  const lines = Object.fromEntries(
    storyIds.map((id) => [id, { closing_line: newClosingLine(id), carry_line: newCarryLine(id) }]),
  );
  change?.(lines);
  const base = mkdtempSync(path.join(tmpdir(), "wp-invented-closing-"));
  mkdirSync(path.join(base, "app"), { recursive: true });
  writeFileSync(
    path.join(base, "app", "companion.json"),
    JSON.stringify({ ...own, line: "Invented export line." }, null, 2),
  );
  writeFileSync(path.join(base, "app", "closing_lines.json"), JSON.stringify(lines, null, 2));
  return base;
}

/** #550: the invented goal-dialogue lines of a story: two per pool, each naming its story. */
export const newGoalPool = (storyId, pool) => [
  `Invented ${pool} line one of ${storyId}.`,
  `Invented ${pool} line two of ${storyId}.`,
];
/** #550: the invented goal-dialogue lines of a Companion. */
export const newCompanionGoalLine = (companionId, field) =>
  `Invented ${field.replace(/_/g, " ")} line of ${companionId}.`;

/**
 * #550: an INVENTED goal-lines export (app/companion.json and app/goal_lines.json, the shape agreed
 * with the story pipeline for `characters/<id>/export/app/goal_lines.json`) in the system's
 * temporary directory, outside the repository. Returns its path.
 * @param {{ companionId?: string, storyIds: string[], change?: (lines: Record<string, any>) => void }} options
 */
export function writeInventedGoalLines({ companionId = "oppenheimer", storyIds, change }) {
  const own = JSON.parse(readFileSync(path.join(repo, "src/content/companions.json"), "utf8")).find(
    (row) => row.id === companionId,
  );
  if (!own) throw new Error(`no Companion ${companionId}`);
  const lines = {
    companion: Object.fromEntries(
      ["not_sure", "split_question", "plan_intro"].map((field) => [
        field,
        newCompanionGoalLine(companionId, field),
      ]),
    ),
    stories: Object.fromEntries(
      storyIds.map((id) => [
        id,
        {
          reactions: {
            specific: newGoalPool(id, "specific"),
            vague: newGoalPool(id, "vague"),
            big: newGoalPool(id, "big"),
          },
          splitting: newGoalPool(id, "splitting"),
        },
      ]),
    ),
  };
  change?.(lines);
  const base = mkdtempSync(path.join(tmpdir(), "wp-invented-goal-lines-"));
  mkdirSync(path.join(base, "app"), { recursive: true });
  writeFileSync(
    path.join(base, "app", "companion.json"),
    JSON.stringify({ ...own, line: "Invented export line." }, null, 2),
  );
  writeFileSync(path.join(base, "app", "goal_lines.json"), JSON.stringify(lines, null, 2));
  return base;
}
