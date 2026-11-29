import { describe, expect, it, vi } from "vitest";
import { parseStoryContent } from "@/lib/content/parse";
import type { StoryContent } from "@/lib/content/types";
import type { ClosingLineInput, ModelGateway } from "@/lib/model-gateway";
import { createMemoryProgressStore, type ProgressSession } from "@/lib/progress/account-progress";
import { finishAccountRun } from "@/lib/summary/finish-run";
import { createMemoryRunWriter } from "@/lib/summary/run-writer";
import { fieldProblems, parseFieldKey, STORY_FIELDS } from "@/lib/content-fields/fields";
import { storyFields } from "@/lib/content-fields/pages";
import { historyItemName } from "@/lib/admin/history-names";
import { seedContent } from "./support/seed-content";

// #527: a made-ahead closing line per story, published in the admin. END shows the published
// line with no model call; a story without one behaves as today (the live call). Invented text.

const USER = "user-527";
const SESSION = "5f0a7c2e-8d1b-4c3a-9e2f-1a2b3c4d5e6f";
const NOW = "2026-11-29T12:00:00.000Z";
const STORY = "bohr-difficulties";
const MADE = "Invented made-ahead closing line: I put the chalk down.";

const live = {
  source: "generated",
  closingLine: "Invented live line.",
  carryLine: "Invented carry.",
};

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

const withClosing = (line: string | null): StoryContent => {
  const seed = seedContent();
  return {
    ...seed,
    stories: seed.stories.map((story) =>
      story.id === STORY ? { ...story, closingLine: line } : story,
    ),
  };
};

describe("#527 AC2 END shows a story's published closing line", () => {
  it("test_527_ac2_a_published_closing_line_is_shown_and_stored_with_no_model_call", async () => {
    const { gateway, writeClosingLine } = gatewayWith(live);
    const { store, deps } = await setUp(withClosing(MADE), gateway);
    expect(await finishAccountRun({ sessionId: SESSION }, deps)).toEqual({
      status: "ok",
      shown: { closingLine: MADE, carryLine: "", next: "tolman-lecture" },
    });
    expect(writeClosingLine).not.toHaveBeenCalled();
    const saved = (await store.read(USER, USER)).sessions[0];
    expect(saved.closingLine).toBe(MADE);
    // The carry line is stored and edited only; END shows no carried line with a made-ahead one.
    expect(saved.lines.filter((line) => line.kind === "closing")).toEqual([]);
    // A reload shows the stored line again.
    expect(await finishAccountRun({ sessionId: SESSION }, deps)).toEqual({
      status: "ok",
      shown: { closingLine: MADE, carryLine: "", next: "tolman-lecture" },
    });
  });

  it("test_527_ac2_it_needs_no_model_configured", async () => {
    const { deps } = await setUp(withClosing(MADE), null);
    const outcome = await finishAccountRun({ sessionId: SESSION }, deps);
    expect(outcome).toMatchObject({ status: "ok", shown: { closingLine: MADE } });
  });

  it("test_527_ac2_a_second_tab_shows_the_line_the_first_tab_stored_without_waiting", async () => {
    const { deps } = await setUp(withClosing(MADE), null);
    const wait = vi.fn(async () => undefined);
    const [first, second] = await Promise.all([
      finishAccountRun({ sessionId: SESSION }, { ...deps, wait }),
      finishAccountRun({ sessionId: SESSION }, { ...deps, wait }),
    ]);
    expect(first).toMatchObject({ status: "ok", shown: { closingLine: MADE } });
    expect(second).toMatchObject({ status: "ok", shown: { closingLine: MADE } });
    expect(wait).not.toHaveBeenCalled();
  });

  it("test_527_ac2_a_story_without_one_writes_the_line_live_as_today", async () => {
    for (const line of [null, undefined, "   "]) {
      const { gateway, writeClosingLine } = gatewayWith(live);
      const { deps } = await setUp(withClosing(line as string | null), gateway);
      expect(await finishAccountRun({ sessionId: SESSION }, deps)).toEqual({
        status: "ok",
        shown: { closingLine: live.closingLine, carryLine: live.carryLine, next: "tolman-lecture" },
      });
      expect(writeClosingLine).toHaveBeenCalledTimes(1);
    }
  });
});

describe("#527 the content read carries the published closing line", () => {
  const document = (closing: unknown) => {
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
          ...(closing === "absent" ? {} : { closing_line: closing }),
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

  it("test_527_ac2_a_published_line_is_read_and_an_empty_or_missing_one_is_none", () => {
    expect(parseStoryContent(document(` ${MADE} `)).stories[0].closingLine).toBe(MADE);
    expect(parseStoryContent(document("")).stories[0].closingLine).toBeUndefined();
    // Before the migration the document has no closing_line: the read still works.
    expect(parseStoryContent(document("absent")).stories[0].closingLine).toBeUndefined();
    expect(() => parseStoryContent(document(12))).toThrow(/closing_line/);
  });
});

describe("#527 AC1 the two lines are story fields in the admin", () => {
  it("test_527_ac1_closing_and_carry_are_story_field_keys_with_limits_and_date_checks", () => {
    expect(STORY_FIELDS).toEqual(expect.arrayContaining(["closing", "carry"]));
    const closing = parseFieldKey("snp.ch07-mark-at-the-door.closing");
    expect(closing).toEqual({
      item: "story",
      code: "snp",
      storyId: "ch07-mark-at-the-door",
      field: "closing",
    });
    expect(parseFieldKey("snp.ch07-mark-at-the-door.carry")?.field).toBe("carry");
    const context = { stories: [] };
    expect(fieldProblems(closing!, "Invented line.", context)).toEqual([]);
    expect(fieldProblems(closing!, "x".repeat(601), context)).toEqual([
      "Keep it to 600 characters or fewer.",
    ]);
    const carry = parseFieldKey("opp.trinity.carry")!;
    expect(fieldProblems(carry, "x".repeat(301), context)).toEqual([
      "Keep it to 300 characters or fewer.",
    ]);
    expect(fieldProblems(carry, "Invented: it was 1945 then.", context)[0]).toMatch(/year/);
  });

  it("test_527_ac1_the_story_page_lists_the_closing_line_and_the_carry_line", () => {
    const story = {
      id: "trinity",
      companion_id: "oppenheimer",
      sequence: 1,
      title: "T",
      period: "P",
      goal_short: "G",
      who: "W",
      opening: "O",
      path: "",
      closing_line: "Invented published closing.",
    };
    const entries = storyFields(
      "opp",
      story,
      [story],
      [
        {
          key: "opp.trinity.carry",
          version: 1,
          body: "Invented draft carry.",
          published: false,
          published_at: null,
        },
      ],
    );
    const closing = entries.find((entry) => entry.label === "Closing line")!;
    const carry = entries.find((entry) => entry.label === "Carry line")!;
    expect(closing.view.key).toBe("opp.trinity.closing");
    expect(closing.view.shown).toBe("Invented published closing.");
    expect(closing.limit).toBe(600);
    expect(carry.view.shown).toBe("");
    expect(carry.view.draft).toEqual({ version: 1, body: "Invented draft carry." });
  });

  it("test_527_ac1_publish_history_names_the_two_fields", () => {
    const lookup = {
      companions: [{ id: "oppenheimer", key_code: "opp", name: "J. Robert Oppenheimer" }],
      stories: [{ id: "trinity", companion_id: "oppenheimer", title: "Trinity" }],
      promptPurpose: {},
    };
    expect(historyItemName("story_field", "opp.trinity.closing", lookup)).toContain("Closing line");
    expect(historyItemName("story_field", "opp.trinity.carry", lookup)).toContain("Carry line");
  });
});
