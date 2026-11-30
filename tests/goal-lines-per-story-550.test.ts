import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_COMPANION_ID } from "@/lib/content/companions";
import { contentForViewer } from "@/lib/content/companion-access";
import { parseStoryContent } from "@/lib/content/parse";
import type { Story, StoryContent, StoryGoalLines } from "@/lib/content/types";
import { companionPage, storyFields } from "@/lib/content-fields/pages";
import { fieldProblems, parseFieldKey } from "@/lib/content-fields/fields";
import { readCompanionsData } from "@/lib/content-fields/reader";
import { historyItemName } from "@/lib/admin/history-names";
import { dialogueSource, dialogueStories } from "@/lib/goal-dialogue/lines";
import {
  NEUTRAL_LINES,
  NEUTRAL_OPENING,
  TIME_QUESTION,
  goalLinesFor,
  timeQuestionSlip,
} from "@/lib/prototype/goal-lines";
import { guestStartStoryId } from "@/lib/prototype/guest-start";
import { storyForNewSession } from "@/lib/summary/life-path";
import { seedContent, seedDocument } from "./support/seed-content";

// #550 (GOAL-LINES-PER-STORY): every Companion's goal-dialogue lines come from his stories and
// from him, published like other content; no Companion's line lives in code. Every line here is
// INVENTED; the story ids are real so the default Companion's own story order is used.

const root = path.join(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

/** The chapter-8 lines that lived in src/lib/prototype/goal-lines.ts before #550. */
const REMOVED_LINES = [
  "Jemez",
  "McMillan",
  "Dudley",
  "canyon",
  "That has a clear edge to it.",
  "That is a shape I can hold in my head.",
  "The edges of that are still soft to me.",
  "That is a whole country, not a single site.",
  "That is more ground than one ride can cover.",
  "Long enough to start, short enough to keep.",
  "Do you want it cut fine",
  "Argue with it now, in ink",
  "Here is how I would cut it.",
  "lends me a pencil",
  "What is the work in front of you?",
  "What is on your table?",
  "What are you setting out to do?",
  "What would you like to get done?",
];

const pools = (id: string): StoryGoalLines => ({
  reactions: {
    specific: [`Invented specific reaction of ${id}.`, `Invented second specific of ${id}.`],
    vague: [`Invented vague reaction of ${id}.`, `Invented second vague of ${id}.`],
    big: [`Invented big reaction of ${id}.`, `Invented second big of ${id}.`],
  },
  splitting: [`Invented splitting line of ${id}.`, `Invented second splitting of ${id}.`],
});

/** The seed content with invented published lines on some stories and Companions. */
function withLines(
  base: StoryContent,
  stories: Record<string, StoryGoalLines>,
  companions: Record<string, StoryContent["companions"][number]["goalLines"]> = {},
): StoryContent {
  return {
    companions: base.companions.map((c) =>
      companions[c.id] ? { ...c, goalLines: companions[c.id] } : c,
    ),
    stories: base.stories.map((s) => (stories[s.id] ? { ...s, goalLines: stories[s.id] } : s)),
  };
}

const seed = seedContent();
const noProgress = { userId: "u1", goals: [], sessions: [] };

describe("#550 AC1 Oppenheimer on bohr-difficulties", () => {
  it("test_550_ac1_the_default_companion_resolves_his_current_storys_lines", () => {
    const content = withLines(seed, {
      "bohr-difficulties": pools("bohr-difficulties"),
      "site-search": pools("site-search"),
    });
    // A new user's current story is the first one: bohr-difficulties (from the data, not code).
    const storyId = storyForNewSession(content, noProgress, DEFAULT_COMPANION_ID);
    expect(storyId).toBe("bohr-difficulties");
    const lines = goalLinesFor(dialogueSource(content, storyId, DEFAULT_COMPANION_ID));
    const story = content.stories.find((s) => s.id === "bohr-difficulties")!;
    expect(lines.opening).toBe(story.opening.trim());
    expect(lines.reaction("specific", () => 0)).toBe(
      "Invented specific reaction of bohr-difficulties.",
    );
    expect(lines.reaction("big", () => 0.99)).toBe("Invented second big of bohr-difficulties.");
    expect(lines.splittingLine(() => 0)).toBe("Invented splitting line of bohr-difficulties.");
    for (const shape of ["specific", "vague", "big"] as const) {
      for (const random of [0, 0.5, 0.99]) {
        expect(lines.reaction(shape, () => random)).not.toMatch(/site-search/);
      }
    }
    const all = [
      lines.opening,
      lines.notSure,
      lines.splitQuestion,
      lines.planIntro,
      ...[0, 0.99].flatMap((r) => [
        lines.reaction("specific", () => r),
        lines.reaction("vague", () => r),
        lines.reaction("big", () => r),
        lines.splittingLine(() => r),
      ]),
    ].join("\n");
    for (const removed of REMOVED_LINES) expect(all).not.toContain(removed);
  });

  it("test_550_ac1_the_goal_page_resolves_the_story_for_the_default_companion_too", () => {
    const page = read("src/app/goal/page.tsx");
    expect(page).toContain("storyForNewSession(content, progress, DEFAULT_COMPANION_ID)");
    expect(page).toContain("dialogueSource(content, storyId, DEFAULT_COMPANION_ID)");
    expect(page).toMatch(/dialogue=\{dialogue\}/);
    // The default Companion keeps his default name and portrait: no voice for him.
    expect(page).toMatch(/return \{ voice: undefined, dialogue: dialogueSource/);
    // No story id is named in code.
    expect(page).not.toMatch(/bohr-difficulties|site-search/);
  });

  it("test_550_ac1_the_test_path_uses_the_guests_start_story_and_the_default_companions_lines", () => {
    const content = withLines(
      seed,
      { "bohr-difficulties": pools("bohr-difficulties") },
      { [DEFAULT_COMPANION_ID]: { planIntro: "Invented plan intro of the default Companion." } },
    );
    const stories = dialogueStories(content);
    const start = guestStartStoryId(content);
    const story = stories.find((s) => s.id === start)!;
    expect(story.goalLines).toEqual(pools("bohr-difficulties"));
    const page = read("src/app/try/goal/page.tsx");
    expect(page).toContain("companionGoalLines(content, DEFAULT_COMPANION_ID)");
    expect(page).toContain("stories={dialogueStories(content)}");
    expect(
      goalLinesFor({
        opening: story.opening,
        story: story.goalLines,
        companion: content.companions[0].goalLines,
      }).planIntro,
    ).toBe("Invented plan intro of the default Companion.");
  });
});

function invented(id: string, sequence: number): Story {
  return {
    id,
    companionId: "snape",
    sequence,
    title: `Invented story ${sequence}`,
    period: "Invented period",
    goalShort: "Invented goal.",
    who: "Invented who.",
    opening: "Invented opening. What are you working on?",
    inputs: {
      goal: "Invented goal.",
      facts: [{ id: `${id}-f1`, taskId: "invented_aim", text: "Invented fact." }],
      forbiddenTerms: [],
      keySlices: [],
      stageZero: {},
      scene: null,
    },
  };
}

describe("#550 AC2 Snape's own story lines", () => {
  it("test_550_ac2_snape_shows_his_storys_reactions_and_splitting_line_once_published", () => {
    const full: StoryContent = {
      companions: seed.companions,
      stories: [...seed.stories, invented("inv-one", 1), invented("inv-two", 2)],
    };
    const asAdmin = contentForViewer(full, "admin");
    // Drafts only: get_story_content returns '' and the story has no lines.
    const draftsOnly = goalLinesFor(dialogueSource(asAdmin, "inv-one", "snape"));
    expect(draftsOnly.reaction("vague", () => 0)).toBe("");
    expect(draftsOnly.splittingLine(() => 0)).toBe("");
    // Published.
    const published = withLines(
      asAdmin,
      { "inv-one": pools("inv-one") },
      { snape: { notSure: "Invented not sure of Snape." } },
    );
    const lines = goalLinesFor(dialogueSource(published, "inv-one", "snape"));
    expect(lines.opening).toBe("Invented opening. What are you working on?");
    expect(lines.reaction("vague", () => 0)).toBe("Invented vague reaction of inv-one.");
    expect(lines.splittingLine(() => 0.99)).toBe("Invented second splitting of inv-one.");
    expect(lines.notSure).toBe("Invented not sure of Snape.");
    expect(lines.splitQuestion).toBe(NEUTRAL_LINES.splitQuestion);
    // Another Companion's published lines never show for him.
    const oppenheimer = withLines(published, { "bohr-difficulties": pools("bohr-difficulties") });
    const other = goalLinesFor(dialogueSource(oppenheimer, "inv-two", "snape"));
    expect(other.reaction("specific", () => 0)).toBe("");
    // A story id of another Companion is not his story.
    expect(dialogueSource(oppenheimer, "bohr-difficulties", "snape").story).toBeNull();
  });
});

describe("#550 AC3 a story with no published lines", () => {
  it("test_550_ac3_no_reaction_no_splitting_slip_and_no_error", () => {
    const lines = goalLinesFor(dialogueSource(seed, "trinity", DEFAULT_COMPANION_ID));
    for (const shape of ["specific", "vague", "big"] as const) {
      expect(lines.reaction(shape, () => 0.5)).toBe("");
    }
    expect(lines.splittingLine()).toBe("");
    // The time question stands alone.
    expect(timeQuestionSlip(lines.reaction("specific"))).toBe(TIME_QUESTION);
    // The Companion has none published: the neutral app lines.
    expect(lines.notSure).toBe(NEUTRAL_LINES.notSure);
    expect(lines.splitQuestion).toBe(NEUTRAL_LINES.splitQuestion);
    expect(lines.planIntro).toBe(NEUTRAL_LINES.planIntro);
  });

  it("test_550_ac3_no_story_or_an_empty_opening_shows_the_neutral_question_never_not_written_yet", () => {
    expect(goalLinesFor(null).opening).toBe(NEUTRAL_OPENING);
    expect(goalLinesFor({ opening: "  " }).opening).toBe("What are you working on?");
    expect(goalLinesFor(dialogueSource(seed, null, "snape")).opening).toBe(NEUTRAL_OPENING);
    const dialogue = read("src/app/try/goal/goal-dialogue.tsx");
    expect(dialogue).not.toContain("Not written yet");
    expect(dialogue).not.toContain("NOT_WRITTEN_YET");
    // The time question no longer waits on a reaction.
    expect(dialogue).toContain(
      'const showTimeQuestion = timeAsked && (!understood || phase === "time");',
    );
  });

  it("test_550_neutral_lines_name_no_world_and_keep_thirty_minutes", () => {
    expect(NEUTRAL_LINES.notSure).toMatch(/thirty minutes/);
    expect(NEUTRAL_LINES.splitQuestion.match(/\?/g)).toHaveLength(1);
    for (const line of Object.values(NEUTRAL_LINES)) {
      expect(line).not.toMatch(/\d+\s+steps?\b/i);
      for (const removed of REMOVED_LINES) expect(line).not.toContain(removed);
      expect(line).not.toMatch(/\bI\b|\bmy\b|\bme\b/);
    }
  });
});

describe("#550 AC4 no Companion's line in src/", () => {
  /** Every file under src/, except the seed story data in src/content/**.json (story facts). */
  function sourceFiles(folder: string): string[] {
    return readdirSync(folder).flatMap((name) => {
      const full = path.join(folder, name);
      if (statSync(full).isDirectory()) return sourceFiles(full);
      return [full];
    });
  }

  it("test_550_ac4_the_chapter_8_dialogue_lines_are_gone_from_src", () => {
    // src/content/**/*.json is the seed story data (src/content/oppenheimer/stories.json holds the
    // facts of the site-search story, which name Jemez Springs): story content, not a dialogue
    // line, and imported into the database like every story. Every other file is checked.
    const files = sourceFiles(path.join(root, "src")).filter(
      (file) =>
        !(file.includes(`${path.sep}src${path.sep}content${path.sep}`) && file.endsWith(".json")),
    );
    expect(files.length).toBeGreaterThan(50);
    const found: string[] = [];
    for (const file of files) {
      if (!/\.(ts|tsx|js|mjs|css|json|md)$/.test(file)) continue;
      const text = readFileSync(file, "utf8");
      for (const line of REMOVED_LINES) {
        if (text.includes(line)) found.push(`${path.relative(root, file)}: ${line}`);
      }
    }
    expect(found).toEqual([]);
    expect(() => read("src/lib/prototype/opening-memory.ts")).toThrow();
  });
});

describe("#550 the app reads the published columns", () => {
  it("test_550_parse_reads_pools_line_by_line_and_absent_columns_as_none", () => {
    const document = seedDocument();
    const before = parseStoryContent(document);
    expect(before.stories.every((s) => s.goalLines === undefined)).toBe(true);
    expect(before.companions.every((c) => c.goalLines === undefined)).toBe(true);
    const after = parseStoryContent({
      ...document,
      companions: document.companions.map((c: Record<string, unknown>) => ({
        ...c,
        goal_not_sure: c.id === DEFAULT_COMPANION_ID ? " Invented not sure. " : "",
        goal_split_question: "",
        goal_plan_intro: "",
      })),
      stories: document.stories.map((s: Record<string, unknown>) => ({
        ...s,
        goal_specific: s.id === "bohr-difficulties" ? "Invented one.\n\n  Invented two.  \n" : "",
        goal_vague: "",
        goal_big: "",
        goal_splitting: "",
      })),
    });
    expect(after.stories.find((s) => s.id === "bohr-difficulties")?.goalLines).toEqual({
      reactions: { specific: ["Invented one.", "Invented two."], vague: [], big: [] },
      splitting: [],
    });
    expect(after.stories.find((s) => s.id === "trinity")?.goalLines).toBeUndefined();
    expect(after.companions.find((c) => c.id === DEFAULT_COMPANION_ID)?.goalLines).toEqual({
      notSure: "Invented not sure.",
    });
    expect(() =>
      parseStoryContent({
        ...document,
        stories: document.stories.map((s: Record<string, unknown>) => ({ ...s, goal_big: 3 })),
      }),
    ).toThrow(/goal_big is not text/);
  });
});

describe("#550 the admin fields", () => {
  const STORY = {
    id: "trinity",
    companion_id: "oppenheimer",
    sequence: 1,
    title: "T",
    period: "P",
    goal_short: "G",
    who: "W",
    opening: "O",
    path: "",
    closing_line: "",
    carry_line: "",
    goal_specific: "Invented one.\nInvented two.",
    goal_vague: "",
    goal_big: "",
    goal_splitting: "",
  };
  const COMPANION = {
    id: "oppenheimer",
    position: 1,
    name: "N",
    short_name: "S",
    tags: "T",
    line: "L",
    who: "W",
    key_code: "opp",
    mode: "historical",
    goal_not_sure: "Invented not sure.",
    goal_split_question: "",
    goal_plan_intro: "",
  };

  it("test_550_the_story_page_shows_the_four_pools_with_help", () => {
    const entries = storyFields("opp", STORY, [STORY], []);
    const labels = entries.map((e) => e.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        "Reaction: specific goal",
        "Reaction: vague goal",
        "Reaction: big goal",
        "Splitting lines",
      ]),
    );
    const specific = entries.find((e) => e.label === "Reaction: specific goal")!;
    expect(specific.view.key).toBe("opp.trinity.specific");
    expect(specific.view.shown).toBe("Invented one.\nInvented two.");
    expect(specific.help).toMatch(/One line per row/);
    expect(specific.limit).toBe(400);
    // Before the migration the four pools are left out, nothing else.
    const before = storyFields("opp", STORY, [STORY], [], true, false).map((e) => e.label);
    expect(before).not.toContain("Splitting lines");
    expect(before).toContain("Closing line");
  });

  it("test_550_the_companion_page_shows_his_three_lines", () => {
    const page = companionPage(COMPANION, [], []);
    expect(page.goalLines.map((e) => [e.label, e.view.key, e.limit])).toEqual([
      ["Goal dialogue: after Not sure", "chr.opp.not_sure", 200],
      ["Goal dialogue: split question", "chr.opp.split_question", 200],
      ["Goal dialogue: plan introduction", "chr.opp.plan_intro", 200],
    ]);
    expect(page.goalLines[0].view.shown).toBe("Invented not sure.");
    expect(companionPage(COMPANION, [], [], false).goalLines).toEqual([]);
    expect(read("src/app/admin/companions/[id]/profile-fields.tsx")).toContain(
      "[...page.profile, ...page.goalLines]",
    );
  });

  it("test_550_the_field_keys_and_checks", () => {
    expect(parseFieldKey("chr.opp.not_sure")).toEqual({
      item: "companion",
      code: "opp",
      field: "not_sure",
    });
    expect(parseFieldKey("opp.trinity.splitting")).toEqual({
      item: "story",
      code: "opp",
      storyId: "trinity",
      field: "splitting",
    });
    const pool = parseFieldKey("opp.trinity.vague")!;
    expect(fieldProblems(pool, "Invented one.\nInvented two.", { stories: [] })).toEqual([]);
    expect(fieldProblems(pool, "Invented one.\n\nInvented two.", { stories: [] })).toEqual([
      "Write one line per row, with no empty row.",
    ]);
    expect(fieldProblems(pool, "Is that a question?", { stories: [] })).toEqual([
      "A reaction is never a question. Remove the question mark.",
    ]);
    const line = parseFieldKey("chr.opp.plan_intro")!;
    expect(fieldProblems(line, "One.\nTwo.", { stories: [] })).toEqual(["Keep it to one line."]);
    expect(fieldProblems(line, "x".repeat(201), { stories: [] })).toEqual([
      "Keep it to 200 characters or fewer.",
    ]);
  });

  it("test_550_publish_history_names_the_new_fields", () => {
    const lookup = {
      companions: [{ id: "oppenheimer", key_code: "opp", name: "Oppenheimer" }],
      stories: [{ id: "trinity", companion_id: "oppenheimer", title: "Trinity" }],
      promptPurpose: {},
    };
    expect(historyItemName("companion_field", "chr.opp.split_question", lookup)).toBe(
      "Oppenheimer · Goal dialogue: split question",
    );
    expect(historyItemName("story_field", "opp.trinity.big", lookup)).toBe(
      "Trinity · Reaction: big goal",
    );
  });

  it("test_550_before_the_migration_the_admin_reads_without_the_goal_columns_and_warns_once", async () => {
    const selects: Record<string, string[]> = { companions: [], stories: [] };
    const from = (table: string) => ({
      select(columns: string) {
        selects[table]?.push(columns);
        const answer = () => {
          if (/\bgoal_(?!short)/.test(columns)) {
            return { data: null, error: { code: "42703", message: "column does not exist" } };
          }
          if (table === "companions") return { data: [COMPANION], error: null };
          if (table === "stories") return { data: [STORY], error: null };
          return { data: [], error: null };
        };
        const query = { eq: () => query, order: async () => answer() };
        return query;
      },
    });
    const log = vi.fn();
    const data = await readCompanionsData(
      { from } as unknown as SupabaseClient,
      "oppenheimer",
      log,
    );
    expect(data).toMatchObject({ ok: true, closingLines: true, goalLines: false });
    expect(selects.stories).toHaveLength(2);
    expect(selects.stories[1]).toContain("closing_line");
    expect(selects.stories[1]).not.toMatch(/\bgoal_(?!short)/);
    expect(selects.companions[1]).not.toMatch(/\bgoal_/);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("goal_lines_read_failed");
  });
});
