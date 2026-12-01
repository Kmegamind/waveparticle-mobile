import type { PauseCategory } from "@/lib/content/pause-snag";
import type { SceneTable } from "@/lib/content/scene";

export type GatewayCall =
  | "plan_split"
  | "step_cards"
  | "stuck_story"
  | "pause_predicament"
  | "rest_reply"
  | "rest_reply_review"
  | "free_reply"
  | "return_popup"
  | "closing_line";

export type LineSource = "generated" | "failed";

/**
 * Why a call failed after every attempt within the time limit (NO-BACKUP, FAIL-SCREEN):
 * `request` the provider could not be reached or answered with an error, `timeout` the time limit
 * ran out, `checks` every answer failed the parse or the line checks. No stored text is returned;
 * a screen turns this into the calm failure message with a retry button.
 */
export type GatewayFailureReason = "request" | "timeout" | "checks" | "prompt";

export type GatewayFailure = { source: "failed"; reason: GatewayFailureReason };

export type GatewayLog = {
  call: GatewayCall;
  source: LineSource;
  reason?: GatewayFailureReason;
  rejectedRules: string[];
  latencyMs: number;
  attempts: number;
  /** #552: what the provider answered on the last failed request (HTTP status, "network", "empty"). */
  providerStatus?: number | "network" | "empty";
};

/** One attempt of a call and the rules it failed (empty when it passed); offline runs only (#42). */
export type GatewayAttempt = { call: GatewayCall; attempt: number; rejectedRules: string[] };

export type ModelProvider = (input: { prompt: string; signal: AbortSignal }) => Promise<string>;

export type PlanSplitInput = {
  goal: string;
  totalMinutes: number;
  splitFiner: boolean;
};

export type PlanStep = {
  title: string;
  description: string;
  minutes: number;
};

export type GeneratedPlan = {
  source: "generated";
  title: string;
  steps: PlanStep[];
};

export type PlanSplitResult = GeneratedPlan | GatewayFailure;

/**
 * One Step's cards. No user-written text goes in (#216, US-AI-11): not the Step title, not the
 * Goal. The Story side says where this Step sits in his Story (#43).
 */
export type StepCardsInput = {
  /** The name of the Companion speaking, for the `name` check (#302). Required, no default (#468). */
  companionName: string;
  minutes: number;
  /** Who he is and where, and the Story facts of earlier Steps; never a later Step's facts. */
  facts: string;
  /**
   * The Story facts of this Step only, so the prompt can say what is new (CARD-NEW). An empty
   * string means this Step has no facts of its own. Omitted: `facts` is sent as before.
   */
  stepFacts?: string;
  /** 1-based place of this Step among the Plan's Steps. */
  stepNumber?: number;
  stepCount?: number;
  /** How many story cards follow the opening card (1 to 5, T7). Default: up to 4. */
  storyCards?: number;
  /** The first card is the background card (Step 1; CARD-LENGTH allows it 70 words). */
  background?: boolean;
  /** Key lines this Step must use (US-CON-2). */
  mustUse?: string[];
  forbidTerms?: string[];
  /** One-way lines already shown in this run, oldest first (per-run list, US-AI-8). */
  earlierLines?: string[];
};

export type StepCardsResult =
  | {
      source: "generated";
      cards: string[];
    }
  | GatewayFailure;

/**
 * Call one of the pause message (PAUSE-TWO-CALLS, #56): the stuck story, a short third-person
 * record of what has gone wrong in his own work, built around the category and the prop the code
 * picked (`pickPauseSnag`). It is never an event: it never moves his Story.
 */
export type StuckStoryInput = {
  /** The name of the Companion speaking, for the `name` check (#302). Required, no default (#468). */
  companionName: string;
  /** 1-based number of this Pause in the current Step. From 3 the snag is much harder (F1, PAUSE-3). */
  pauseNumber: number;
  facts: string;
  /** The snag category the code picked (AI_03 section A1). */
  category?: PauseCategory;
  /** The prop the code picked from the scene table; the answer must give it back and use it. */
  prop?: string;
  /**
   * The stuck stories of the earlier Pauses in this Step, oldest first. Used only for the
   * near-repeat check, never put into the prompt: they come from the browser (#216, fix round 1).
   */
  earlierStories?: string[];
  /**
   * When the whole pause message started (ms since the epoch). Both calls share one time limit
   * counted from it, so call two gets only the time call one left (fix round 1). Default: now.
   */
  startedAt?: number;
  /**
   * Every prop the Companion's Stories name. An object among them that is not in this Story's
   * scene table fails `object`, as do the common objects listed in the checks.
   */
  companionProps?: string[];
  forbidTerms?: string[];
  /** One-way lines already shown in this run, oldest first (per-run list, US-AI-8). */
  earlierLines?: string[];
  /** The last card shown in this Step; the stuck story may not reuse its nouns. */
  lastCard?: string;
  /**
   * The Story's one scene table (SCENE-PER-STORY, #64, #65): the prompt offers its pause prop and
   * lists its objects and names; the answer may name no one outside it and use none of its later
   * words.
   */
  scene?: SceneTable;
  /**
   * Every person the Companion's Stories name (`companionPeople`). With `scene`, the answer fails
   * `people` when it names one who is not in this Story's scene table, wherever in the line.
   */
  people?: string[];
};

/**
 * Call two of the pause message (PAUSE-TWO-CALLS, #56): his own words about the predicament of
 * call one's stuck story and his feelings, as plain text (not JSON). This is the message he shows:
 * 1 or 2 sentences and at most 30 words (LEN-PAUSE).
 */
export type PausePredicamentInput = {
  /** The name of the Companion speaking, for the `name` check (#302). Required, no default (#468). */
  companionName: string;
  pauseNumber: number;
  facts: string;
  /** The stuck story that call one returned. */
  story: string;
  /** The prop of call one; the last-card noun rule ignores it. */
  prop?: string;
  /** Every prop the Companion's Stories name, for the `object` rule (as in call one). */
  companionProps?: string[];
  /** As in call one: for checks only, never in the prompt. */
  earlierStories?: string[];
  /** As in call one: the start of the whole pause message, for the shared time limit. */
  startedAt?: number;
  forbidTerms?: string[];
  /** One-way lines already shown in this run, oldest first (per-run list, US-AI-8). */
  earlierLines?: string[];
  lastCard?: string;
  scene?: SceneTable;
  people?: string[];
};

export type StuckStoryResult =
  { source: "generated"; prop: string; story: string } | GatewayFailure;

export type RestReplyInput = {
  /** The name of the Companion speaking, for the `name` check (#302). Required, no default (#468). */
  companionName: string;
  userMessage: string;
  facts: string;
  /** Words from after his date (the Story's forbidden terms); a reply that uses one is generated again. */
  forbidTerms?: string[];
  /**
   * Every message the person typed in this rest chat, the current one included. A later word that
   * the person typed himself does not fail the reply (CHAT-USER-WORD).
   */
  userTexts?: string[];
  /**
   * Facts from later in the Story: the spoiler words of the parts the person has not reached
   * (CHAT-SPOILER-CHECK, #60). Whole words, any case.
   */
  laterFacts?: string[];
  /** The Story's scene table later words (#60). Whole words with their exact capitals. */
  laterWords?: string[];
  /**
   * The reply to the person's tenth message in this Pause (REST-ROUND-10, #518): call one's prompt
   * gets the added instruction `REST_LAST_ROUND_INSTRUCTION`, and call two is not made.
   */
  lastRound?: boolean;
};

/**
 * The second rest chat call (#517, REST-TWO-CALLS): the rest call's input and call one's reply,
 * which the review prompt reads as `{{draft}}` and returns unchanged or rewritten.
 */
export type RestReviewInput = RestReplyInput & { draft: string };

/**
 * One reply in the free chat with a Companion (FREE-CHAT, #519): outside the session, after the
 * event, looking back. One call, `free_reply`, with its own checks (#545: JSON, not empty, no
 * Chinese characters, failure wording or AI words, a silent length safeguard; none of the rest
 * chat's line rules) and the spoiler check with CHAT-USER-WORD. The spoiler words are those of his stories after
 * the "Last seen" story; after his last story there are none. No round limit and no counter.
 */
export type FreeReplyInput = {
  /**
   * The name of the Companion speaking: the prompt's `{{name}}` and the cleanup of his own-name
   * label (the free chat has no `name` check, #545). Required, no default (#468).
   */
  companionName: string;
  userMessage: string;
  /** Who he is (in the Last seen story), the place, its goal sentence and the era rule. */
  facts: string;
  /** The place of the Last seen story ("Last seen: <place>"). */
  place?: string;
  /** His stories up to and including the Last seen one, one line each: "Title: goal sentence". */
  storySoFar?: string;
  /** True when the Last seen story is his last one: he knows his whole life. */
  wholeLife?: boolean;
  /** The saved conversation before this message, oldest first, at most a few messages. */
  history?: { from: "you" | "him"; text: string }[];
  /** Words from after his date (the Last seen story's forbidden terms). */
  forbidTerms?: string[];
  /** Everything the person typed in this free chat, the current message included (CHAT-USER-WORD). */
  userTexts?: string[];
  /** The spoiler words of the stories after the Last seen story; any case, whole words. */
  laterFacts?: string[];
  /** Their scene tables' later words and names; exact capitals, whole words. */
  laterWords?: string[];
};

/** Why the return pop-up opens: Back from the rest conversation, or back after an absence (R1). */
export type ReturnTrigger = "rest" | "absence";

export type ReturnPopupInput = {
  /** The name of the Companion speaking, for the `name` check (#302). Required, no default (#468). */
  companionName: string;
  trigger: ReturnTrigger;
  facts: string;
  awayMinutes: number;
  forbidTerms?: string[];
  /** One-way lines already shown in this run, oldest first (per-run list, US-AI-8). */
  earlierLines?: string[];
};

export type LineResult =
  | {
      source: "generated";
      text: string;
    }
  | GatewayFailure;

/**
 * The closing call at the end of a run (#258, #41, END-TONE): what happened to him that day and
 * how he feels, plus one thing he still carries. Built from the story only, never from user text.
 */
export type ClosingLineInput = {
  /** The name of the Companion speaking, for the `name` check (#302). Required, no default (#468). */
  companionName: string;
  /** Who he is, the place, the story's goal sentence and the facts of the run. */
  facts: string;
  /** The facts of the last moment of the run. */
  lastMoment: string;
  forbidTerms?: string[];
  /** One-way lines already shown in this run, oldest first (per-run list, US-AI-8). */
  earlierLines?: string[];
};

export type ClosingLineResult =
  { source: "generated"; closingLine: string; carryLine: string } | GatewayFailure;

export type ModelGateway = {
  splitPlan(input: PlanSplitInput): Promise<PlanSplitResult>;
  writeStepCards(input: StepCardsInput): Promise<StepCardsResult>;
  writeStuckStory(input: StuckStoryInput): Promise<StuckStoryResult>;
  writePausePredicament(input: PausePredicamentInput): Promise<LineResult>;
  writeRestReply(input: RestReplyInput): Promise<LineResult>;
  /** FREE-CHAT (#519): his reply in the free chat, or a failure with no text. */
  writeFreeReply(input: FreeReplyInput): Promise<LineResult>;
  writeReturnPopup(input: ReturnPopupInput): Promise<LineResult>;
  writeClosingLine(input: ClosingLineInput): Promise<ClosingLineResult>;
};

/** `stuck_story` is call one (third person); `pause_message` is call two, the message he shows. */
export type CompanionKind =
  | "step_card"
  | "background_card"
  | "stuck_story"
  | "pause_message"
  | "rest_reply"
  | "return_popup"
  | "closing_line";
