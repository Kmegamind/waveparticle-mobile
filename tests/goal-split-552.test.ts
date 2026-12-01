import { describe, expect, it } from "vitest";
import { createModelGateway, type ModelProvider } from "@/lib/model-gateway";
import { DEFAULT_TIME_LIMIT_MS, PLAN_SPLIT_TIME_LIMIT_MS } from "@/lib/model-gateway/gateway";
import { createHttpModelProvider, ProviderRequestError } from "@/lib/model-gateway/http";
import { logGatewayCall } from "@/lib/model-gateway/server";
import type { GatewayLog } from "@/lib/model-gateway/types";
import { createSafetyClassifier } from "@/lib/safety/classifier";
import { safetyLogFields } from "@/lib/safety/server";
import { splitGoal } from "@/lib/prototype/split-goal";
import { seedPromptSource, seedRows } from "./support/seed-prompts";
import { OPPENHEIMER } from "./support/companion";

const goal = "SECRET_GOAL_TEXT";
const apiKey = "SECRET_API_KEY";
const plan = (minutes: number[]) =>
  JSON.stringify({
    title: "Clean the kitchen",
    steps: minutes.map((m, i) => ({ title: `Step ${i + 1}`, description: "Do it", minutes: m })),
  });
const hang: ModelProvider = ({ signal }) =>
  new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("#552 the goal split's own time limit", () => {
  it("test_552_plan_split_gets_30_seconds_and_other_calls_keep_12", () => {
    expect(PLAN_SPLIT_TIME_LIMIT_MS).toBe(30_000);
    expect(DEFAULT_TIME_LIMIT_MS).toBe(12_000);
  });

  it("test_552_a_slow_second_try_within_the_split_limit_gives_a_plan", async () => {
    let calls = 0;
    const provider: ModelProvider = async () => {
      calls += 1;
      if (calls === 1) return "not json";
      await wait(80);
      return plan([10, 20]);
    };
    const gateway = createModelGateway({
      prompts: seedPromptSource(),
      provider,
      timeLimitMs: 40,
      planSplitTimeLimitMs: 1_000,
    });
    const result = await gateway.splitPlan({ goal, totalMinutes: 30, splitFiner: true });
    expect(result.source).toBe("generated");
    // Another call with the same slow answer still ends at the shorter limit.
    const popup = await createModelGateway({
      prompts: seedPromptSource(),
      provider: hang,
      timeLimitMs: 40,
      planSplitTimeLimitMs: 1_000,
    }).writeReturnPopup({
      companionName: OPPENHEIMER,
      trigger: "absence",
      facts: "A quiet room.",
      awayMinutes: 8,
    });
    expect(popup).toEqual({ source: "failed", reason: "timeout" });
  });

  it("test_552_a_split_that_never_answers_still_fails_at_its_limit", async () => {
    const started = Date.now();
    const result = await createModelGateway({
      prompts: seedPromptSource(),
      provider: hang,
      planSplitTimeLimitMs: 60,
    }).splitPlan({ goal, totalMinutes: 30, splitFiner: false });
    expect(result).toEqual({ source: "failed", reason: "timeout" });
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("#552 the plan as shown", () => {
  it("test_552_minutes_adding_to_35_for_30_are_rescaled_to_30", async () => {
    const result = await createModelGateway({
      prompts: seedPromptSource(),
      provider: async () => plan([10, 10, 15]),
    }).splitPlan({ goal, totalMinutes: 30, splitFiner: true });
    if (result.source !== "generated") throw new Error("expected a plan");
    expect(result.steps.map((s) => s.minutes)).toEqual([8, 8, 14]);
  });

  it("test_552_a_long_title_a_dash_and_error_in_a_step_pass", async () => {
    const answer = JSON.stringify({
      title: "Write the whole quarterly report for the team, with every chart",
      steps: [
        {
          title: "Fix the error in the totals — first",
          description: "Later, check them",
          minutes: 30,
        },
      ],
    });
    const result = await createModelGateway({
      prompts: seedPromptSource(),
      provider: async () => answer,
    }).splitPlan({ goal, totalMinutes: 30, splitFiner: false });
    expect(result.source).toBe("generated");
  });

  it("test_552_not_json_or_no_steps_still_fails", async () => {
    for (const answer of ["not json", JSON.stringify({ title: "T", steps: [] })]) {
      const result = await createModelGateway({
        prompts: seedPromptSource(),
        provider: async () => answer,
      }).splitPlan({ goal, totalMinutes: 30, splitFiner: false });
      expect(result).toEqual({ source: "failed", reason: "checks" });
    }
  });

  it("test_552_a_row_without_checks_is_valid_for_plan_split", async () => {
    const row = seedRows().find((r) => r.key === "plan_split")!;
    const hints = seedRows().find((r) => r.key === "retry_hints")!;
    const params = { ...row.params };
    delete params.checks;
    const result = await createModelGateway({
      prompts: async (key) => (key === "plan_split" ? { ...row, params } : hints),
      provider: async () => plan([30]),
    }).splitPlan({ goal, totalMinutes: 30, splitFiner: false });
    expect(result.source).toBe("generated");
  });

  it("test_552_split_goal_rescales_a_plan_that_does_not_add_up", async () => {
    const outcome = await splitGoal(
      { goal: "clean the kitchen", totalMinutes: 30, splitFiner: false },
      {
        env: {
          MODEL_API_KEY: "k",
          MODEL_API_URL: "u",
          MODEL_NAME: "m",
          MODEL_CALL_LIMIT_ENABLED: "0",
        },
        today: "2026-12-01",
        readCounter: () => undefined,
        writeCounter: () => undefined,
        createGateway: () =>
          createModelGateway({ prompts: seedPromptSource(), provider: async () => plan([20, 20]) }),
        safety: async () => ({ action: "none" }) as never,
      },
    );
    if (outcome.status !== "plan") throw new Error(`expected a plan, got ${outcome.status}`);
    expect(outcome.plan.steps.map((s) => s.minutes)).toEqual([15, 15]);
  });
});

describe("#552 failure logs say why", () => {
  it("test_552_a_timeout_after_a_refused_try_keeps_the_refused_rule", async () => {
    const logs: GatewayLog[] = [];
    let calls = 0;
    await createModelGateway({
      prompts: seedPromptSource(),
      log: (event) => logs.push(event),
      planSplitTimeLimitMs: 80,
      provider: (input) => {
        calls += 1;
        return calls === 1 ? Promise.resolve("not json") : hang(input);
      },
    }).splitPlan({ goal, totalMinutes: 30, splitFiner: true });
    expect(logs.at(-1)).toMatchObject({
      call: "plan_split",
      source: "failed",
      reason: "timeout",
      attempts: 2,
      rejectedRules: ["parse", "timeout"],
    });
  });

  it("test_552_the_provider_http_status_is_logged_never_the_body", async () => {
    const logs: GatewayLog[] = [];
    const provider = createHttpModelProvider({
      apiKey,
      apiUrl: "https://model.invalid/v1",
      model: "m",
      fetchImpl: async () => new Response(`rate limited for ${goal}`, { status: 429 }),
    });
    const result = await createModelGateway({
      prompts: seedPromptSource(),
      provider,
      log: (event) => logs.push(event),
    }).splitPlan({ goal, totalMinutes: 30, splitFiner: false });
    expect(result).toEqual({ source: "failed", reason: "request" });
    expect(logs.at(-1)).toMatchObject({ providerStatus: 429, rejectedRules: ["request"] });
    expect(JSON.stringify(logs)).not.toContain(goal);
    expect(JSON.stringify(logs)).not.toContain(apiKey);
  });

  it("test_552_a_request_that_cannot_be_made_is_logged_as_network", async () => {
    const logs: GatewayLog[] = [];
    await createModelGateway({
      prompts: seedPromptSource(),
      log: (event) => logs.push(event),
      provider: createHttpModelProvider({
        apiKey,
        apiUrl: "https://model.invalid/v1",
        model: "m",
        fetchImpl: async () => {
          throw new TypeError("fetch failed");
        },
      }),
    }).splitPlan({ goal, totalMinutes: 30, splitFiner: false });
    expect(logs.at(-1)).toMatchObject({ providerStatus: "network" });
  });

  it("test_552_the_server_log_line_carries_the_status", () => {
    const lines: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => lines.push(args.map(String).join(" "));
    try {
      logGatewayCall({
        call: "plan_split",
        source: "failed",
        reason: "request",
        rejectedRules: ["request"],
        latencyMs: 10,
        attempts: 1,
        providerStatus: 402,
      });
    } finally {
      console.error = original;
    }
    expect(lines.join("\n")).toContain("402");
  });

  it("test_552_the_safety_classifier_failure_names_the_provider_status", async () => {
    const row = seedRows().find((r) => r.key === "safety_classifier")!;
    const outcome = await createSafetyClassifier({
      provider: async () => {
        throw new ProviderRequestError(401);
      },
      prompts: async () => row,
    })({ text: "a goal", previous: [] });
    expect(outcome).toMatchObject({ ok: false, reason: "request", providerStatus: 401 });
    const fields = safetyLogFields({
      kind: "classifier_failed",
      reason: "request",
      providerStatus: 401,
      at: "2026-12-01T00:00:00.000Z",
      position: "goal_input",
      tier: "none",
      lang: "en",
      keywordListVersion: 1,
      classifierPromptVersion: 1,
      layer: "keyword_alone",
      latencyMs: 5,
    } as never);
    expect(fields).toMatchObject({ event: "safety_classifier_failed", providerStatus: 401 });
  });
});
