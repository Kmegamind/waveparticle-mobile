import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  newCarryLine,
  newClosingLine,
  writeInventedClosingLines,
} from "../e2e/support/invented-card-export.mjs";
import { parseStoryContent } from "@/lib/content/parse";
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

// #527: the made-ahead closing line and carry line of each story, imported as drafts
// (scripts/content/import-drafts.mjs --closing-lines), published in the admin with Publish history
// (content_fields, migration 20261212000000), and read by END through get_story_content. Run END
// TO END in an in-memory Postgres with every migration (PGlite), with INVENTED lines and stories,
// never a text of the owner's export.

const root = path.join(import.meta.dirname, "..");
const importScript = path.join(root, "scripts", "content", "import-drafts.mjs");
const closing = (folder: string, ...mode: string[]) =>
  execFileSync(process.execPath, [importScript, folder, "--closing-lines", ...mode], {
    cwd: root,
    encoding: "utf8",
  });

/** Twelve invented stories of Snape (code snp), as after his draft import (#502). */
const SNAPE = Array.from({ length: 12 }, (_, at) => `inv-snape-${at + 1}`);
const OPPENHEIMER = ["bohr-difficulties", "trinity"];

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
     where companion_id = '${companion}' and field in ('closing', 'carry') order by key, version`,
  );
/** What the app reads (get_story_content with the server's reader key), as the app parses it. */
const appContent = async (db: PGlite) =>
  parseStoryContent(
    (await rows<{ doc: unknown }>(db, `select get_story_content('${READER_KEY}') as doc`))[0].doc,
  );
const closingOf = async (db: PGlite, story: string) =>
  (await appContent(db)).stories.find((row) => row.id === story)?.closingLine;

let db: PGlite;
let snapeFolder: string;

beforeAll(async () => {
  db = await storyDatabase();
  // Snape's stories as the #502 draft import leaves them (only the columns the admin lists).
  const values = SNAPE.map(
    (id, at) =>
      `('${id}', 'snape', ${at + 1}, 'Invented title ${at + 1}', 'Invented period', '', '', '')`,
  ).join(", ");
  const inputs = SNAPE.map(
    (id) => `('${id}', '[]'::json, '[]'::json, '[]'::json, '{}'::json)`,
  ).join(", ");
  await db.exec(`insert into stories (id, companion_id, sequence, title, period, goal_short, who, opening) values ${values};
insert into story_inputs (story_id, facts, forbidden_terms, key_moments, stage_zero) values ${inputs};`);
  snapeFolder = writeInventedClosingLines({ companionId: "snape", storyIds: SNAPE });
}, 120_000);

describe("#527 AC1 the closing lines and carry lines import as drafts", () => {
  it("test_527_ac1_the_dry_run_reports_24_drafts_and_changes_nothing", async () => {
    const report = await dryRunReport(db, closing(snapeFolder, "--dry-run"));
    const count = (what: string) => report.find((row) => row.what === what)?.count;
    expect(count("stories in the file")).toBe(12);
    expect(count("lines in the file")).toBe(24);
    expect(count("drafts added")).toBe(24);
    expect(count("drafts removed")).toBe(0);
    expect(count("published rows changed")).toBe(0);
    expect(count("lines phones read, changed")).toBe(0);
    expect(count("kept: editor draft")).toBe(0);
    expect(await fieldsOf(db, "snape")).toEqual([]);
  });

  it("test_527_ac1_the_run_stores_each_line_as_an_unpublished_draft_and_phones_see_none", async () => {
    expect(await attempt(db, closing(snapeFolder))).toBe("ok");
    const fields = await fieldsOf(db, "snape");
    expect(fields).toHaveLength(24);
    expect(
      fields.every((row) => row.version === 1 && !row.published && row.created_by === null),
    ).toBe(true);
    expect(fields.find((row) => row.key === `snp.${SNAPE[0]}.closing`)?.body).toBe(
      newClosingLine(SNAPE[0]),
    );
    expect(fields.find((row) => row.key === `snp.${SNAPE[0]}.carry`)?.body).toBe(
      newCarryLine(SNAPE[0]),
    );
    expect(await closingOf(db, SNAPE[0])).toBeUndefined();
    const check = await lastRows<{ item: string; result: string }>(
      db,
      closing(snapeFolder, "--check"),
    );
    expect(check).toHaveLength(24);
    expect(check.every((row) => row.result === "ok, draft")).toBe(true);
    // Running it twice changes nothing.
    const again = await dryRunReport(db, closing(snapeFolder, "--dry-run"));
    expect(again.find((row) => row.what === "drafts added")?.count).toBe(0);
    expect(again.find((row) => row.what === "drafts changed")?.count).toBe(0);
    expect(await attempt(db, closing(snapeFolder))).toBe("ok");
    expect(await fieldsOf(db, "snape")).toEqual(fields);
  });

  it("test_527_ac1_an_admin_edits_and_publishes_a_line_with_publish_history", async () => {
    const key = `snp.${SNAPE[0]}.closing`;
    const edited = "Invented line edited in the admin.";
    expect(
      await attempt(
        db,
        asAccount(ADMIN.id, `select save_content_field_draft('${key}', '${edited}')`),
      ),
    ).toBe("ok");
    expect(
      await attempt(db, asAccount(ADMIN.id, `select publish_content_field('${key}', 2)`)),
    ).toBe("ok");
    expect(await closingOf(db, SNAPE[0])).toBe(edited);
    // The carry line is stored and published the same way; since #544 (CARRY-ON-END) the app
    // reads it too.
    const carry = `snp.${SNAPE[0]}.carry`;
    expect(
      await attempt(db, asAccount(ADMIN.id, `select publish_content_field('${carry}', 1)`)),
    ).toBe("ok");
    expect(
      (
        await rows<{ carry_line: string }>(
          db,
          `select carry_line from stories where id = '${SNAPE[0]}'`,
        )
      )[0].carry_line,
    ).toBe(newCarryLine(SNAPE[0]));
    expect((await appContent(db)).stories.find((row) => row.id === SNAPE[0])?.carryLine).toBe(
      newCarryLine(SNAPE[0]),
    );
    const history = await rows<{ kind: string; item_key: string; version: number; action: string }>(
      db,
      `select kind, item_key, version, action from publish_history where item_key in ('${key}', '${carry}') order by id`,
    );
    expect(history).toEqual([
      { kind: "story_field", item_key: key, version: 2, action: "publish" },
      { kind: "story_field", item_key: carry, version: 1, action: "publish" },
    ]);
    // Version 1 (the import's draft) was never published, so Roll back to it is refused, as for
    // every field.
    expect(
      await attempt(db, asAccount(ADMIN.id, `select roll_back_content_field('${key}', 1)`)),
    ).toMatch(/published before/);
  });

  it("test_527_ac1_a_rerun_keeps_editor_drafts_rewrites_its_own_and_never_touches_published", async () => {
    const editorKey = `snp.${SNAPE[1]}.closing`;
    const editorText = "Invented editor draft.";
    expect(
      await attempt(
        db,
        asAccount(ADMIN.id, `select save_content_field_draft('${editorKey}', '${editorText}')`),
      ),
    ).toBe("ok");
    const changed = writeInventedClosingLines({
      companionId: "snape",
      storyIds: SNAPE,
      change: (lines) => {
        for (const id of SNAPE.slice(0, 3)) lines[id].closing_line = `Changed closing of ${id}.`;
        lines[SNAPE[2]].carry_line = `Changed carry of ${SNAPE[2]}.`;
        delete lines[SNAPE[11]];
      },
    });
    const report = await dryRunReport(db, closing(changed, "--dry-run"));
    const count = (what: string) => report.find((row) => row.what === what)?.count;
    expect(count("kept: editor draft")).toBe(1);
    expect(count("published rows changed")).toBe(0);
    expect(count("lines phones read, changed")).toBe(0);
    expect(count("drafts removed")).toBe(2);
    expect(await attempt(db, closing(changed))).toBe("ok");
    const fields = await fieldsOf(db, "snape");
    const newest = (key: string) => fields.filter((row) => row.key === key).at(-1)!;
    // The published line stays; the changed file text waits as a new draft above it.
    expect(await closingOf(db, SNAPE[0])).toBe("Invented line edited in the admin.");
    expect(newest(`snp.${SNAPE[0]}.closing`)).toMatchObject({
      version: 3,
      body: `Changed closing of ${SNAPE[0]}.`,
      published: false,
    });
    // The editor's draft is kept, not buried.
    expect(newest(editorKey).body).toBe(editorText);
    // Its own draft is rewritten in place (still version 1).
    expect(newest(`snp.${SNAPE[2]}.closing`)).toMatchObject({
      version: 1,
      body: `Changed closing of ${SNAPE[2]}.`,
    });
    // The story the file no longer has loses the import's drafts.
    expect(fields.filter((row) => row.key.startsWith(`snp.${SNAPE[11]}.`))).toEqual([]);
    const check = await lastRows<{ item: string; result: string }>(db, closing(changed, "--check"));
    expect(check.find((row) => row.item === editorKey)?.result).toBe("kept: editor draft");
    expect(check.filter((row) => !row.result.startsWith("ok") && row.item !== editorKey)).toEqual(
      [],
    );
  });

  it("test_527_ac1_the_undo_removes_only_the_imports_own_drafts", async () => {
    const before = await fieldsOf(db, "snape");
    const report = await dryRunReport(db, closing(snapeFolder, "--undo", "--dry-run"));
    // The import's own drafts: no editor, never published, above the key's last published version
    // (a version below a published one is history and stays).
    const lastPublished = (key: string) =>
      Math.max(0, ...before.filter((r) => r.key === key && r.published_at).map((r) => r.version));
    const own = before.filter(
      (row) =>
        row.created_by === null &&
        !row.published &&
        !row.published_at &&
        row.version > lastPublished(row.key),
    );
    expect(
      before.some((row) => row.created_by === null && row.version < lastPublished(row.key)),
    ).toBe(true);
    expect(report.find((row) => row.what === "drafts removed")?.count).toBe(own.length);
    expect(await fieldsOf(db, "snape")).toEqual(before);
    expect(await attempt(db, closing(snapeFolder, "--undo"))).toBe("ok");
    const after = await fieldsOf(db, "snape");
    expect(after).toEqual(before.filter((row) => !own.includes(row)));
    // The published lines and the editor's drafts stay.
    expect(after.some((row) => row.published)).toBe(true);
    expect(after.some((row) => row.created_by === ADMIN.id && !row.published)).toBe(true);
    expect(await closingOf(db, SNAPE[0])).toBe("Invented line edited in the admin.");
  });

  it("test_527_ac1_a_story_that_is_not_his_or_a_missing_migration_stops_the_import", async () => {
    const wrong = writeInventedClosingLines({ companionId: "snape", storyIds: ["trinity"] });
    expect(await attempt(db, closing(wrong))).toMatch(/not one of this Companion's stories/);
    expect(await attempt(db, closing(wrong, "--undo"))).toMatch(
      /not one of this Companion's stories/,
    );
    const empty = writeInventedClosingLines({
      storyIds: ["trinity"],
      change: (lines) => {
        lines.trinity.carry_line = " ";
      },
    });
    const refused = spawnSync(process.execPath, [importScript, empty, "--closing-lines"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toBe("");
    expect(refused.stderr).toContain("trinity: carry_line is empty");
    // Before the migration is applied, the guard stops the script before any write.
    const premigration = `begin; alter table public.stories drop column closing_line;\n${closing(
      snapeFolder,
    ).replace(/^begin;$/m, "")}`;
    expect(await attempt(db, premigration)).toMatch(
      /apply 20261212000000_story_closing_lines\.sql first; nothing was written/,
    );
    expect(await closingOf(db, SNAPE[0])).toBe("Invented line edited in the admin.");
    // Never inside the repository.
    const inside = spawnSync(process.execPath, [importScript, root, "--closing-lines"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(inside.status).toBe(1);
    expect(inside.stdout).toBe("");
  });
});

describe("#527 AC2 AC3 what phones read", () => {
  it("test_527_ac3_oppenheimer_reads_as_today_until_his_lines_are_published", async () => {
    const before = await appContent(db);
    expect(
      before.stories.filter((s) => s.companionId === "oppenheimer").every((s) => !s.closingLine),
    ).toBe(true);
    const folder = writeInventedClosingLines({ storyIds: OPPENHEIMER });
    expect(await attempt(db, closing(folder))).toBe("ok");
    // Imported as drafts: phones read exactly what they read before.
    expect(await appContent(db)).toEqual(before);
    expect(
      await attempt(
        db,
        asAccount(ADMIN.id, "select publish_content_field('opp.trinity.closing', 1)"),
      ),
    ).toBe("ok");
    expect(await closingOf(db, "trinity")).toBe(newClosingLine("trinity"));
    expect(await closingOf(db, "bohr-difficulties")).toBeUndefined();
  });
});

describe("#527 review M4 the migration's undo", () => {
  it("test_527_m4_the_undo_in_the_header_leaves_story_reads_and_field_saves_working", async () => {
    const fresh = await storyDatabase();
    const folder = writeInventedClosingLines({ storyIds: OPPENHEIMER });
    expect(await attempt(fresh, closing(folder))).toBe("ok");
    expect(
      await attempt(
        fresh,
        asAccount(ADMIN.id, "select publish_content_field('opp.trinity.closing', 1)"),
      ),
    ).toBe("ok");
    // The undo exactly as the header prints it, without the comment marks.
    const header = readFileSync(
      path.join(root, "supabase", "migrations", "20261212000000_story_closing_lines.sql"),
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
    expect(content.stories.every((story) => story.closingLine === undefined)).toBe(true);
    expect(
      await rows(
        fresh,
        "select count(*)::int as n from content_fields where field in ('closing', 'carry')",
      ),
    ).toEqual([{ n: 0 }]);
    // Saving any other story field still works.
    expect(
      await attempt(
        fresh,
        asAccount(
          ADMIN.id,
          "select save_content_field_draft('opp.trinity.title', 'Invented title')",
        ),
      ),
    ).toBe("ok");
  }, 120_000);
});
