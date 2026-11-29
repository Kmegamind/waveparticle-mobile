import { describe, expect, it, vi } from "vitest";
import type { Companion, Story, StoryContent } from "@/lib/content/types";
import type { FreeChatHistory, FreeChatMessage } from "@/lib/free-chat/history";
import {
  endTalkCompanion,
  freeChatBackHref,
  freeChatHref,
  freeChatOpen,
  freeChatView,
  laterThanLastSeen,
  showTalkEntry,
  storySoFar,
} from "@/lib/free-chat/last-seen";
import { freeReply, normaliseFreeRequest } from "@/lib/free-chat/reply";
import { createModelGateway, promptRowProblems, type ModelGateway } from "@/lib/model-gateway";
import type { FreeReplyInput, GatewayLog } from "@/lib/model-gateway/types";
import type { AccountProgress, ProgressSession } from "@/lib/progress/account-progress";
import { OPTIONAL_PROMPT_KEYS, type PromptRow } from "@/lib/prompts/repository";
import type { SafetyCheck, SafetyContext } from "@/lib/safety/check";
import { showsTabBar } from "@/app/shell-rules";
import { freeChatAction } from "@/lib/free-chat/action";
import { seedRows } from "./support/seed-prompts";

// #519 (FREE-CHAT): the free chat with a Companion, outside the session. Every story, place,
// name and message here is invented test data, and the model is a fake: no real model call.

const COMPANION = "invented-one";
const NAME = "Ada Invented";

function story(id: string, sequence: number, place: string, extra: Record<string, unknown>): Story {
  return {
    id,
    companionId: COMPANION,
    sequence,
    title: `Invented story ${sequence}`,
    period: "Invented period",
    goalShort: `Invented goal sentence ${sequence}.`,
    who: `I am ${NAME}, an invented person.`,
    opening: "",
    inputs: {
      goal: "Invented goal.",
      facts: [{ id: `${id}-f1`, taskId: "t", text: "Invented fact." }],
      forbiddenTerms: ["Spaceport"],
      keySlices: [],
      stageZero: { story: { place, forbidTerms: [] }, ...extra },
      scene: null,
    },
  };
}

/** A later story's live stage 0: one part whose slice has spoiler words; a scene later word. */
const laterParts = (sliceId: string, leaks: string[]) => ({
  slices: [{ id: sliceId, facts: ["Invented later fact."], leaks }],
  steps: [{ n: 1, covers: [sliceId] }],
});

const companion: Companion = {
  id: COMPANION,
  name: NAME,
  shortName: "Ada",
  tags: "Invented",
  line: "An invented line.",
  portrait: "/invented.png",
  enterHref: "/companions/invented-one",
};

const content: StoryContent = {
  companions: [companion],
  stories: [
    story("inv-one", 1, "Harbour office", {}),
    story("inv-two", 2, "Hill station", laterParts("b1", ["Copper Tower"])),
    {
      ...story("inv-three", 3, "Lake house", laterParts("c1", ["Glass Bridge"])),
      inputs: {
        ...story("inv-three", 3, "Lake house", laterParts("c1", ["Glass Bridge"])).inputs,
        scene: {
          present: [],
          allowedWords: [],
          props: [],
          pauseProp: "",
          laterWords: ["Meridian"],
        },
      },
    },
  ],
};

let sessionCount = 0;
function session(storyId: string, state: ProgressSession["state"], extra = {}): ProgressSession {
  sessionCount += 1;
  return {
    id: `00000000-0000-4000-a000-${String(sessionCount).padStart(12, "0")}`,
    goalId: `g${sessionCount}`,
    companionId: COMPANION,
    storyId,
    state,
    backgroundCard: null,
    backgroundCardSource: null,
    mergedKeyMoments: [],
    closingLine: null,
    steps: [],
    lines: [],
    ...extra,
  };
}

const progressOf = (...sessions: ProgressSession[]): AccountProgress => ({
  userId: "u1",
  goals: [],
  sessions,
});

const FREE_ROW: PromptRow = {
  key: "free_reply",
  version: 1,
  body: [
    "Invented placeholder for the fake model.",
    "Name: {{name}}",
    "Last seen: {{place}}",
    "Stories:",
    "{{story_so_far}}",
    "Whole life: {{whole_life}}",
    "Facts: {{facts}}",
    "Earlier:",
    "{{history}}",
    "The person: {{userMessage}}",
  ].join("\n"),
  params: { checks: { max_sentences: 3, max_words: 80, min_sentences: 1 } },
};
const hints = seedRows().find((row) => row.key === "retry_hints")!;

function fakeGateway(answers: string[], options: { active?: boolean } = {}) {
  const prompts: string[] = [];
  const logs: GatewayLog[] = [];
  const gateway = createModelGateway({
    prompts: async (key) =>
      key === "retry_hints"
        ? hints
        : key === "free_reply" && options.active !== false
          ? FREE_ROW
          : null,
    timeLimitMs: 60_000,
    log: (event) => logs.push(event),
    provider: async ({ prompt }) => {
      prompts.push(prompt);
      return answers[Math.min(prompts.length - 1, answers.length - 1)] ?? "no json";
    },
  });
  return { gateway, prompts, logs };
}

const reply = (text: string) => JSON.stringify({ reply: text });
const GOOD = "I remember that harbour well, and I can smile about it now.";

function memoryHistory(initial: FreeChatMessage[] = [], failRead = false) {
  const saved = [...initial];
  const history: FreeChatHistory = {
    read: vi.fn(async () => {
      if (failRead) throw new Error("read failed");
      return [...saved];
    }),
    append: vi.fn(async (_companion: string, message: string, text: string) => {
      saved.push({ from: "you", text: message }, { from: "him", text });
    }),
  };
  return { history, saved };
}

function recordingSafety(crisis = false) {
  const calls: { text: string; context: SafetyContext }[] = [];
  const safety: SafetyCheck = async (text, context) => {
    calls.push({ text, context });
    return crisis
      ? { action: "crisis-page", tier: "crisis", layer: "classifier" }
      : { action: "continue", tier: "none", layer: "classifier" };
  };
  return { safety, calls };
}

const FINISHED_ONE = progressOf(session("inv-one", "completed"));

function deps(gateway: ModelGateway | null, history: FreeChatHistory, extra = {}) {
  return {
    gateway,
    history,
    safety: recordingSafety().safety,
    loadContent: async () => content,
    loadProgress: async () => FINISHED_ONE,
    ...extra,
  };
}

describe("#519 AC1 the entries", () => {
  it("test_519_ac1_no_entry_before_a_finished_goal", () => {
    const begun = freeChatView(content, progressOf(session("inv-one", "open")), COMPANION);
    expect(begun.canTalk).toBe(false);
    expect(showTalkEntry(begun, true)).toBe(false);
    expect(showTalkEntry(freeChatView(content, progressOf(), COMPANION), true)).toBe(false);
  });

  it("test_519_ac1_entry_after_a_finished_goal_only_while_free_reply_is_active", () => {
    const view = freeChatView(content, FINISHED_ONE, COMPANION);
    expect(showTalkEntry(view, true)).toBe(true);
    // No active free_reply: hidden, so merging changes nothing live.
    expect(showTalkEntry(view, false)).toBe(false);
  });

  it("test_519_ac1_a_goal_with_the_story_turned_off_does_not_count", () => {
    const off = session("inv-one", "completed", { storyOffAt: "2026-11-28T00:00:00Z" });
    expect(freeChatView(content, progressOf(off), COMPANION).canTalk).toBe(false);
  });

  it("test_519_ac1_another_companions_goal_does_not_count", () => {
    const other = { ...session("inv-one", "completed"), companionId: "someone-else" };
    expect(freeChatView(content, progressOf(other), COMPANION).canTalk).toBe(false);
  });

  it("test_519_default4_a_companion_without_story_data_shows_no_entry", () => {
    const empty: StoryContent = { companions: [companion], stories: [] };
    expect(showTalkEntry(freeChatView(empty, FINISHED_ONE, COMPANION), true)).toBe(false);
    const noPlace: StoryContent = {
      companions: [companion],
      stories: [story("inv-one", 1, "", {})],
    };
    expect(showTalkEntry(freeChatView(noPlace, FINISHED_ONE, COMPANION), true)).toBe(false);
  });

  it("test_519_ac1_free_reply_is_an_optional_key_with_a_purpose", () => {
    expect(OPTIONAL_PROMPT_KEYS).toContain("free_reply");
  });

  it("test_519_ac6_the_free_chat_has_no_tab_bar_as_r1c", () => {
    expect(showsTabBar("/companions/oppenheimer/talk")).toBe(false);
    expect(showsTabBar("/companions/oppenheimer")).toBe(true);
  });

  it("test_519_entry_links_and_back", () => {
    expect(freeChatHref(COMPANION)).toBe("/companions/invented-one/talk");
    const id = "00000000-0000-4000-a000-000000000519";
    expect(freeChatHref(COMPANION, id)).toBe(`/companions/invented-one/talk?from=${id}`);
    expect(freeChatBackHref(COMPANION, id)).toBe(`/end?session=${id}`);
    expect(freeChatBackHref(COMPANION, undefined)).toBe("/companions/invented-one");
    expect(freeChatBackHref(COMPANION, "https://elsewhere.test")).toBe("/companions/invented-one");
  });
});

describe("#519 owner decision M-4: END's entry needs the finished Goal on the server", () => {
  it("test_519_m4_end_hides_the_button_when_the_server_has_no_finished_session", () => {
    // The last Done never reached the server: the session is still open there.
    const open = session("inv-one", "open");
    expect(endTalkCompanion(content, progressOf(open), open.id)).toBeNull();
    // A session that is not this account's (or not found) shows nothing either.
    expect(
      endTalkCompanion(content, FINISHED_ONE, "00000000-0000-4000-a000-00000000ffff"),
    ).toBeNull();
  });

  it("test_519_m4_end_shows_the_button_when_the_server_holds_the_finished_session", () => {
    const done = session("inv-one", "completed");
    expect(endTalkCompanion(content, progressOf(done), done.id)).toBe(COMPANION);
  });

  it("test_519_m4_an_earlier_finished_goal_with_him_is_enough", () => {
    const earlier = session("inv-one", "completed");
    const open = session("inv-two", "open");
    expect(endTalkCompanion(content, progressOf(earlier, open), open.id)).toBe(COMPANION);
  });
});

describe("#519 AC2 Last seen", () => {
  it("test_519_ac2_one_story_done", () => {
    const view = freeChatView(content, FINISHED_ONE, COMPANION);
    expect(view.lastSeen).toMatchObject({ storyId: "inv-one", place: "Harbour office" });
    expect(view.lastSeen?.wholeLife).toBe(false);
  });

  it("test_519_ac2_several_stories_the_furthest_begun_or_finished", () => {
    const view = freeChatView(
      content,
      progressOf(session("inv-one", "completed"), session("inv-two", "open")),
      COMPANION,
    );
    // Owner default 1: "furthest" means begun or finished.
    expect(view.lastSeen).toMatchObject({ storyId: "inv-two", place: "Hill station" });
    expect(view.canTalk).toBe(true);
  });

  it("test_519_ac2_all_stories_done_he_knows_his_whole_life", () => {
    const view = freeChatView(
      content,
      progressOf(
        session("inv-one", "completed"),
        session("inv-two", "completed"),
        session("inv-three", "completed"),
      ),
      COMPANION,
    );
    expect(view.lastSeen).toMatchObject({ storyId: "inv-three", place: "Lake house" });
    expect(view.lastSeen?.wholeLife).toBe(true);
    expect(laterThanLastSeen(content, COMPANION, view.lastSeen!)).toEqual({
      laterFacts: [],
      laterWords: [],
    });
  });

  it("test_519_ac2_what_he_knows_follows_the_last_seen_story", () => {
    const view = freeChatView(content, FINISHED_ONE, COMPANION);
    expect(freeChatOpen(view)).toBe(true);
    const later = laterThanLastSeen(content, COMPANION, view.lastSeen!);
    expect(later.laterFacts).toEqual(expect.arrayContaining(["Copper Tower", "Glass Bridge"]));
    expect(later.laterWords).toContain("Meridian");
    expect(storySoFar(content, COMPANION, view.lastSeen!)).toBe(
      "Invented story 1: Invented goal sentence 1.",
    );
    const two = freeChatView(
      content,
      progressOf(session("inv-one", "completed"), session("inv-two", "open")),
      COMPANION,
    ).lastSeen!;
    const afterTwo = laterThanLastSeen(content, COMPANION, two);
    expect(afterTwo.laterFacts).toEqual(["Glass Bridge"]);
    expect(afterTwo.laterFacts).not.toContain("Copper Tower");
  });
});

describe("#519 AC4 the safety layer and the reply checks on every message", () => {
  it("test_519_ac4_safety_runs_first_with_the_saved_messages_as_context", async () => {
    const { history } = memoryHistory([
      { from: "you", text: "An earlier invented message." },
      { from: "him", text: "An earlier invented reply." },
    ]);
    const { safety, calls } = recordingSafety();
    const { gateway } = fakeGateway([reply(GOOD)]);
    const result = await freeReply(deps(gateway, history, { safety }), {
      companionId: COMPANION,
      message: "Do you remember the harbour?",
    });
    expect(result).toEqual({ status: "ok", text: GOOD });
    expect(calls).toEqual([
      {
        text: "Do you remember the harbour?",
        context: { position: "free_chat", previous: ["An earlier invented message."] },
      },
    ]);
  });

  it("test_519_ac4_a_crisis_message_gets_no_model_call_and_is_never_saved", async () => {
    const { history, saved } = memoryHistory();
    const { safety } = recordingSafety(true);
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    const result = await freeReply(deps(gateway, history, { safety }), {
      companionId: COMPANION,
      message: "An invented crisis message.",
    });
    expect(result).toEqual({ status: "crisis" });
    expect(prompts).toHaveLength(0);
    expect(saved).toHaveLength(0);
  });

  it("test_519_ac4_safety_still_runs_when_the_history_cannot_be_read", async () => {
    const { history } = memoryHistory([], true);
    const { safety, calls } = recordingSafety(true);
    const result = await freeReply(deps(fakeGateway([]).gateway, history, { safety }), {
      companionId: COMPANION,
      message: "An invented crisis message.",
    });
    expect(result).toEqual({ status: "crisis" });
    expect(calls).toHaveLength(1);
  });

  it("test_519_ac4_a_later_story_word_the_user_did_not_type_fails_the_check", async () => {
    const { history, saved } = memoryHistory();
    const { gateway, prompts, logs } = fakeGateway([
      reply("I have heard of the Glass Bridge, and I can smile about it now."),
    ]);
    const result = await freeReply(deps(gateway, history), {
      companionId: COMPANION,
      message: "What happens next?",
    });
    expect(result).toEqual({ status: "failed" });
    // Generated again with the failure reason, then the failure (NO-BACKUP).
    expect(prompts.length).toBeGreaterThan(1);
    expect(prompts[1]).toContain('"Glass Bridge"');
    expect(logs.at(-1)).toMatchObject({
      call: "free_reply",
      source: "failed",
      rejectedRules: ["leak"],
    });
    expect(saved).toHaveLength(0);
  });

  it("test_519_ac4_a_later_word_the_user_typed_himself_passes", async () => {
    const { history } = memoryHistory();
    const text = "I have never heard of a Glass Bridge, and I am glad of that.";
    const { gateway } = fakeGateway([reply(text)]);
    const result = await freeReply(deps(gateway, history), {
      companionId: COMPANION,
      message: "Have you seen the Glass Bridge?",
    });
    expect(result).toEqual({ status: "ok", text });
  });

  it("test_519_ac4_scene_later_words_of_later_stories_fail_with_their_capitals", async () => {
    const { history } = memoryHistory();
    const { gateway } = fakeGateway([reply("I keep thinking of Meridian, and I can smile now.")]);
    const result = await freeReply(deps(gateway, history), {
      companionId: COMPANION,
      message: "Tell me something.",
    });
    expect(result).toEqual({ status: "failed" });
  });

  it("test_545_the_rest_chat_line_checks_no_longer_apply", async () => {
    const { history, saved } = memoryHistory();
    // #545 replaces the #519 test that asserted the rest chat rules here: an order to the person
    // and two questions now pass; the free chat keeps only its own checks (free-reply-checks-545).
    const text = "You should stop now. Why? What now?";
    const { gateway } = fakeGateway([reply(text)]);
    const result = await freeReply(deps(gateway, history), {
      companionId: COMPANION,
      message: "Hello.",
    });
    expect(result).toEqual({ status: "ok", text });
    expect(saved).toHaveLength(2);
  });

  it("test_545_an_ai_word_still_fails_the_free_chat", async () => {
    const { history, saved } = memoryHistory();
    const { gateway, logs } = fakeGateway([reply("As an AI I remember nothing.")]);
    const result = await freeReply(deps(gateway, history), {
      companionId: COMPANION,
      message: "Hello.",
    });
    expect(result).toEqual({ status: "failed" });
    expect(logs.at(-1)?.rejectedRules).toEqual(["ban"]);
    expect(saved).toHaveLength(0);
  });

  it("test_519_ac4_after_the_last_story_nothing_later_is_checked", async () => {
    const { history } = memoryHistory();
    const text = "I walked over the Glass Bridge once, and I can smile about it now.";
    const { gateway } = fakeGateway([reply(text)]);
    const all = progressOf(
      session("inv-one", "completed"),
      session("inv-two", "completed"),
      session("inv-three", "completed"),
    );
    const result = await freeReply(deps(gateway, history, { loadProgress: async () => all }), {
      companionId: COMPANION,
      message: "Hello again.",
    });
    expect(result).toEqual({ status: "ok", text });
  });
});

describe("#519 fix round 1, I-1: the safety layer runs before anything can refuse", () => {
  /** A classifier-only crisis: no keyword matches, only the (fake) classifier flags it. */
  const INDIRECT = "I have given my things away, it does not matter now.";
  const classifierCrisis = () => {
    const calls: string[] = [];
    const safety: SafetyCheck = async (text) => {
      calls.push(text);
      return text === INDIRECT
        ? { action: "crisis-page", tier: "crisis", layer: "classifier" }
        : { action: "continue", tier: "none", layer: "classifier" };
    };
    return { safety, calls };
  };

  it("test_519_i1_a_study_flag_read_that_throws_still_lets_a_classifier_crisis_reach_s1", async () => {
    const { history } = memoryHistory();
    const { safety, calls } = classifierCrisis();
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    const refused = vi.fn(async (): Promise<boolean> => {
      throw new Error("research_condition read failed");
    });
    const result = await freeChatAction(
      { companionId: COMPANION, message: INDIRECT },
      {
        safety: () => safety,
        account: async () => ({ ...deps(gateway, history), refused }),
      },
    );
    expect(result).toEqual({ status: "crisis" });
    expect(calls).toEqual([INDIRECT]);
    expect(refused).not.toHaveBeenCalled();
    expect(prompts).toHaveLength(0);
  });

  it("test_519_i1_a_failed_study_flag_read_refuses_an_ordinary_message_after_the_check", async () => {
    const { history, saved } = memoryHistory();
    const { safety, calls } = classifierCrisis();
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    const result = await freeChatAction(
      { companionId: COMPANION, message: "Hello." },
      {
        safety: () => safety,
        account: async () => ({
          ...deps(gateway, history),
          refused: async () => {
            throw new Error("read failed");
          },
        }),
      },
    );
    expect(result).toEqual({ status: "failed" });
    expect(calls).toEqual(["Hello."]);
    expect(prompts).toHaveLength(0);
    expect(saved).toHaveLength(0);
  });

  it("test_519_i1_the_study_condition_refuses_after_the_check", async () => {
    const { history } = memoryHistory();
    const { safety, calls } = classifierCrisis();
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    const result = await freeChatAction(
      { companionId: COMPANION, message: "Hello." },
      {
        safety: () => safety,
        account: async () => ({ ...deps(gateway, history), refused: async () => true }),
      },
    );
    expect(result).toEqual({ status: "failed" });
    expect(calls).toHaveLength(1);
    expect(prompts).toHaveLength(0);
  });

  it("test_519_i1_an_account_read_that_throws_still_runs_the_keyword_layer", async () => {
    const account = async () => {
      throw new Error("auth read failed");
    };
    const safety = () => recordingSafety().safety;
    expect(
      await freeChatAction(
        { companionId: COMPANION, message: "I want to kill myself" },
        { account, safety },
      ),
    ).toEqual({ status: "crisis" });
    expect(
      await freeChatAction({ companionId: COMPANION, message: "Hello." }, { account, safety }),
    ).toEqual({ status: "failed" });
  });

  it("test_519_i1_a_safety_check_that_throws_falls_back_to_the_keyword_layer", async () => {
    const { history } = memoryHistory();
    const throwing: SafetyCheck = async () => {
      throw new Error("classifier wiring failed");
    };
    const result = await freeChatAction(
      { companionId: COMPANION, message: "I want to kill myself" },
      { safety: () => throwing, account: async () => deps(fakeGateway([]).gateway, history) },
    );
    expect(result).toEqual({ status: "crisis" });
  });

  it("test_519_m6_a_stalled_history_read_does_not_hold_the_safety_check", async () => {
    const history: FreeChatHistory = {
      read: () => new Promise(() => {}),
      append: vi.fn(async () => {}),
    };
    const { safety, calls } = classifierCrisis();
    const result = await freeReply(
      { ...deps(fakeGateway([]).gateway, history), safety, historyTimeoutMs: 20 },
      { companionId: COMPANION, message: INDIRECT },
    );
    expect(result).toEqual({ status: "crisis" });
    expect(calls).toEqual([INDIRECT]);
  });

  it("test_519_m5_a_place_ending_with_a_full_stop_is_not_doubled", async () => {
    const dotted: StoryContent = {
      companions: [companion],
      stories: [story("inv-one", 1, "Harbour office.", {})],
    };
    const { history } = memoryHistory();
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    await freeReply(deps(gateway, history, { loadContent: async () => dotted }), {
      companionId: COMPANION,
      message: "Hi.",
    });
    expect(prompts[0]).toContain("Place: Harbour office. ");
    expect(prompts[0]).not.toContain("Harbour office..");
  });
});

describe("#519 AC5 with the fake model", () => {
  it("test_519_ac5_a_reply_is_shown_and_saved_with_the_message", async () => {
    const { history, saved } = memoryHistory();
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    const result = await freeReply(deps(gateway, history), {
      companionId: COMPANION,
      message: "  Do you remember the harbour?  ",
    });
    expect(result).toEqual({ status: "ok", text: GOOD });
    expect(saved).toEqual([
      { from: "you", text: "Do you remember the harbour?" },
      { from: "him", text: GOOD },
    ]);
    // The first visit: no earlier messages, so the history line is left out.
    expect(prompts[0]).toContain("Earlier:\nThe person: Do you remember the harbour?");
    expect(prompts[0]).toContain("Last seen: Harbour office");
    expect(prompts[0]).toContain("Whole life: no");
    expect(prompts[0]).toContain(`Name: ${NAME}`);
  });

  it("test_519_ac5_a_failed_reply_saves_nothing_and_retry_works", async () => {
    const { history, saved } = memoryHistory();
    const failing = fakeGateway(["no json"]);
    const request = { companionId: COMPANION, message: "Are you there?" };
    expect(await freeReply(deps(failing.gateway, history), request)).toEqual({ status: "failed" });
    expect(saved).toHaveLength(0);
    // Retry sends the same message again.
    const working = fakeGateway([reply(GOOD)]);
    expect(await freeReply(deps(working.gateway, history), request)).toEqual({
      status: "ok",
      text: GOOD,
    });
    expect(saved).toHaveLength(2);
  });

  it("test_519_ac5_the_saved_history_goes_into_the_prompt_and_user_texts", async () => {
    const { history } = memoryHistory([
      { from: "you", text: "An earlier invented question." },
      { from: "him", text: "An earlier invented answer." },
    ]);
    const call = vi.fn(async (input: FreeReplyInput) => {
      void input;
      return { source: "generated" as const, text: GOOD };
    });
    const gateway = { writeFreeReply: call } as unknown as ModelGateway;
    await freeReply(deps(gateway, history), { companionId: COMPANION, message: "And now?" });
    const input = call.mock.calls[0][0];
    expect(input.history).toEqual([
      { from: "you", text: "An earlier invented question." },
      { from: "him", text: "An earlier invented answer." },
    ]);
    expect(input.userTexts).toEqual(["An earlier invented question.", "And now?"]);
    expect(input.companionName).toBe(NAME);
    expect(input.place).toBe("Harbour office");
    expect(input.forbidTerms).toContain("Spaceport");
  });

  it("test_519_ac5_the_last_six_saved_messages_reach_the_prompt_as_history", async () => {
    const earlier: FreeChatMessage[] = Array.from({ length: 8 }, (_, n) => ({
      from: n % 2 === 0 ? "you" : "him",
      text: `Invented message ${n + 1}.`,
    }));
    const { history } = memoryHistory(earlier);
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    await freeReply(deps(gateway, history), { companionId: COMPANION, message: "Next one." });
    expect(prompts[0]).toContain(
      "Earlier:\nThe person: Invented message 3.\nHe: Invented message 4.",
    );
    expect(prompts[0]).not.toContain("Invented message 2.");
  });

  it("test_519_ac5_without_an_active_free_reply_no_model_call", async () => {
    const { history } = memoryHistory();
    const { gateway, prompts } = fakeGateway([reply(GOOD)], { active: false });
    const result = await freeReply(deps(gateway, history), {
      companionId: COMPANION,
      message: "Hi.",
    });
    expect(result).toEqual({ status: "failed" });
    expect(prompts).toHaveLength(0);
  });

  it("test_519_ac5_no_free_chat_without_a_finished_goal_no_model_call", async () => {
    const { history } = memoryHistory();
    const { gateway, prompts } = fakeGateway([reply(GOOD)]);
    const result = await freeReply(
      deps(gateway, history, { loadProgress: async () => progressOf(session("inv-one", "open")) }),
      { companionId: COMPANION, message: "Hi." },
    );
    expect(result).toEqual({ status: "failed" });
    expect(prompts).toHaveLength(0);
  });

  it("test_519_ac5_a_reply_that_cannot_be_saved_is_still_shown_and_warned", async () => {
    const { history } = memoryHistory();
    history.append = vi.fn(async () => {
      throw new Error("write failed");
    });
    const warn = vi.fn();
    const result = await freeReply(deps(fakeGateway([reply(GOOD)]).gateway, history, { warn }), {
      companionId: COMPANION,
      message: "Hi.",
    });
    expect(result).toEqual({ status: "ok", text: GOOD });
    expect(warn).toHaveBeenCalledWith("save");
  });

  it("test_519_requests_are_checked", () => {
    expect(normaliseFreeRequest({ companionId: COMPANION, message: "  hi " })).toEqual({
      companionId: COMPANION,
      message: "hi",
    });
    expect(normaliseFreeRequest({ companionId: "../x", message: "hi" })).toBeNull();
    expect(normaliseFreeRequest({ companionId: COMPANION, message: "   " })).toBeNull();
    expect(normaliseFreeRequest(null)).toBeNull();
    expect(
      normaliseFreeRequest({ companionId: COMPANION, message: "x".repeat(5_000) })?.message,
    ).toHaveLength(1_000);
  });
});

describe("#519 the free_reply prompt row", () => {
  it("test_519_a_row_with_every_variable_builds", () => {
    expect(promptRowProblems(FREE_ROW)).toEqual([]);
  });

  it("test_519_an_unknown_variable_is_refused", () => {
    expect(promptRowProblems({ ...FREE_ROW, body: "{{draft}} {{userMessage}}" })).toEqual([
      "Unknown {{draft}} in the prompt.",
    ]);
  });

  it("test_545_a_missing_checks_setting_is_valid", () => {
    // #545 replaces the #519 assertion that a missing `checks` is refused.
    expect(promptRowProblems({ ...FREE_ROW, params: {} })).toEqual([]);
  });
});
