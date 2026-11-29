import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseStoryContent } from "@/lib/content/parse";
import type { StoryContent } from "@/lib/content/types";
import { homeView } from "@/lib/home/home-view";
import type { ClosingLineInput, ModelGateway } from "@/lib/model-gateway";
import { createMemoryProgressStore, type ProgressSession } from "@/lib/progress/account-progress";
import { finishAccountRun } from "@/lib/summary/finish-run";
import { createMemoryRunWriter, type RunWriter } from "@/lib/summary/run-writer";
import { seedContent } from "./support/seed-content";
import {
  ADMIN,
  READER_KEY,
  asAccount,
  attempt,
  rows,
  storyDatabase,
} from "./support/story-database";

// #544 (CARRY-ON-END): END shows the story's published carry line with its published closing
// line. A story without a published carry line shows none, with no model call. Invented text.

const USER = "user-544";
const SESSION = "6a1b8d3f-9e2c-4d4b-8f30-2b3c4d5e6f70";
const NOW = "2026-11-29T12:00:00.000Z";
const STORY = "bohr-difficulties";
const CLOSING = "Invented made-ahead closing line: I close the notebook.";
const CARRY = "Invented carry line: I still owe him an answer.";
const root = path.join(import.meta.dirname, "..");

const live = { source: "generated", closingLine: "Invented live line.", carryLine: "Live carry." };

function gatewayWith(result: unknown) {
  const writeClosingLine = vi.fn<(input: ClosingLineInput) => Promise<unknown>>(async () => result);
  return { gateway: { writeClosingLine } as unknown as ModelGateway, writeClosingLine };
}

function session(): ProgressSession {
  return {
    id: SESSION,
    goalId: "g1",
    companionId: "oppenheimer",
    storyId: STORY,
    state: "completed",
    backgroundCard: null,
    backgroundCardSource: null,
    mergedKeyMoments: [],
    closingLine: null,
    steps: [{ id: "ss0", stepId: "s0", position: 0, openedAt: NOW, doneAt: NOW }],
    lines: [],
  };
}

async function setUp(content: StoryContent, gateway: ModelGateway | null) {
  const store = createMemoryProgressStore();
  await store.write(USER, {
    userId: USER,
    goals: [
      {
        id: "g1",
        title: "Goal",
        text: "Goal",
        status: "done",
        steps: [{ id: "s0", position: 0, title: "Step", description: null, minutes: 10 }],
      },
    ],
    sessions: [session()],
  });
  const deps = {
    userId: USER,
    store,
    writer: createMemoryRunWriter(store, USER),
    gateway,
    wait: async () => undefined,
    nowIso: NOW,
    loadContent: async () => content,
  };
  return { store, deps };
}

const withLines = (closing: string | null, carry: string | null | undefined): StoryContent => {
  const seed = seedContent();
  return {
    ...seed,
    stories: seed.stories.map((story) =>
      story.id === STORY ? { ...story, closingLine: closing, carryLine: carry } : story,
    ),
  };
};

describe("#544 AC1 a story with a published carry line shows it on END", () => {
  it("test_544_ac1_the_published_carry_line_is_shown_and_stored_with_no_model_call", async () => {
    const { gateway, writeClosingLine } = gatewayWith(live);
    const { store, deps } = await setUp(withLines(CLOSING, CARRY), gateway);
    const shown = { closingLine: CLOSING, carryLine: CARRY, next: "tolman-lecture" };
    expect(await finishAccountRun({ sessionId: SESSION }, deps)).toEqual({ status: "ok", shown });
    expect(writeClosingLine).not.toHaveBeenCalled();
    const saved = (await store.read(USER, USER)).sessions[0];
    expect(saved.closingLine).toBe(CLOSING);
    // Stored as the session's carried line, as a live one is, but marked as written ahead.
    expect(saved.lines.filter((line) => line.kind === "closing")).toEqual([
      expect.objectContaining({ kind: "closing", source: "authored", text: CARRY, seq: 0 }),
    ]);
    // A reload shows both stored lines again.
    expect(await finishAccountRun({ sessionId: SESSION }, deps)).toEqual({ status: "ok", shown });
  });

  it("test_544_ac1_it_needs_no_model_configured", async () => {
    const { deps } = await setUp(withLines(CLOSING, CARRY), null);
    expect(await finishAccountRun({ sessionId: SESSION }, deps)).toMatchObject({
      status: "ok",
      shown: { closingLine: CLOSING, carryLine: CARRY },
    });
  });

  it("test_544_ac1_a_second_tab_shows_both_lines_the_first_tab_stored", async () => {
    const { deps } = await setUp(withLines(CLOSING, CARRY), null);
    const [first, second] = await Promise.all([
      finishAccountRun({ sessionId: SESSION }, deps),
      finishAccountRun({ sessionId: SESSION }, deps),
    ]);
    for (const outcome of [first, second]) {
      expect(outcome).toMatchObject({
        status: "ok",
        shown: { closingLine: CLOSING, carryLine: CARRY },
      });
    }
  });

  it("test_544_ac1_a_failed_write_of_the_carry_line_fails_the_finish", async () => {
    const { store, deps } = await setUp(withLines(CLOSING, CARRY), null);
    const memory = createMemoryRunWriter(store, USER);
    const writer: RunWriter = {
      claimClosingLine: memory.claimClosingLine,
      insertClosingLine: async () => {
        throw new Error("Invented write failure.");
      },
    };
    expect(await finishAccountRun({ sessionId: SESSION }, { ...deps, writer })).toEqual({
      status: "failed",
    });
  });

  it("test_544_ac1_home_then_shows_the_published_carry_line_as_the_carried_line", async () => {
    const content = withLines(CLOSING, CARRY);
    const { store, deps } = await setUp(content, null);
    await finishAccountRun({ sessionId: SESSION }, deps);
    const view = homeView(await store.read(USER, USER), content.companions);
    if (view.kind !== "none") throw new Error(view.kind);
    expect(view.carriedLine).toBe(CARRY);
  });

  it("test_544_ac1_a_carry_line_without_a_published_closing_line_keeps_the_live_call", async () => {
    const { gateway, writeClosingLine } = gatewayWith(live);
    const { deps } = await setUp(withLines(null, CARRY), gateway);
    expect(await finishAccountRun({ sessionId: SESSION }, deps)).toMatchObject({
      status: "ok",
      shown: { closingLine: live.closingLine, carryLine: live.carryLine },
    });
    expect(writeClosingLine).toHaveBeenCalledTimes(1);
  });
});

describe("#544 AC2 a story without a published carry line shows none and no error", () => {
  it("test_544_ac2_no_carry_line_no_model_call_and_no_carried_row", async () => {
    for (const carry of [null, undefined, "", "   "]) {
      const { gateway, writeClosingLine } = gatewayWith(live);
      const { store, deps } = await setUp(withLines(CLOSING, carry), gateway);
      expect(await finishAccountRun({ sessionId: SESSION }, deps)).toEqual({
        status: "ok",
        shown: { closingLine: CLOSING, carryLine: "", next: "tolman-lecture" },
      });
      expect(writeClosingLine).not.toHaveBeenCalled();
      const saved = (await store.read(USER, USER)).sessions[0];
      expect(saved.lines.filter((line) => line.kind === "closing")).toEqual([]);
    }
  });

  const document = (carry: unknown) => {
    const seed = seedContent();
    const story = seed.stories[0];
    return {
      companions: seed.companions.map((c) => ({
        id: c.id,
        position: 1,
        name: c.name,
        short_name: c.shortName,
        tags: c.tags,
        line: c.line,
        portrait: c.portrait,
        enter_href: c.enterHref,
      })),
      stories: [
        {
          id: story.id,
          companion_id: story.companionId,
          sequence: story.sequence,
          title: story.title,
          period: story.period,
          goal_short: story.goalShort,
          who: story.who,
          opening: story.opening,
          closing_line: CLOSING,
          ...(carry === "absent" ? {} : { carry_line: carry }),
          inputs: {
            goal: story.inputs.goal,
            facts: story.inputs.facts,
            forbidden_terms: story.inputs.forbiddenTerms,
            key_moments: story.inputs.keySlices,
            stage_zero: story.inputs.stageZero,
          },
        },
      ],
    };
  };

  it("test_544_ac2_the_content_read_takes_a_published_line_and_reads_empty_or_missing_as_none", () => {
    expect(parseStoryContent(document(` ${CARRY} `)).stories[0].carryLine).toBe(CARRY);
    expect(parseStoryContent(document("")).stories[0].carryLine).toBeUndefined();
    expect(parseStoryContent(document(null)).stories[0].carryLine).toBeUndefined();
    // Before migration 20261214000000 the document has no carry_line: the read still works and
    // the closing line is still read.
    const before = parseStoryContent(document("absent")).stories[0];
    expect(before.carryLine).toBeUndefined();
    expect(before.closingLine).toBe(CLOSING);
    expect(() => parseStoryContent(document(12))).toThrow(/carry_line/);
  });
});

describe("#544 the migration", () => {
  const migrations = path.join(root, "supabase", "migrations");
  const file = "20261214000000_story_carry_line_on_end.sql";
  const sql = readFileSync(path.join(migrations, file), "utf8");
  const body = (text: string) => {
    const start = text.lastIndexOf("create or replace function public.get_story_content");
    return text.slice(start, text.indexOf("$$;", start) + 3);
  };

  it("test_544_ac1_get_story_content_returns_the_carry_line", () => {
    expect(body(sql)).toContain("'closing_line', s.closing_line, 'carry_line', s.carry_line,");
    expect(sql).toMatch(
      /grant execute on function public\.get_story_content\(text\) to anon, authenticated;\s*$/,
    );
  });

  it("test_544_the_undo_restores_the_definition_of_20261212000000_exactly", () => {
    const previous = readFileSync(
      path.join(migrations, "20261212000000_story_closing_lines.sql"),
      "utf8",
    );
    const lines = sql.split("\n");
    const undo = lines
      .slice(lines.indexOf("--   begin;"), lines.indexOf("--   commit;") + 1)
      .map((line) => line.replace(/^-- {0,3}/, ""))
      .join("\n");
    expect(body(undo)).toBe(body(previous));
    expect(undo).toContain(
      "grant execute on function public.get_story_content(text) to anon, authenticated;",
    );
  });
});

describe("#544 the migration in a database with every migration", () => {
  it("test_544_ac1_a_published_carry_line_is_read_and_the_undo_leaves_the_read_working", async () => {
    const db = await storyDatabase();
    const read = async () =>
      parseStoryContent(
        (await rows<{ doc: unknown }>(db, `select get_story_content('${READER_KEY}') as doc`))[0]
          .doc,
      ).stories.find((story) => story.id === "trinity");
    // AC2: nothing published yet, nothing read.
    expect((await read())?.carryLine).toBeUndefined();
    for (const [key, text] of [
      ["opp.trinity.closing", CLOSING],
      ["opp.trinity.carry", CARRY],
    ]) {
      expect(
        await attempt(
          db,
          asAccount(ADMIN.id, `select save_content_field_draft('${key}', '${text}')`),
        ),
      ).toBe("ok");
      expect(
        await attempt(db, asAccount(ADMIN.id, `select publish_content_field('${key}', 1)`)),
      ).toBe("ok");
    }
    expect(await read()).toMatchObject({ closingLine: CLOSING, carryLine: CARRY });

    const lines = readFileSync(
      path.join(root, "supabase", "migrations", "20261214000000_story_carry_line_on_end.sql"),
      "utf8",
    ).split("\n");
    const undo = lines
      .slice(lines.indexOf("--   begin;"), lines.indexOf("--   commit;") + 1)
      .map((line) => line.replace(/^-- {0,3}/, ""))
      .join("\n");
    expect(await attempt(db, undo)).toBe("ok");
    // As before the migration: the closing line is still read, the carry line no longer.
    const after = await read();
    expect(after?.closingLine).toBe(CLOSING);
    expect(after?.carryLine).toBeUndefined();
    // The anonymous reader can still call it.
    expect(
      await rows(
        db,
        "select has_function_privilege('anon', 'public.get_story_content(text)', 'execute') as ok",
      ),
    ).toEqual([{ ok: true }]);
  }, 120_000);
});
