import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  newCompanionGoalLine,
  newGoalPool,
  writeInventedGoalLines,
} from "../e2e/support/invented-card-export.mjs";
import { parseStoryContent } from "@/lib/content/parse";
import { dialogueSource } from "@/lib/goal-dialogue/lines";
import { goalLinesFor } from "@/lib/prototype/goal-lines";
import {
  ADMIN,
  READER_KEY,
  asAccount,
  attempt,
  dryRunReport,
  lastRows,
  rows,
  storyDatabase,
} from "./support/story-database";

// #550 AC5 (GOAL-LINES-PER-STORY): each story's reactions and splitting lines and each
// Companion's own goal-dialogue lines, imported as drafts (scripts/content/import-drafts.mjs
// --goal-lines), published in the admin with Publish history (content_fields, migration
// 20261215000000), and read by the goal dialogue through get_story_content. Run END TO END in an
// in-memory Postgres with every migration (PGlite), with INVENTED lines and stories, never a text
// of the owner's export.

const root = path.join(import.meta.dirname, "..");
const importScript = path.join(root, "scripts", "content", "import-drafts.mjs");
const goalLines = (folder: string, ...mode: string[]) =>
  execFileSync(process.execPath, [importScript, folder, "--goal-lines", ...mode], {
    cwd: root,
    encoding: "utf8",
  });

const NEW_FIELDS = [
  "specific",
  "vague",
  "big",
  "splitting",
  "not_sure",
  "split_question",
  "plan_intro",
];
/** Four invented stories of Snape (code snp), as after his draft import (#502). */
const SNAPE = Array.from({ length: 4 }, (_, at) => `inv-snape-${at + 1}`);
/** Real story ids of Oppenheimer, invented lines. */
const OPPENHEIMER = ["bohr-difficulties", "site-search"];

type Field = {
  key: string;
  version: number;
  body: string;
  published: boolean;
  published_at: string | null;
  created_by: string | null;
};
const fieldsOf = (db: PGlite, companion: string) =>
  rows<Field>(
    db,
    `select key, version, body, published, published_at::text, created_by::text from content_fields
     where companion_id = '${companion}' and field in (${NEW_FIELDS.map((f) => `'${f}'`).join(", ")})
     order by key, version`,
  );
/** What the app reads (get_story_content with the server's reader key), as the app parses it. */
const appContent = async (db: PGlite) =>
  parseStoryContent(
    (await rows<{ doc: unknown }>(db, `select get_story_content('${READER_KEY}') as doc`))[0].doc,
  );
const publish = (db: PGlite, key: string, version = 1) =>
  attempt(db, asAccount(ADMIN.id, `select publish_content_field('${key}', ${version})`));

let db: PGlite;
let snapeFolder: string;

beforeAll(async () => {
  db = await storyDatabase();
  const values = SNAPE.map(
    (id, at) =>
      `('${id}', 'snape', ${at + 1}, 'Invented title ${at + 1}', 'Invented period', '', '', 'Invented opening of ${id}. What are you working on?')`,
  ).join(", ");
  const inputs = SNAPE.map(
    (id) => `('${id}', '[]'::json, '[]'::json, '[]'::json, '{}'::json)`,
  ).join(", ");
  await db.exec(`insert into stories (id, companion_id, sequence, title, period, goal_short, who, opening) values ${values};
insert into story_inputs (story_id, facts, forbidden_terms, key_moments, stage_zero) values ${inputs};`);
  snapeFolder = writeInventedGoalLines({ companionId: "snape", storyIds: SNAPE });
}, 120_000);

describe("#550 AC5 the goal-dialogue lines import as drafts", () => {
  it("test_550_ac5_the_dry_run_reports_the_drafts_and_changes_nothing", async () => {
    const report = await dryRunReport(db, goalLines(snapeFolder, "--dry-run"));
    const count = (what: string) => report.find((row) => row.what === what)?.count;
    expect(count("stories in the file")).toBe(4);
    // Four pools per story and his three lines.
    expect(count("lines in the file")).toBe(4 * 4 + 3);
    expect(count("drafts added")).toBe(19);
    expect(count("drafts removed")).toBe(0);
    expect(count("published rows changed")).toBe(0);
    expect(count("lines phones read, changed")).toBe(0);
    expect(count("kept: editor draft")).toBe(0);
    expect(await fieldsOf(db, "snape")).toEqual([]);
  });

  it("test_550_ac5_the_run_stores_drafts_only_and_the_dialogue_still_shows_none", async () => {
    expect(await attempt(db, goalLines(snapeFolder))).toBe("ok");
    const fields = await fieldsOf(db, "snape");
    expect(fields).toHaveLength(19);
    expect(
      fields.every((row) => row.version === 1 && !row.published && row.created_by === null),
    ).toBe(true);
    // A pool is one draft, its lines joined by line breaks.
    expect(fields.find((row) => row.key === `snp.${SNAPE[0]}.specific`)?.body).toBe(
      newGoalPool(SNAPE[0], "specific").join("\n"),
    );
    expect(fields.find((row) => row.key === "chr.snp.not_sure")?.body).toBe(
      newCompanionGoalLine("snape", "not_sure"),
    );
    // Drafts only: the dialogue shows nothing new (AC2 "not while only drafts").
    const content = await appContent(db);
    expect(content.stories.find((row) => row.id === SNAPE[0])?.goalLines).toBeUndefined();
    expect(content.companions.find((row) => row.id === "snape")?.goalLines).toBeUndefined();
    const lines = goalLinesFor(dialogueSource(content, SNAPE[0], "snape"));
    expect(lines.reaction("specific", () => 0)).toBe("");
    expect(lines.splittingLine(() => 0)).toBe("");
    // The check by md5 reads every line as a draft.
    const check = await lastRows<{ item: string; result: string }>(
      db,
      goalLines(snapeFolder, "--check"),
    );
    expect(check).toHaveLength(19);
    expect(check.every((row) => row.result === "ok, draft")).toBe(true);
    // Running it twice changes nothing.
    const again = await dryRunReport(db, goalLines(snapeFolder, "--dry-run"));
    expect(again.find((row) => row.what === "drafts added")?.count).toBe(0);
    expect(again.find((row) => row.what === "drafts changed")?.count).toBe(0);
    expect(await attempt(db, goalLines(snapeFolder))).toBe("ok");
    expect(await fieldsOf(db, "snape")).toEqual(fields);
  });

  it("test_550_ac2_ac5_published_in_the_admin_snape_shows_his_story_lines", async () => {
    for (const field of ["specific", "vague", "big", "splitting"]) {
      expect(await publish(db, `snp.${SNAPE[0]}.${field}`)).toBe("ok");
    }
    expect(await publish(db, "chr.snp.split_question")).toBe("ok");
    const story = (
      await rows<Record<string, string>>(
        db,
        `select goal_specific, goal_splitting from stories where id = '${SNAPE[0]}'`,
      )
    )[0];
    expect(story.goal_specific).toBe(newGoalPool(SNAPE[0], "specific").join("\n"));
    const content = await appContent(db);
    expect(content.stories.find((row) => row.id === SNAPE[0])?.goalLines).toEqual({
      reactions: {
        specific: newGoalPool(SNAPE[0], "specific"),
        vague: newGoalPool(SNAPE[0], "vague"),
        big: newGoalPool(SNAPE[0], "big"),
      },
      splitting: newGoalPool(SNAPE[0], "splitting"),
    });
    expect(content.companions.find((row) => row.id === "snape")?.goalLines).toEqual({
      splitQuestion: newCompanionGoalLine("snape", "split_question"),
    });
    const lines = goalLinesFor(dialogueSource(content, SNAPE[0], "snape"));
    expect(lines.opening).toBe(`Invented opening of ${SNAPE[0]}. What are you working on?`);
    expect(lines.reaction("vague", () => 0.99)).toBe(newGoalPool(SNAPE[0], "vague")[1]);
    expect(lines.splittingLine(() => 0)).toBe(newGoalPool(SNAPE[0], "splitting")[0]);
    expect(lines.splitQuestion).toBe(newCompanionGoalLine("snape", "split_question"));
    // Another story of his with nothing published shows no reaction (AC3).
    const other = goalLinesFor(dialogueSource(content, SNAPE[1], "snape"));
    expect(other.reaction("specific", () => 0)).toBe("");
    expect(other.splittingLine(() => 0)).toBe("");
    const history = await rows<{ kind: string; item_key: string; action: string }>(
      db,
      `select kind, item_key, action from publish_history
       where item_key in ('snp.${SNAPE[0]}.specific', 'chr.snp.split_question') order by id`,
    );
    expect(history).toEqual([
      { kind: "story_field", item_key: `snp.${SNAPE[0]}.specific`, action: "publish" },
      { kind: "companion_field", item_key: "chr.snp.split_question", action: "publish" },
    ]);
    const check = await lastRows<{ item: string; result: string }>(
      db,
      goalLines(snapeFolder, "--check"),
    );
    expect(check.find((row) => row.item === `snp.${SNAPE[0]}.specific`)?.result).toBe(
      "ok, published",
    );
  });

  it("test_550_ac5_a_rerun_keeps_editor_drafts_and_never_touches_published", async () => {
    const editorKey = `snp.${SNAPE[1]}.big`;
    const editorText = "Invented editor line one.\nInvented editor line two.";
    expect(
      await attempt(
        db,
        asAccount(ADMIN.id, `select save_content_field_draft('${editorKey}', $e$${editorText}$e$)`),
      ),
    ).toBe("ok");
    const changed = writeInventedGoalLines({
      companionId: "snape",
      storyIds: SNAPE,
      change: (lines) => {
        lines.stories[SNAPE[0]].splitting = ["Changed splitting line."];
        lines.stories[SNAPE[1]].reactions.big = ["Changed big line."];
        delete lines.stories[SNAPE[3]];
      },
    });
    const report = await dryRunReport(db, goalLines(changed, "--dry-run"));
    const count = (what: string) => report.find((row) => row.what === what)?.count;
    expect(count("kept: editor draft")).toBe(1);
    expect(count("published rows changed")).toBe(0);
    expect(count("lines phones read, changed")).toBe(0);
    expect(count("drafts removed")).toBe(4);
    expect(await attempt(db, goalLines(changed))).toBe("ok");
    const fields = await fieldsOf(db, "snape");
    const newest = (key: string) => fields.filter((row) => row.key === key).at(-1)!;
    // The published pool stays; the changed file text waits as a new draft above it.
    expect(newest(`snp.${SNAPE[0]}.splitting`)).toMatchObject({
      version: 2,
      body: "Changed splitting line.",
      published: false,
    });
    expect(
      (await appContent(db)).stories.find((row) => row.id === SNAPE[0])?.goalLines?.splitting,
    ).toEqual(newGoalPool(SNAPE[0], "splitting"));
    // The editor's draft is kept, not buried.
    expect(newest(editorKey).body).toBe(editorText);
    expect(fields.filter((row) => row.key.startsWith(`snp.${SNAPE[3]}.`))).toEqual([]);
  });

  it("test_550_ac5_the_undo_removes_only_the_imports_own_drafts", async () => {
    const before = await fieldsOf(db, "snape");
    const lastPublished = (key: string) =>
      Math.max(0, ...before.filter((r) => r.key === key && r.published_at).map((r) => r.version));
    const own = before.filter(
      (row) =>
        row.created_by === null &&
        !row.published &&
        !row.published_at &&
        row.version > lastPublished(row.key),
    );
    const report = await dryRunReport(db, goalLines(snapeFolder, "--undo", "--dry-run"));
    expect(report.find((row) => row.what === "drafts removed")?.count).toBe(own.length);
    expect(await fieldsOf(db, "snape")).toEqual(before);
    expect(await attempt(db, goalLines(snapeFolder, "--undo"))).toBe("ok");
    const after = await fieldsOf(db, "snape");
    expect(after).toEqual(before.filter((row) => !own.includes(row)));
    // The Companion's own drafts went too; the published lines and the editor's draft stay.
    expect(after.some((row) => row.key === "chr.snp.not_sure")).toBe(false);
    expect(after.some((row) => row.key === "chr.snp.split_question" && row.published)).toBe(true);
    expect(after.some((row) => row.created_by === ADMIN.id && !row.published)).toBe(true);
  });

  it("test_550_ac5_a_story_that_is_not_his_a_bad_file_or_a_missing_migration_stops_the_import", async () => {
    const wrong = writeInventedGoalLines({ companionId: "snape", storyIds: ["trinity"] });
    expect(await attempt(db, goalLines(wrong))).toMatch(/not one of this Companion's stories/);
    expect(await attempt(db, goalLines(wrong, "--undo"))).toMatch(
      /not one of this Companion's stories/,
    );
    const bad = writeInventedGoalLines({
      storyIds: ["trinity"],
      change: (lines) => {
        lines.companion.plan_intro = " ";
        lines.stories.trinity.reactions.vague = ["Is this a question?"];
        lines.stories.trinity.splitting = [];
      },
    });
    const refused = spawnSync(process.execPath, [importScript, bad, "--goal-lines"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toBe("");
    expect(refused.stderr).toContain("companion.plan_intro is empty");
    expect(refused.stderr).toContain("trinity: reactions.vague line 1 is a question");
    expect(refused.stderr).toContain("trinity: splitting is not a list of lines");
    // Before the migration is applied, the guard stops the script before any write.
    const premigration = `begin; alter table public.stories drop column goal_splitting cascade;\n${goalLines(
      snapeFolder,
    ).replace(/^begin;$/m, "")}`;
    expect(await attempt(db, premigration)).toMatch(
      /apply 20261215000000_goal_lines\.sql first; nothing was written/,
    );
    expect(
      await attempt(
        db,
        `begin; alter table public.companions drop column goal_plan_intro cascade;\n${goalLines(
          snapeFolder,
          "--undo",
        ).replace(/^begin;$/m, "")}`,
      ),
    ).toMatch(/apply 20261215000000_goal_lines\.sql first; nothing was removed/);
    // Never inside the repository.
    const inside = spawnSync(process.execPath, [importScript, root, "--goal-lines"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(inside.status).toBe(1);
    expect(inside.stdout).toBe("");
  });
});

describe("#550 AC1 Oppenheimer's own story lines", () => {
  it("test_550_ac1_oppenheimer_on_bohr_difficulties_shows_that_storys_published_lines", async () => {
    const before = await appContent(db);
    const folder = writeInventedGoalLines({ storyIds: OPPENHEIMER });
    expect(await attempt(db, goalLines(folder))).toBe("ok");
    // Imported as drafts: phones read exactly what they read before.
    expect(await appContent(db)).toEqual(before);
    for (const field of ["specific", "vague", "big", "splitting"]) {
      expect(await publish(db, `opp.bohr-difficulties.${field}`)).toBe("ok");
    }
    const content = await appContent(db);
    const lines = goalLinesFor(dialogueSource(content, "bohr-difficulties", "oppenheimer"));
    const story = content.stories.find((row) => row.id === "bohr-difficulties")!;
    expect(lines.opening).toBe(story.opening.trim());
    expect(lines.reaction("big", () => 0)).toBe(newGoalPool("bohr-difficulties", "big")[0]);
    expect(lines.splittingLine(() => 0.99)).toBe(newGoalPool("bohr-difficulties", "splitting")[1]);
    // site-search has only drafts: nothing of it shows.
    const other = goalLinesFor(dialogueSource(content, "site-search", "oppenheimer"));
    expect(other.reaction("big", () => 0)).toBe("");
  });
});

describe("#550 the migration's undo", () => {
  it("test_550_the_undo_in_the_header_leaves_story_reads_and_field_saves_working", async () => {
    const fresh = await storyDatabase();
    const folder = writeInventedGoalLines({ storyIds: OPPENHEIMER });
    expect(await attempt(fresh, goalLines(folder))).toBe("ok");
    expect(await publish(fresh, "opp.trinity.specific").catch(() => "")).not.toBe("ok");
    expect(await publish(fresh, "opp.bohr-difficulties.specific")).toBe("ok");
    expect(await publish(fresh, "chr.opp.not_sure")).toBe("ok");
    // The undo exactly as the header prints it, without the comment marks.
    const header = readFileSync(
      path.join(root, "supabase", "migrations", "20261215000000_goal_lines.sql"),
      "utf8",
    ).split("\n");
    const start = header.indexOf("--   begin;");
    const end = header.indexOf("--   commit;");
    expect(start).toBeGreaterThan(0);
    const undo = header
      .slice(start, end + 1)
      .map((line) => line.replace(/^-- {0,3}/, ""))
      .join("\n");
    expect(await attempt(fresh, undo)).toBe("ok");
    const content = parseStoryContent(
      (await rows<{ doc: unknown }>(fresh, `select get_story_content('${READER_KEY}') as doc`))[0]
        .doc,
    );
    expect(content.stories.length).toBeGreaterThan(0);
    expect(content.stories.every((story) => story.goalLines === undefined)).toBe(true);
    expect(content.companions.every((companion) => companion.goalLines === undefined)).toBe(true);
    expect(
      await rows(
        fresh,
        `select count(*)::int as n from content_fields where field in (${NEW_FIELDS.map((f) => `'${f}'`).join(", ")})`,
      ),
    ).toEqual([{ n: 0 }]);
    expect(
      await rows(
        fresh,
        "select count(*)::int as n from publish_history where item_key ~ '\\.(specific|not_sure)$'",
      ),
    ).toEqual([{ n: 0 }]);
    // Saving any other field still works, and the closing lines are untouched.
    for (const sql of [
      "select save_content_field_draft('opp.trinity.title', 'Invented title')",
      "select save_content_field_draft('opp.trinity.closing', 'Invented closing line.')",
      "select save_content_field_draft('chr.opp.who', 'Invented who line.')",
    ]) {
      expect(await attempt(fresh, asAccount(ADMIN.id, sql))).toBe("ok");
    }
  }, 120_000);
});
