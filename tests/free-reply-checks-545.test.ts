import { describe, expect, it } from "vitest";
import { createModelGateway } from "@/lib/model-gateway";
import { checkFreeLine, FREE_REPLY_MAX_WORDS } from "@/lib/model-gateway/checks";
import { buildLabCall, promptRowProblems } from "@/lib/model-gateway/gateway";
import type { FreeReplyInput, GatewayLog } from "@/lib/model-gateway/types";
import type { PromptRow } from "@/lib/prompts/repository";
import { seedRows } from "./support/seed-prompts";

// #545: the free chat reply (free_reply) drops the rest chat's line checks and keeps the JSON,
// empty, Chinese characters, failure wording, AI words, own-name label and spoiler checks. Every
// name, word and line here is invented test data; the model is a fake (no real model call), and
// no prompt text is written: the row body is a placeholder.

const NAME = "Ada Invented";

/** A free_reply row with no `checks` setting at all (AC4). */
const ROW: PromptRow = {
  key: "free_reply",
  version: 1,
  body: "Invented placeholder for the fake model. {{name}} {{userMessage}}",
  params: {},
};
const hints = seedRows().find((row) => row.key === "retry_hints")!;

const INPUT: FreeReplyInput = {
  companionName: NAME,
  facts: "Invented facts.",
  userMessage: "Invented message.",
  forbidTerms: ["Spaceport"],
  laterFacts: ["Glass Bridge"],
  laterWords: ["Meridian"],
  userTexts: ["Invented message."],
};

const reply = (text: string) => JSON.stringify({ reply: text });

/** The live call with the fake model: one answer for every attempt. */
async function live(answer: string, input: FreeReplyInput = INPUT, row: PromptRow = ROW) {
  const logs: GatewayLog[] = [];
  let calls = 0;
  const gateway = createModelGateway({
    prompts: async (key) => (key === "retry_hints" ? hints : key === "free_reply" ? row : null),
    timeLimitMs: 60_000,
    log: (event) => logs.push(event),
    provider: async () => {
      calls += 1;
      return answer;
    },
  });
  const result = await gateway.writeFreeReply(input);
  return { result, logs, calls };
}

/** The same builder and checks as the live call, one answer, no retry (the prompt lab's check). */
function check(answer: string, input: FreeReplyInput = INPUT) {
  const call = buildLabCall("free_reply", ROW, input);
  if (!call.ok) throw new Error(call.problems.join(" "));
  return call.check(answer);
}

describe("#545 AC1 free_reply passes natural replies the rest chat refused", () => {
  const natural = {
    dash: "I left the harbour — and I never really went back.",
    later: "Later that year I walked the hills, and I still think of it.",
    bracket: "It was a long winter, and I remember the cold (he smiles)",
    two_questions: "Do you remember your first winter away? Was it hard for you?",
  };

  for (const [what, text] of Object.entries(natural)) {
    it(`test_545_ac1_a_reply_with_${what}_passes`, async () => {
      expect(check(reply(text))).toEqual({ passed: true, failedRules: [] });
      const { result, calls } = await live(reply(text));
      expect(result).toEqual({ source: "generated", text });
      expect(calls).toBe(1);
    });
  }

  it("test_545_ac1_other_rest_chat_rules_no_longer_apply", () => {
    // Praise, backstage words, an order, no first person, an exclamation and a long reply.
    for (const text of [
      "Well done, that was a great day for us.",
      "That chapter of my life was a quiet one.",
      "You should rest now; the sea will still be there.",
      "The harbour was grey that morning!",
      Array.from({ length: 120 }, () => "word").join(" ") + ".",
    ]) {
      expect(check(reply(text))).toEqual({ passed: true, failedRules: [] });
    }
  });

  it("test_545_ac1_his_own_name_label_is_still_dropped", async () => {
    const { result } = await live(reply(`${NAME}: I remember it — every hour of it.`));
    expect(result).toEqual({ source: "generated", text: "I remember it — every hour of it." });
  });

  it("test_545_review_a_label_with_a_title_or_an_initial_is_dropped", () => {
    const cases: [string, string][] = [
      ["Professor Invented", "Professor Invented: I remember."],
      ["Professor Invented", "Invented: I remember."],
      ["J. Robert Invented", "J. Robert Invented: I remember."],
      ["J. Robert Invented", "Robert Invented: I remember."],
      ["Dr Invented", "Dr. Invented: I remember."],
      [NAME, `"${NAME}: I remember."`],
    ];
    for (const [name, line] of cases) {
      expect(checkFreeLine(line, name)).toEqual({ ok: true, text: "I remember." });
    }
    // A reply that only starts with a word of his name, or a title, keeps its words.
    expect(checkFreeLine("Ada: Invented things, I did.", NAME)).toEqual({
      ok: true,
      text: "Invented things, I did.",
    });
    expect(checkFreeLine("Professor: I remember.", "Professor Invented")).toEqual({
      ok: true,
      text: "Professor: I remember.",
    });
  });
});

describe("#545 AC2 free_reply still fails what it must", () => {
  const cases: [string, string, string][] = [
    ["an_ai_word", reply("As an AI I cannot remember the harbour."), "ban"],
    ["a_language_model", reply("I am only a language model, you know."), "ban"],
    ["a_later_story_word", reply("I have heard of the Glass Bridge, you know."), "leak"],
    ["a_scene_later_word", reply("I keep thinking of Meridian these days."), "leak"],
    ["a_word_from_after_his_date", reply("I once saw a spaceport in a dream."), "leak"],
    ["chinese_characters", reply("I remember 港口 well."), "cjk"],
    ["failure_wording", reply("There was an error in my memory."), "failure_text"],
    ["non_json", "I remember the harbour well.", "parse"],
    ["a_json_answer_without_reply", JSON.stringify({ line: "I remember." }), "parse"],
    ["an_empty_reply", reply("   "), "empty"],
  ];

  for (const [what, answer, rule] of cases) {
    it(`test_545_ac2_${what}_fails_with_${rule}`, async () => {
      expect(check(answer)).toEqual({ passed: false, failedRules: [rule] });
      const { result, logs, calls } = await live(answer);
      expect(result).toMatchObject({ source: "failed" });
      // Generated again with the reason before it fails (NO-BACKUP).
      expect(calls).toBeGreaterThan(1);
      expect(logs.at(-1)).toMatchObject({ call: "free_reply", source: "failed" });
      expect(logs.at(-1)?.rejectedRules).toContain(rule);
    });
  }

  it("test_545_ac2_a_later_story_word_the_person_typed_passes", () => {
    const text = "I have never heard of a Glass Bridge, I am afraid.";
    const typed = { ...INPUT, userTexts: ["Have you seen the Glass Bridge?"] };
    expect(check(reply(text), typed)).toEqual({ passed: true, failedRules: [] });
  });

  it("test_545_ac2_an_ai_word_fails_even_when_the_person_typed_it", () => {
    const typed = { ...INPUT, userTexts: ["Are you an AI?"] };
    expect(check(reply("No, I am not an AI."), typed)).toEqual({
      passed: false,
      failedRules: ["ban"],
    });
  });
});

describe("#545 AC4 no checks setting, one high length safeguard", () => {
  it("test_545_ac4_a_row_without_checks_is_valid", () => {
    expect(promptRowProblems(ROW)).toEqual([]);
    expect(promptRowProblems({ ...ROW, params: { checks: { max_words: 5 } } })).toEqual([]);
  });

  it("test_545_ac4_a_checks_setting_in_the_row_sets_no_limit", async () => {
    const row = { ...ROW, params: { checks: { max_sentences: 1, max_words: 5 } } };
    const text = "I remember it. I remember all of it, every single hour.";
    expect((await live(reply(text), INPUT, row)).result).toEqual({ source: "generated", text });
  });

  it("test_545_ac4_only_an_absurd_length_fails", () => {
    expect(FREE_REPLY_MAX_WORDS).toBeGreaterThanOrEqual(300);
    const at = Array.from({ length: FREE_REPLY_MAX_WORDS }, () => "word").join(" ");
    expect(checkFreeLine(at, NAME)).toEqual({ ok: true, text: at });
    expect(checkFreeLine(`${at} more`, NAME)).toEqual({ ok: false, rejectedRules: ["len"] });
  });

  it("test_545_ac4_the_companion_name_is_still_required", () => {
    expect(() => checkFreeLine("I remember.", "")).toThrow();
  });
});
