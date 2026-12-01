import type { PromptKey, PromptRow, PromptSource } from "@/lib/prompts/repository";
import { placeholderNames, renderPrompt, type PromptValue } from "@/lib/prompts/template";
import {
  allowUserWords,
  checkCompanionLine,
  checkFreeLine,
  checkPlan,
  mentionsWord,
  MissingCompanionNameError,
  readLineLimits,
  requireCompanionName,
  type LineLimits,
} from "./checks";
import { laterWordHits, unseenPeople } from "@/lib/content/scene";
import { PAUSE_CATEGORIES, type PauseCategory } from "@/lib/content/pause-snag";
import {
  eventVerbs,
  propRules,
  unlistedObjects,
  unlistedPlaces,
  withoutProp,
} from "./pause-checks";
import { ProviderRequestError, providerStatusOf, type ProviderStatus } from "./http";
import { REST_LAST_ROUND_INSTRUCTION } from "./rest-round";
import { checkRunList, reusesCardNouns } from "./run-list";
import type {
  GatewayCall,
  GatewayFailure,
  GatewayFailureReason,
  GatewayAttempt,
  GatewayLog,
  LineResult,
  ModelGateway,
  ModelProvider,
  PausePredicamentInput,
  PlanSplitInput,
  PlanSplitResult,
  RestReplyInput,
  RestReviewInput,
  ReturnPopupInput,
  ClosingLineInput,
  ClosingLineResult,
  FreeReplyInput,
  ReturnTrigger,
  StepCardsInput,
  StepCardsResult,
  StuckStoryInput,
  StuckStoryResult,
} from "./types";

/** Waiting time limit for one call, all attempts included. The real value is set by testing (TIME-LIMIT). */
export const DEFAULT_TIME_LIMIT_MS = 12_000;
/**
 * The goal split's own limit (#552): a finer plan is long, and two tries did not fit in 12 s on
 * prod. Used when no `timeLimitMs` is given; `planSplitTimeLimitMs` sets it on its own.
 */
export const PLAN_SPLIT_TIME_LIMIT_MS = 30_000;
/** Part of the rest chat time limit kept for call 2, the review, when one is active (#524). */
export const REST_REVIEW_RESERVE_MS = 4_000;
/** Most attempts per call within the time limit, so a provider that fails at once is not hammered. */
export const DEFAULT_MAX_ATTEMPTS = 3;

/** A failed attempt may carry a hint for the retry: Story words to avoid, never user text. */
type Attempt<T> = { ok: true; value: T } | { ok: false; rejectedRules: string[]; hint?: string };

/**
 * Thrown while a prompt is built from a row that cannot be used: an unknown placeholder, or a
 * parameter that is missing or of the wrong kind. The call then fails like a missing prompt.
 */
class PromptRowError extends Error {
  /** What is wrong with the row, in words the admin shows (#308). */
  readonly problems: string[];
  constructor(problems: string[]) {
    super(problems.join(" "));
    this.problems = problems;
  }
}

const missing = (path: string) => new PromptRowError([`Missing or unusable setting: ${path}.`]);

function text(row: PromptRow, name: string): string {
  const texts = row.params.text;
  const value =
    typeof texts === "object" && texts !== null ? (texts as Record<string, unknown>)[name] : null;
  if (typeof value !== "string") throw missing(`text.${name}`);
  return value;
}

function count(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw missing(path);
  return value;
}

function checks(row: PromptRow): Record<string, unknown> {
  const value = row.params.checks;
  if (typeof value !== "object" || value === null) throw missing("checks");
  return value as Record<string, unknown>;
}

function lineLimits(value: unknown, path: string): LineLimits {
  const limits = readLineLimits(value);
  if (!limits) throw missing(path);
  return limits;
}

/**
 * Fills a template. An unknown placeholder fails the row, naming every unknown name once;
 * `where` says which template it was ("the prompt" or a text setting).
 */
function fill(template: string, values: Record<string, PromptValue>, where = "the prompt"): string {
  try {
    return renderPrompt(template, values);
  } catch {
    const unknown = placeholderNames(template).filter((name) => !Object.hasOwn(values, name));
    throw new PromptRowError(
      unknown.length > 0
        ? unknown.map((name) => `Unknown {{${name}}} in ${where}.`)
        : ["The prompt cannot be built."],
    );
  }
}

function render(row: PromptRow, values: Record<string, PromptValue>): string {
  return fill(row.body, values);
}

/** Plain reasons added to the prompt on a retry, from the retry_hints row. Rule ids only. */
function retryPrompt(prompt: string, rejectedRules: string[], hints: PromptRow): string {
  const fixesByRule = hints.params.fixes;
  const known =
    typeof fixesByRule === "object" && fixesByRule !== null
      ? (fixesByRule as Record<string, unknown>)
      : {};
  const fixes = [
    ...new Set(
      rejectedRules
        .map((rule) => known[rule])
        .filter((fix): fix is string => typeof fix === "string" && fix.length > 0),
    ),
  ];
  if (fixes.length === 0) return prompt;
  return `${prompt}\n\n${render(hints, { fixes: fixes.join(" ") })}`;
}

class TimeLimitError extends Error {}

function withinTime<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeLimitError("timeout")), Math.max(0, timeoutMs));
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function createModelGateway(options: {
  provider: ModelProvider;
  /**
   * Where the prompts come from (#282): the database through `getActivePrompt` on the server,
   * the seed files in tests. A missing prompt fails the call; there is no default prompt.
   */
  prompts: PromptSource;
  /** Waiting time limit for one call, all attempts included (default 12 s). */
  timeLimitMs?: number;
  /** The goal split's limit (default 30 s, or `timeLimitMs` when only that is given). */
  planSplitTimeLimitMs?: number;
  /** Most attempts per call within the time limit (default 3). */
  maxAttempts?: number;
  log?: (event: GatewayLog) => void;
  /**
   * Called after every attempt with the rules that attempt failed (empty when it passed). Only the
   * offline runs use it (#42), to count what the checks caught before a retry. Rule ids only.
   */
  onAttempt?: (event: GatewayAttempt) => void;
}): ModelGateway {
  const timeLimitMs = options.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
  const planSplitTimeLimitMs =
    options.planSplitTimeLimitMs ?? options.timeLimitMs ?? PLAN_SPLIT_TIME_LIMIT_MS;
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);
  const log = options.log ?? (() => undefined);
  /** `onAttempt` can never change a result: whatever it throws is ignored (#42). */
  const report = (event: GatewayAttempt) => {
    try {
      options.onAttempt?.(event);
    } catch {
      // Ignored on purpose.
    }
  };

  /**
   * One pipeline for every call: generate, parse, clean, check. A failed answer is generated again
   * with the failure reason until it passes, the attempts run out or the time limit ends. A line is
   * returned only after it passed; otherwise the result is an explicit failure with no text.
   */
  async function run<T extends { source: "generated" }>(
    call: GatewayCall,
    key: PromptKey,
    build: (row: PromptRow) => { prompt: string; accept: (raw: string) => Attempt<T> },
    startedAt?: number,
    reserve?: Promise<number>,
  ): Promise<T | GatewayFailure> {
    const started = Date.now();
    // Calls that make one message together (the two pause calls) share one time limit, counted
    // from when the message started (TIME-LIMIT, fix round 1 of #386).
    const limit = call === "plan_split" ? planSplitTimeLimitMs : timeLimitMs;
    let deadline = Math.min(started, startedAt ?? started) + limit;
    if (deadline <= started) {
      log({
        call,
        source: "failed",
        reason: "timeout",
        rejectedRules: ["timeout"],
        latencyMs: 0,
        attempts: 0,
      });
      return { source: "failed", reason: "timeout" };
    }
    // The prompt and the retry hints are read and built before any model call. If either is
    // missing or cannot be used, the call fails here: no model call, no stored line (NO-BACKUP).
    let prompt: string;
    let accept: (raw: string) => Attempt<T>;
    let hints: PromptRow;
    try {
      // Reading the prompts counts against the call's time limit: a stalled read ends in the
      // failure screen, not in a page that waits forever.
      const [row, hintsRow, reserved] = await withinTime(
        Promise.all([options.prompts(key), options.prompts("retry_hints"), reserve ?? 0]),
        deadline - Date.now(),
      );
      // #524: time kept for the review call, known once its row is read.
      deadline -= reserved;
      if (!row || !hintsRow) throw new PromptRowError([key]);
      ({ prompt, accept } = build(row));
      hints = hintsRow;
      retryPrompt("", ["parse"], hints);
    } catch (error) {
      // #468: a Companion call without the speaking Companion's name is not checked against
      // anyone else. It fails before any model call; the log names the reason (`companion_name`),
      // which the server gateway writes as a `model_call_failed` error (#135).
      const noName = error instanceof MissingCompanionNameError;
      log({
        call,
        source: "failed",
        reason: "prompt",
        rejectedRules: noName ? ["companion_name"] : [],
        latencyMs: Date.now() - started,
        attempts: 0,
      });
      return { source: "failed", reason: "prompt" };
    }
    let rejectedRules: string[] = [];
    // #552: every rule any attempt failed, so a timeout after a refused attempt still names it.
    const failedRules: string[] = [];
    const noteRules = (rules: string[]) => {
      for (const rule of rules) if (!failedRules.includes(rule)) failedRules.push(rule);
    };
    let providerStatus: ProviderStatus | undefined;
    let reason: GatewayFailureReason = "request";
    let attempts = 0;
    let nextPrompt = prompt;
    const wordHints: string[] = [];

    while (attempts < maxAttempts) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        reason = "timeout";
        noteRules(["timeout"]);
        break;
      }
      attempts += 1;
      const controller = new AbortController();
      try {
        const raw = await withTimeout(
          options.provider({ prompt: nextPrompt, signal: controller.signal }),
          remaining,
          controller,
        );
        const parsed = accept(raw);
        report({ call, attempt: attempts, rejectedRules: parsed.ok ? [] : parsed.rejectedRules });
        if (parsed.ok) {
          log({
            call,
            source: "generated",
            rejectedRules,
            latencyMs: Date.now() - started,
            attempts,
          });
          return parsed.value;
        }
        rejectedRules = parsed.rejectedRules;
        noteRules(rejectedRules);
        reason = "checks";
        const retry = retryPrompt(prompt, rejectedRules, hints);
        // The Story words named so far stay in every later retry (cumulative hint).
        if (parsed.hint && !wordHints.includes(parsed.hint)) wordHints.push(parsed.hint);
        nextPrompt = wordHints.length > 0 ? `${retry}\n${wordHints.join("\n")}` : retry;
      } catch (error) {
        controller.abort();
        reason = error instanceof TimeLimitError ? "timeout" : "request";
        rejectedRules = [reason];
        noteRules(rejectedRules);
        providerStatus = providerStatusOf(error) ?? providerStatus;
        report({ call, attempt: attempts, rejectedRules: [reason] });
        nextPrompt = prompt;
        if (reason === "timeout") break;
      }
    }

    log({
      call,
      source: "failed",
      reason,
      rejectedRules: failedRules,
      latencyMs: Date.now() - started,
      attempts,
      ...(providerStatus === undefined ? {} : { providerStatus }),
    });
    return { source: "failed", reason };
  }

  /**
   * The rest chat reply (REST-TWO-CALLS, #517). Call one (`rest_reply`) runs exactly as before:
   * generated again with the failure reason until it passes, the attempts run out or the time
   * limit ends; a failure is returned as is (the failure message with Retry). When it passes and
   * `rest_reply_review` has an active version, call two reads that reply as `{{draft}}` and returns
   * it unchanged or rewritten. Both calls share one time limit counted from when the message
   * started: call one may use all of it, call two gets one attempt in the time call one left.
   * Call two's reply is shown only when it passes the review row's checks and every check of call
   * one (the rest_reply limits, AI-6, CHAT-USER-WORD, CHAT-SPOILER-CHECK); otherwise call one's
   * reply is shown. With no active `rest_reply_review` nothing is added: one call, as before.
   */
  async function restReply(input: RestReplyInput): Promise<LineResult> {
    const startedAt = Date.now();
    // Started together with call one's own prompt read, so it shares that read and its cache:
    // with no active review, the rest chat makes no extra read after call one (fix round 1, I-1).
    const reviewRow = options.prompts("rest_reply_review").then(
      (row) => row,
      () => null,
    );
    const first: { accept?: (raw: string) => Attempt<Generated<LineResult>> } = {};
    // #524: with an active review, call one (retries included) gets the limit minus 4 s, which
    // call two keeps. With none, or on round 10 (no review), call one keeps the whole limit.
    const reserve = input.lastRound
      ? undefined
      : reviewRow.then((row) =>
          row && row.key === "rest_reply_review"
            ? Math.min(REST_REVIEW_RESERVE_MS, Math.floor(timeLimitMs / 3))
            : 0,
        );
    const draft = await run(
      "rest_reply",
      "rest_reply",
      (row) => {
        const built = BUILDERS.rest_reply(row, input);
        first.accept = built.accept;
        return built;
      },
      startedAt,
      reserve,
    );
    if (draft.source !== "generated" || !first.accept) return draft;
    // REST-ROUND-10 (owner decision 2026-11-28): the tenth reply is call one only, so the ending
    // that his work is going to fail is kept as written.
    if (input.lastRound) return draft;
    return reviewRestReply(input, reviewRow, draft, startedAt + timeLimitMs, first.accept);
  }

  async function reviewRestReply(
    input: RestReplyInput,
    reviewRow: Promise<PromptRow | null>,
    draft: Generated<LineResult>,
    deadline: number,
    acceptDraft: (raw: string) => Attempt<Generated<LineResult>>,
  ): Promise<LineResult> {
    const call: GatewayCall = "rest_reply_review";
    const started = Date.now();
    const failed = (reason: GatewayFailureReason, rejectedRules: string[], attempts: number) => {
      log({
        call,
        source: "failed",
        reason,
        rejectedRules,
        latencyMs: Date.now() - started,
        attempts,
      });
      return draft;
    };
    let row: PromptRow | null;
    try {
      row = await withinTime(reviewRow, deadline - started);
    } catch {
      // The review prompt could not be read in time: call one's reply, which passed its checks.
      return draft;
    }
    // No active version: the rest chat stays one call, exactly as before (REST-TWO-CALLS).
    // A row of another key (a prompt source that ignores the key) never turns call two on.
    if (!row || row.key !== "rest_reply_review") return draft;
    let built: Built<Generated<LineResult>>;
    try {
      built = BUILDERS.rest_reply_review(row, { ...input, draft: draft.text });
    } catch {
      return failed("prompt", [], 0);
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) return failed("timeout", ["timeout"], 0);
    const controller = new AbortController();
    try {
      const raw = await withTimeout(
        options.provider({ prompt: built.prompt, signal: controller.signal }),
        remaining,
        controller,
      );
      const reviewed = built.accept(raw);
      // The final reply passes every check of call one too, so a review row cannot loosen them.
      const final = reviewed.ok
        ? acceptDraft(JSON.stringify({ reply: reviewed.value.text }))
        : reviewed;
      report({ call, attempt: 1, rejectedRules: final.ok ? [] : final.rejectedRules });
      if (!final.ok) return failed("checks", final.rejectedRules, 1);
      log({
        call,
        source: "generated",
        rejectedRules: [],
        latencyMs: Date.now() - started,
        attempts: 1,
      });
      return final.value;
    } catch (error) {
      controller.abort();
      const reason = error instanceof TimeLimitError ? "timeout" : "request";
      report({ call, attempt: 1, rejectedRules: [reason] });
      return failed(reason, [reason], 1);
    }
  }

  return {
    splitPlan: (input): Promise<PlanSplitResult> =>
      run("plan_split", "plan_split", (row) => BUILDERS.plan_split(row, input)),
    writeStepCards: (input): Promise<StepCardsResult> =>
      run("step_cards", "step_cards", (row) => BUILDERS.step_cards(row, input)),
    writeStuckStory: (input): Promise<StuckStoryResult> =>
      run("stuck_story", "stuck_story", (row) => BUILDERS.stuck_story(row, input), input.startedAt),
    writePausePredicament: (input): Promise<LineResult> =>
      run(
        "pause_predicament",
        "pause_predicament",
        (row) => BUILDERS.pause_predicament(row, input),
        input.startedAt,
      ),
    writeRestReply: (input): Promise<LineResult> => restReply(input),
    // FREE-CHAT (#519): one call, generated again with the failure reason until it passes.
    writeFreeReply: (input): Promise<LineResult> =>
      run("free_reply", "free_reply", (row) => BUILDERS.free_reply(row, input)),
    writeReturnPopup: (input): Promise<LineResult> =>
      run("return_popup", "return_popup", (row) => BUILDERS.return_popup(row, input)),
    writeClosingLine: (input): Promise<ClosingLineResult> =>
      run("closing_line", "closing_line", (row) => BUILDERS.closing_line(row, input)),
  };
}

type Built<T> = { prompt: string; accept: (raw: string) => Attempt<T> };
type Generated<R> = Extract<R, { source: "generated" }>;

/**
 * How each key's prompt is built from its row and checked (#282). The live calls and the admin's
 * publish check (`promptRowProblems`, #308) use these same builders, so they refuse the same rows.
 */
const BUILDERS = {
  plan_split(row: PromptRow, input: PlanSplitInput): Built<Generated<PlanSplitResult>> {
    // #552: no `checks` setting is read, so a row without one is valid; the plan has no limits.
    return {
      prompt: planPrompt(input, row),
      accept: (raw) => {
        const parsed = parseModelJson(raw);
        if (parsed === null) return { ok: false, rejectedRules: ["parse"] };
        const checked = checkPlan(parsed, input.totalMinutes);
        if (!checked.ok) return checked;
        return { ok: true, value: checked.plan };
      },
    };
  },
  step_cards(row: PromptRow, input: StepCardsInput): Built<Generated<StepCardsResult>> {
    requireCompanionName(input.companionName, "step_cards");
    const rules = cardRules(row);
    return {
      prompt: stepCardPrompt(input, row, rules),
      accept: (raw) => acceptCards(raw, input, rules),
    };
  },
  stuck_story(row: PromptRow, input: StuckStoryInput): Built<Generated<StuckStoryResult>> {
    requireCompanionName(input.companionName, "stuck_story");
    const limits = lineLimits(checks(row), "checks");
    return {
      prompt: stuckPrompt(input, row),
      accept: (raw) => acceptStuckStory(raw, input, limits),
    };
  },
  pause_predicament(row: PromptRow, input: PausePredicamentInput): Built<Generated<LineResult>> {
    requireCompanionName(input.companionName, "pause_predicament");
    const limits = lineLimits(checks(row), "checks");
    return {
      prompt: predicamentPrompt(input, row),
      accept: (raw) => acceptPredicament(raw, input, limits),
    };
  },
  rest_reply(row: PromptRow, input: RestReplyInput): Built<Generated<LineResult>> {
    requireCompanionName(input.companionName, "rest_reply");
    const limits = lineLimits(checks(row), "checks");
    return {
      prompt: restPrompt(input, row),
      accept: (raw) => acceptRestReply(raw, input, limits),
    };
  },
  rest_reply_review(row: PromptRow, input: RestReviewInput): Built<Generated<LineResult>> {
    requireCompanionName(input.companionName, "rest_reply_review");
    const limits = lineLimits(checks(row), "checks");
    return {
      prompt: restReviewPrompt(input, row),
      accept: (raw) => acceptRestReply(raw, input, limits),
    };
  },
  free_reply(row: PromptRow, input: FreeReplyInput): Built<Generated<LineResult>> {
    requireCompanionName(input.companionName, "free_reply");
    // #545: no `checks` setting is read, so a row without one is valid; no line limits apply.
    return {
      prompt: freePrompt(input, row),
      accept: (raw) => acceptFreeReply(raw, input),
    };
  },
  return_popup(row: PromptRow, input: ReturnPopupInput): Built<Generated<LineResult>> {
    requireCompanionName(input.companionName, "return_popup");
    const limits = lineLimits(checks(row), "checks");
    return {
      prompt: returnPrompt(input, row),
      accept: (raw) =>
        acceptLine(
          raw,
          "returnLine",
          "return_popup",
          input.forbidTerms ?? [],
          limits,
          { earlierLines: input.earlierLines ?? [] },
          input.companionName,
        ),
    };
  },
  closing_line(row: PromptRow, input: ClosingLineInput): Built<Generated<ClosingLineResult>> {
    requireCompanionName(input.companionName, "closing_line");
    const limits = lineLimits(checks(row), "checks");
    return {
      prompt: closingPrompt(input, row),
      accept: (raw) => acceptClosing(raw, input, limits),
    };
  },
};

/** Inputs that reach every branch of each builder: each optional line and each chosen text. */
const CHECK_CASES: {
  [K in Exclude<PromptKey, "retry_hints" | "safety_classifier">]: Parameters<
    (typeof BUILDERS)[K]
  >[1][];
} = {
  plan_split: [
    { goal: "g", totalMinutes: 30, splitFiner: true },
    { goal: "g", totalMinutes: 30, splitFiner: false },
  ],
  step_cards: [
    {
      companionName: "C",
      minutes: 10,
      facts: "f",
      storyCards: 2,
      background: true,
      stepFacts: "s",
      stepNumber: 1,
      stepCount: 2,
      mustUse: ["m"],
    },
    { companionName: "C", minutes: 10, facts: "f", background: false },
    { companionName: "C", minutes: 10, facts: "f", stepFacts: "" },
  ],
  stuck_story: [
    { companionName: "C", pauseNumber: 1, facts: "f" },
    { companionName: "C", pauseNumber: 1000, facts: "f", earlierStories: ["s"] },
    ...PAUSE_CATEGORIES.map((category) => ({
      companionName: "C",
      pauseNumber: 1,
      facts: "f",
      category,
      prop: "o",
      scene: { present: ["p"], allowedWords: ["a"], props: ["o"], pauseProp: "o", laterWords: [] },
    })),
  ],
  pause_predicament: [
    { companionName: "C", pauseNumber: 1, facts: "f", story: "s" },
    {
      companionName: "C",
      pauseNumber: 1000,
      facts: "f",
      story: "s",
      earlierStories: ["e"],
      scene: { present: ["p"], allowedWords: ["a"], props: ["o"], pauseProp: "o", laterWords: [] },
    },
  ],
  rest_reply: [{ companionName: "C", facts: "f", userMessage: "u" }],
  rest_reply_review: [{ companionName: "C", facts: "f", userMessage: "u", draft: "d" }],
  free_reply: [
    { companionName: "C", facts: "f", userMessage: "u" },
    {
      companionName: "C",
      facts: "f",
      userMessage: "u",
      place: "p",
      storySoFar: "s",
      wholeLife: true,
      history: [{ from: "you", text: "h" }],
    },
  ],
  return_popup: [
    { companionName: "C", trigger: "rest", facts: "f", awayMinutes: 5 },
    { companionName: "C", trigger: "absence", facts: "f", awayMinutes: 60 },
  ],
  closing_line: [{ companionName: "C", facts: "f", lastMoment: "l" }],
};

/**
 * Why the gateway would refuse this prompt row, in words; empty when every call that uses it can
 * build its prompt (#308 AC7). An unknown `{{name}}` and a missing or unusable setting are
 * reported. Publish and roll back in the admin refuse a row with any problem.
 */
export function promptRowProblems(row: PromptRow): string[] {
  const problems: string[] = [];
  const attempt = (build: () => unknown) => {
    try {
      build();
    } catch (error) {
      const found =
        error instanceof PromptRowError ? error.problems : ["The prompt cannot be built."];
      for (const problem of found) if (!problems.includes(problem)) problems.push(problem);
    }
  };
  if (row.key === "retry_hints") {
    attempt(() => render(row, { fixes: "x" }));
    return problems;
  }
  if (row.key === "safety_classifier") {
    // The safety classifier (#117) fills only the message and up to two earlier messages.
    attempt(() => render(row, { text: "x", prev_1: "x", prev_2: "x" }));
    return problems;
  }
  const key = row.key;
  for (const input of CHECK_CASES[key]) {
    attempt(() => (BUILDERS[key] as (row: PromptRow, input: unknown) => unknown)(row, input));
  }
  return problems;
}

/** The runtime calls the prompt lab can build and check (#476): every key with a builder. */
export type LabCallKey = keyof typeof BUILDERS;
export const LAB_CALL_KEYS = Object.keys(BUILDERS) as LabCallKey[];
export const isLabCallKey = (key: unknown): key is LabCallKey =>
  typeof key === "string" && Object.hasOwn(BUILDERS, key);

export type LabCall =
  | {
      ok: true;
      prompt: string;
      check: (raw: string) => { passed: boolean; failedRules: string[] };
    }
  | { ok: false; problems: string[] };

/**
 * The prompt lab's Run (#476, FR-AILAB-1): builds one runtime call's prompt from a prompt row (the
 * published or a draft version, or a pasted text with the published version's settings) and the
 * call's input (from a sample), and checks an answer with the same parse and line checks as the
 * live call. One answer, no retry: the lab shows what the model gave and which checks failed.
 */
export function buildLabCall(key: LabCallKey, row: PromptRow, input: unknown): LabCall {
  try {
    const build = BUILDERS[key] as (row: PromptRow, input: unknown) => Built<unknown>;
    const built = build(row, input);
    return {
      ok: true,
      prompt: built.prompt,
      check: (raw) => {
        const attempt = built.accept(raw);
        return attempt.ok
          ? { passed: true, failedRules: [] }
          : { passed: false, failedRules: attempt.rejectedRules };
      },
    };
  } catch (error) {
    if (error instanceof PromptRowError) return { ok: false, problems: error.problems };
    if (error instanceof MissingCompanionNameError) {
      return { ok: false, problems: ["The sample has no Companion name."] };
    }
    return { ok: false, problems: ["The prompt cannot be built."] };
  }
}

/** The step_cards row's card counts and limits (T7, CARD-LENGTH). */
type CardRules = {
  maxStoryCards: number;
  defaultCards: number;
  stepCard: LineLimits;
  backgroundCard: LineLimits;
};

function cardRules(row: PromptRow): CardRules {
  const values = checks(row);
  return {
    maxStoryCards: count(values.max_story_cards, "checks.max_story_cards"),
    defaultCards: count(values.default_cards, "checks.default_cards"),
    stepCard: lineLimits(values.step_card, "checks.step_card"),
    backgroundCard: lineLimits(values.background_card, "checks.background_card"),
  };
}

/** The opening card plus at most the Step's story cards (T7); extra cards are dropped. */
function cardLimit(input: StepCardsInput, rules: CardRules): number {
  const story = input.storyCards;
  if (typeof story !== "number" || !Number.isInteger(story) || story < 1) return rules.defaultCards;
  return 1 + Math.min(story, rules.maxStoryCards);
}

function acceptCards(
  raw: string,
  input: StepCardsInput,
  rules: CardRules,
): Attempt<{ source: "generated"; cards: string[] }> {
  const forbidTerms = input.forbidTerms ?? [];
  const earlierLines = input.earlierLines ?? [];
  const parsed = parseModelJson(raw);
  const cards = isRecord(parsed) && Array.isArray(parsed.cards) ? parsed.cards : null;
  if (!cards || cards.length === 0) return { ok: false, rejectedRules: ["parse"] };

  const accepted: string[] = [];
  for (const [position, card] of cards.slice(0, cardLimit(input, rules)).entries()) {
    if (typeof card !== "string") return { ok: false, rejectedRules: ["parse"] };
    const kind = position === 0 && input.background ? "background_card" : "step_card";
    const limits = kind === "background_card" ? rules.backgroundCard : rules.stepCard;
    const checked = checkCompanionLine(card, kind, forbidTerms, limits, input.companionName);
    if (!checked.ok) return checked;
    // Each card is a one-way line: it is checked against the run and the cards before it.
    const runRules = checkRunList(checked.text, [...earlierLines, ...accepted]);
    if (runRules.length > 0) return { ok: false, rejectedRules: runRules };
    accepted.push(checked.text);
  }
  return { ok: true, value: { source: "generated", cards: accepted } };
}

/** `run` is null for the rest reply, which is a conversation turn and not a one-way line. */
function acceptLine(
  raw: string,
  key: string,
  kind: "stuck_story" | "rest_reply" | "return_popup" | "closing_line",
  forbidTerms: string[],
  limits: LineLimits,
  runList: { earlierLines: string[]; lastCard?: string } | null,
  companionName: string,
): Attempt<{ source: "generated"; text: string }> {
  const parsed = parseModelJson(raw);
  const line = isRecord(parsed) ? parsed[key] : undefined;
  if (typeof line !== "string") return { ok: false, rejectedRules: ["parse"] };
  const checked = checkCompanionLine(line, kind, forbidTerms, limits, companionName);
  if (!checked.ok) return checked;
  if (runList) {
    const rules = checkRunList(checked.text, runList.earlierLines);
    if (runList.lastCard && reusesCardNouns(checked.text, runList.lastCard)) {
      rules.push("card_nouns");
    }
    if (rules.length > 0) return { ok: false, rejectedRules: rules };
  }
  return { ok: true, value: { source: "generated", text: checked.text } };
}

/**
 * A rest reply: the line checks, then the Story's words from after his date (whole words, any
 * case, #59 AC4) and the facts from later in the Story (#60): the spoiler words of the parts not
 * reached (any case) and the scene's later words (exact capitals). A word the person typed himself
 * is let through (CHAT-USER-WORD). A failed answer names the matched words in its retry, so the
 * next attempt can avoid them (they are Story data, never the person's text).
 */
function acceptRestReply(
  raw: string,
  input: RestReplyInput,
  limits: LineLimits,
): Attempt<{ source: "generated"; text: string }> {
  const checked = acceptLine(raw, "reply", "rest_reply", [], limits, null, input.companionName);
  if (!checked.ok) return checked;
  return spoilerCheck(checked.value, input);
}

/**
 * A free chat reply (#545): JSON `{"reply": "..."}`, the free chat's own line checks
 * (`checkFreeLine`, none of the rest chat's line rules), then the same spoiler check as a rest
 * reply.
 */
function acceptFreeReply(
  raw: string,
  input: FreeReplyInput,
): Attempt<{ source: "generated"; text: string }> {
  const parsed = parseModelJson(raw);
  const line = isRecord(parsed) ? parsed.reply : undefined;
  if (typeof line !== "string") return { ok: false, rejectedRules: ["parse"] };
  const checked = checkFreeLine(line, input.companionName);
  if (!checked.ok) return checked;
  return spoilerCheck({ source: "generated", text: checked.text }, input);
}

/**
 * The spoiler check of a rest or free chat reply that passed its line checks (#59 AC4, #60,
 * CHAT-USER-WORD; see `acceptRestReply`).
 */
function spoilerCheck(
  value: { source: "generated"; text: string },
  input: Pick<RestReplyInput, "forbidTerms" | "laterFacts" | "laterWords" | "userTexts">,
): Attempt<{ source: "generated"; text: string }> {
  const checked = { ok: true as const, value };
  const text = value.text;
  const typed = input.userTexts ?? [];
  const anyCase = allowUserWords(
    [...(input.forbidTerms ?? []), ...(input.laterFacts ?? [])],
    typed,
  );
  const exactCase = allowUserWords(input.laterWords ?? [], typed);
  const hits = [
    ...anyCase.filter((word) => mentionsWord(text, word)),
    ...exactCase.filter((word) => mentionsWord(text, word, true)),
  ];
  if (hits.length === 0) return checked;
  const named = [...new Set(hits)].map((word) => `"${word}"`).join(", ");
  return { ok: false, rejectedRules: ["leak"], hint: `Do not use these words: ${named}.` };
}

/** Both lines pass the existing one-way line checks; the carried line may not repeat the closing one. */
function acceptClosing(
  raw: string,
  input: ClosingLineInput,
  limits: LineLimits,
): Attempt<Extract<ClosingLineResult, { source: "generated" }>> {
  const parsed = parseModelJson(raw);
  if (!isRecord(parsed)) return { ok: false, rejectedRules: ["parse"] };
  const earlierLines = input.earlierLines ?? [];
  const closing = acceptLine(
    JSON.stringify({ line: parsed.closing_line }),
    "line",
    "closing_line",
    input.forbidTerms ?? [],
    limits,
    { earlierLines },
    input.companionName,
  );
  if (!closing.ok) return closing;
  const carry = acceptLine(
    JSON.stringify({ line: parsed.carry_line }),
    "line",
    "closing_line",
    input.forbidTerms ?? [],
    limits,
    { earlierLines: [...earlierLines, closing.value.text] },
    input.companionName,
  );
  if (!carry.ok) return carry;
  return {
    ok: true,
    value: { source: "generated", closingLine: closing.value.text, carryLine: carry.value.text },
  };
}

function parseModelJson(raw: string): unknown | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function withTimeout(
  work: Promise<string>,
  timeoutMs: number,
  controller: AbortController,
): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback();
    };
    const timer = setTimeout(() => {
      controller.abort();
      finish(() => reject(new TimeLimitError("timeout")));
    }, timeoutMs);
    work.then(
      (value) => finish(() => resolve(value)),
      // Only the provider's status is kept (#552); any other error text is dropped, so it never
      // reaches a log (it may hold the prompt or the key).
      (error: unknown) => {
        const status = providerStatusOf(error);
        finish(() =>
          reject(status === undefined ? new Error("request") : new ProviderRequestError(status)),
        );
      },
    );
  });
}

function planPrompt(input: PlanSplitInput, row: PromptRow): string {
  return render(row, {
    goal: input.goal,
    totalMinutes: input.totalMinutes,
    splitFiner: text(row, input.splitFiner ? "split_finer_yes" : "split_finer_no"),
  });
}

/** No user-written text goes into this prompt (#216): only the Story side and numbers. */
function stepCardPrompt(input: StepCardsInput, row: PromptRow, rules: CardRules): string {
  const storyCards =
    typeof input.storyCards === "number" && input.storyCards >= 1
      ? Math.min(Math.floor(input.storyCards), rules.maxStoryCards)
      : null;
  const numbered = Boolean(input.stepNumber && input.stepCount);
  // CARD-NEW: without the Step's own facts, `facts` is sent as before; with them, the prompt says
  // what already happened and what is new in this part.
  const split = input.stepFacts !== undefined;
  const somethingNew = split && input.stepFacts!.trim().length > 0;
  return render(row, {
    cardsLine:
      storyCards === null
        ? text(row, "cards_open")
        : fill(text(row, "cards_counted"), { storyCards }, "text.cards_counted"),
    backgroundLine: input.background ? text(row, "background") : null,
    stepNumber: numbered ? input.stepNumber : null,
    stepCount: numbered ? input.stepCount : null,
    mustUse: input.mustUse && input.mustUse.length > 0 ? input.mustUse.join(" ") : null,
    minutes: input.minutes,
    facts: split ? null : input.facts,
    factsBefore: split ? input.facts : null,
    stepFacts: somethingNew ? input.stepFacts : null,
    nothingNew: split && !somethingNew ? text(row, "nothing_new") : null,
  });
}

/** A Pause number that is not a whole number of at least 1 is read as the first Pause. */
function normalPauseNumber(value: number): number {
  return Number.isInteger(value) && value >= 1 ? value : 1;
}

/**
 * The scene table rules of a pause line (#65 AC1): `leak` (a later word, whole words with their
 * capitals) and `people` (a known person who is not in this Story's scene table).
 */
function sceneRules(
  text: string,
  scene: StuckStoryInput["scene"],
  people: string[] | undefined,
): string[] {
  if (!scene) return [];
  const rules: string[] = [];
  if (laterWordHits(text, scene.laterWords).length > 0) rules.push("leak");
  const check = { allowed: [...scene.present, ...scene.allowedWords], people: people ?? [] };
  if (unseenPeople(text, check, { titled: false }).length > 0) rules.push("people");
  return rules;
}

const merged = <T>(attempt: Attempt<T>, rules: string[]): Attempt<T> => {
  if (rules.length === 0) return attempt;
  const earlier = attempt.ok ? [] : attempt.rejectedRules;
  return { ok: false, rejectedRules: [...new Set([...earlier, ...rules])] };
};

/** The offered prop: the one the code picked, or the scene's pause prop when none was passed. */
const offeredProp = (input: StuckStoryInput) => input.prop || input.scene?.pauseProp || null;

/**
 * Call one (#56, AI_03 section A4): `{prop, story}`. Every rule runs on every answer, so a retry
 * names every fix: the line checks (third person, LEN-PAUSE), the offered prop, objects outside
 * the scene table, event verbs, new people and places, later words, and near repeats.
 */
function acceptStuckStory(
  raw: string,
  input: StuckStoryInput,
  limits: LineLimits,
): Attempt<Generated<StuckStoryResult>> {
  const parsed = parseModelJson(raw);
  const story = isRecord(parsed) ? parsed.story : undefined;
  if (!isRecord(parsed) || typeof story !== "string")
    return { ok: false, rejectedRules: ["parse"] };
  const prop = offeredProp(input);
  const checked = checkCompanionLine(
    story,
    "stuck_story",
    input.forbidTerms ?? [],
    limits,
    input.companionName,
  );
  const text = checked.ok ? checked.text : story.trim();
  const rules: string[] = [];
  if (prop) rules.push(...propRules(parsed.prop, text, prop, input.scene?.props));
  if (input.scene) {
    if (unlistedObjects(text, input.scene, input.companionProps).length > 0) rules.push("object");
    if (unlistedPlaces(text, input.scene).length > 0) rules.push("place");
  }
  if (eventVerbs(text).length > 0) rules.push("event");
  rules.push(...sceneRules(text, input.scene, input.people));
  rules.push(
    ...checkRunList(text, [...(input.earlierLines ?? []), ...(input.earlierStories ?? [])]),
  );
  const nounText = prop ? withoutProp(text, prop) : text;
  if (input.lastCard && reusesCardNouns(nounText, input.lastCard)) rules.push("card_nouns");
  const attempt: Attempt<Generated<StuckStoryResult>> = checked.ok
    ? {
        ok: true,
        value: { source: "generated", prop: prop ?? String(parsed.prop ?? ""), story: text },
      }
    : checked;
  return merged(attempt, rules);
}

/**
 * Call two (#56): his words as plain text, not JSON. The line checks in his first person with the
 * LEN-PAUSE limit in code, the scene rules, and the run list; the stuck story it describes is not
 * a repeat of it.
 */
function acceptPredicament(
  raw: string,
  input: PausePredicamentInput,
  limits: LineLimits,
): Attempt<Generated<LineResult>> {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("```")) {
    return { ok: false, rejectedRules: ["plain"] };
  }
  const checked = checkCompanionLine(
    trimmed,
    "pause_message",
    input.forbidTerms ?? [],
    limits,
    input.companionName,
  );
  const text = checked.ok ? checked.text : trimmed;
  const rules = [...sceneRules(text, input.scene, input.people)];
  // AI_03 section A4: the word rules apply to the message he shows too (fix round 1, I1). His own
  // stuck state in the first person ("I can't find", "I have lost my place") is not an event.
  if (eventVerbs(text, { firstPerson: true }).length > 0) rules.push("event");
  if (input.scene) {
    if (unlistedObjects(text, input.scene, input.companionProps).length > 0) rules.push("object");
    if (unlistedPlaces(text, input.scene).length > 0) rules.push("place");
  }
  rules.push(...checkRunList(text, input.earlierLines ?? []));
  const prop = input.prop;
  const nounText = prop ? withoutProp(text, prop) : text;
  if (input.lastCard && reusesCardNouns(nounText, input.lastCard)) rules.push("card_nouns");
  const attempt: Attempt<Generated<LineResult>> = checked.ok
    ? { ok: true, value: { source: "generated", text } }
    : checked;
  return merged(attempt, rules);
}

/** A list for a prompt line; null (the line is left out) when there is nothing in it. */
const listed = (items: string[] | undefined) =>
  items && items.length > 0 ? items.join(", ") : null;

/** The row's words for a snag category (`params.categories`). */
function categoryText(row: PromptRow, category: PauseCategory | undefined): string | null {
  if (!category) return null;
  const categories = row.params.categories;
  const value =
    typeof categories === "object" && categories !== null
      ? (categories as Record<string, unknown>)[category]
      : null;
  if (typeof value !== "string") throw missing(`categories.${category}`);
  return value;
}

function situation(row: PromptRow, pauseNumber: number): string {
  const harderFrom = count(row.params.harder_from_pause, "harder_from_pause");
  return text(row, pauseNumber >= harderFrom ? "situation_harder" : "situation_first");
}

function stuckPrompt(input: StuckStoryInput, row: PromptRow): string {
  const scene = input.scene;
  const pauseNumber = normalPauseNumber(input.pauseNumber);
  return render(row, {
    situation: situation(row, pauseNumber),
    pauseNumber,
    facts: input.facts,
    category: categoryText(row, input.category),
    prop: offeredProp(input),
    // Version 2 of the row names the prop {{pauseProp}}; it gets the offered prop too.
    pauseProp: offeredProp(input),
    props: listed(scene?.props),
    present: listed(scene?.present),
    allowedWords: listed(scene?.allowedWords),
  });
}

function predicamentPrompt(input: PausePredicamentInput, row: PromptRow): string {
  const scene = input.scene;
  const pauseNumber = normalPauseNumber(input.pauseNumber);
  return render(row, {
    situation: situation(row, pauseNumber),
    pauseNumber,
    facts: input.facts,
    story: input.story,
    present: listed(scene?.present),
    allowedWords: listed(scene?.allowedWords),
  });
}

/**
 * Call one of the rest chat. The reply to the tenth message of a Pause gets one added instruction
 * after the prompt (REST-ROUND-10, #518), whichever prompt version is active.
 */
function restPrompt(input: RestReplyInput, row: PromptRow): string {
  const prompt = render(row, { facts: input.facts, userMessage: input.userMessage });
  return input.lastRound ? `${prompt}\n\n${REST_LAST_ROUND_INSTRUCTION}` : prompt;
}

/** Call two of the rest chat (#517): call one's reply is `{{draft}}`. Not made on round 10. */
function restReviewPrompt(input: RestReviewInput, row: PromptRow): string {
  return render(row, { facts: input.facts, userMessage: input.userMessage, draft: input.draft });
}

/** Most saved messages put into `{{history}}` (a silent safeguard, as in the rest chat). */
export const FREE_HISTORY_IN_PROMPT = 6;

/**
 * The free chat reply (FREE-CHAT, #519). Every value the `free_reply` prompt may use; a prompt that
 * names none of them still builds. `{{history}}` is null on the first message, so its line drops.
 */
function freePrompt(input: FreeReplyInput, row: PromptRow): string {
  const history = (input.history ?? [])
    .slice(-FREE_HISTORY_IN_PROMPT)
    .map((message) => `${message.from === "him" ? "He" : "The person"}: ${message.text}`);
  return render(row, {
    name: input.companionName,
    facts: input.facts,
    place: input.place ?? "",
    story_so_far: input.storySoFar ?? "",
    whole_life: input.wholeLife ? "yes" : "no",
    history: history.length > 0 ? history.join("\n") : null,
    userMessage: input.userMessage,
  });
}

const RETURN_SITUATION: Record<ReturnTrigger, string> = {
  rest: "situation_rest",
  absence: "situation_absence",
};

function returnPrompt(input: ReturnPopupInput, row: PromptRow): string {
  return render(row, {
    situation: text(row, RETURN_SITUATION[input.trigger]),
    trigger: input.trigger,
    facts: input.facts,
    awayMinutes: input.awayMinutes,
  });
}

/** The closing line (docs/ai/AI_07 section 4, changed for END-TONE on 2026-11-12). */
function closingPrompt(input: ClosingLineInput, row: PromptRow): string {
  return render(row, { facts: input.facts, lastMoment: input.lastMoment });
}
