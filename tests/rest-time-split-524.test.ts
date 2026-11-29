import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createModelGateway } from "@/lib/model-gateway";
import { DEFAULT_TIME_LIMIT_MS, REST_REVIEW_RESERVE_MS } from "@/lib/model-gateway/gateway";
import type { RestReplyInput } from "@/lib/model-gateway/types";
import type { PromptRow, PromptSource } from "@/lib/prompts/repository";
import { seedPromptSource } from "./support/seed-prompts";
import { OPPENHEIMER } from "./support/companion";

// #524 (owner answers of 2026-11-27): the rest chat keeps 4 s of its 12 s for call 2. With an active
// rest_reply_review, call 1 (retries included) gets at most 8 s and call 2 one attempt in the rest.
// With none, and on round 10 (no review), call 1 keeps the whole 12 s. Every model is a fake.

const REVIEW_ROW: PromptRow = {
  key: "rest_reply_review",
  version: 1,
  body: 'Return JSON only: {"reply":"..."}\nDraft: {{draft}}\nThe person wrote: {{userMessage}}\n{{facts}}',
  params: { checks: { max_sentences: 3, max_words: 80, min_sentences: 1 } },
};
const DRAFT = "I keep my notes dry under my coat.";
const INPUT: RestReplyInput = {
  companionName: OPPENHEIMER,
  facts: "He is at a table.",
  userMessage: "hello",
};

type Step = { after: number; answer: string } | "hang";

/** A fake model: each call answers after a delay, or never. Records when each call started. */
function fake(steps: Step[], review: PromptRow | null) {
  const startedAt: number[] = [];
  const t0 = Date.now();
  const seed = seedPromptSource();
  const prompts: PromptSource = async (key) => (key === "rest_reply_review" ? review : seed(key));
  const gateway = createModelGateway({
    prompts,
    log: () => {},
    provider: ({ signal }) => {
      startedAt.push(Date.now() - t0);
      const step = steps[startedAt.length - 1] ?? "hang";
      return new Promise<string>((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("aborted")));
        if (step !== "hang") setTimeout(() => resolve(step.answer), step.after);
      });
    },
  });
  return { gateway, startedAt };
}

/** Runs the message and returns the result with the time it took on the fake clock. */
async function timed(run: () => Promise<unknown>) {
  const t0 = Date.now();
  let done = false;
  const result = run().then((value) => {
    done = true;
    return value;
  });
  let elapsed = -1;
  for (let ms = 0; ms <= 13_000 && !done; ms += 100) {
    await vi.advanceTimersByTimeAsync(100);
    if (done && elapsed < 0) elapsed = Date.now() - t0;
  }
  return { value: await result, elapsed };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("#524 the rest chat time split, 8 s + 4 s", () => {
  it("test_524_ac2_the_reserve_is_4_s_of_the_12_s_limit", () => {
    expect(DEFAULT_TIME_LIMIT_MS).toBe(12_000);
    expect(REST_REVIEW_RESERVE_MS).toBe(4_000);
  });

  it("test_524_ac3_a_slow_call_1_hits_the_8_s_limit_while_the_review_is_active", async () => {
    const { gateway, startedAt } = fake(["hang"], REVIEW_ROW);
    const { value, elapsed } = await timed(() => gateway.writeRestReply(INPUT));
    expect(value).toEqual({ source: "failed", reason: "timeout" });
    expect(elapsed).toBeGreaterThanOrEqual(8_000);
    expect(elapsed).toBeLessThan(8_300);
    expect(startedAt).toEqual([0]);
  });

  it("test_524_ac3_call_2_gets_the_time_left_after_a_call_1_that_took_7_s", async () => {
    const { gateway, startedAt } = fake(
      [{ after: 7_000, answer: JSON.stringify({ reply: DRAFT }) }, "hang"],
      REVIEW_ROW,
    );
    const { value, elapsed } = await timed(() => gateway.writeRestReply(INPUT));
    // Call 2 never answers: call 1's reply is shown at the 12 s mark, not later.
    expect(value).toEqual({ source: "generated", text: DRAFT });
    expect(startedAt).toEqual([0, 7_000]);
    expect(elapsed).toBeGreaterThanOrEqual(12_000);
    expect(elapsed).toBeLessThan(12_300);
  });

  it("test_524_ac3_call_2_can_use_a_full_4_s_after_a_fast_call_1", async () => {
    const rewrite = "I keep my notes dry and I wait for the rain to stop.";
    const { gateway } = fake(
      [
        { after: 100, answer: JSON.stringify({ reply: DRAFT }) },
        { after: 3_800, answer: JSON.stringify({ reply: rewrite }) },
      ],
      REVIEW_ROW,
    );
    const { value } = await timed(() => gateway.writeRestReply(INPUT));
    expect(value).toEqual({ source: "generated", text: rewrite });
  });

  it("test_524_ac2_with_no_active_review_call_1_keeps_the_whole_12_s", async () => {
    const { gateway, startedAt } = fake(["hang"], null);
    const { value, elapsed } = await timed(() => gateway.writeRestReply(INPUT));
    expect(value).toEqual({ source: "failed", reason: "timeout" });
    expect(elapsed).toBeGreaterThanOrEqual(12_000);
    expect(elapsed).toBeLessThan(12_300);
    expect(startedAt).toEqual([0]);
  });

  it("test_524_ac2_with_no_active_review_a_call_1_that_takes_10_s_is_still_shown", async () => {
    const { gateway } = fake([{ after: 10_000, answer: JSON.stringify({ reply: DRAFT }) }], null);
    const { value } = await timed(() => gateway.writeRestReply(INPUT));
    expect(value).toEqual({ source: "generated", text: DRAFT });
  });

  it("test_524_ac2_on_round_10_the_review_is_skipped_and_call_1_keeps_the_whole_12_s", async () => {
    const slow = fake([{ after: 10_000, answer: JSON.stringify({ reply: DRAFT }) }], REVIEW_ROW);
    const shown = await timed(() => slow.gateway.writeRestReply({ ...INPUT, lastRound: true }));
    expect(shown.value).toMatchObject({ source: "generated", text: DRAFT });
    expect(slow.startedAt).toEqual([0]);

    const hung = fake(["hang"], REVIEW_ROW);
    const failed = await timed(() => hung.gateway.writeRestReply({ ...INPUT, lastRound: true }));
    expect(failed.value).toEqual({ source: "failed", reason: "timeout" });
    expect(failed.elapsed).toBeGreaterThanOrEqual(12_000);
  });
});
