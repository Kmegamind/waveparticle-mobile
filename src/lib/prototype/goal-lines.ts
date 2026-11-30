import type { CompanionGoalLines, GoalShape, StoryGoalLines } from "@/lib/content/types";

/**
 * The goal dialogue's lines (FLOW 4.3, issues #30, #33, #34, #35, #36; #550 GOAL-LINES-PER-STORY).
 *
 * No Companion's line lives in code (#550). His lines are stored content, written by the story
 * pipeline, imported as drafts and published in the admin:
 * - per story: the opening (`stories.opening`), the reactions to a specific, vague or big Goal and
 *   the splitting lines (`stories.goal_*`);
 * - per Companion: the line after Not sure, the split question and the plan introduction
 *   (`companions.goal_*`).
 * The dialogue shows published lines only. A missing story line shows nothing in its place (no
 * reaction, no splitting slip); a missing Companion line, or a missing opening, shows the neutral
 * app text below, which names no world. The time question and the split-failed screen are app
 * text too.
 */

export type { GoalShape };

export const GOAL_SHAPES: readonly GoalShape[] = ["specific", "vague", "big"];

/** The opening when the story has no published one: the bare question every opening ends with. */
export const NEUTRAL_OPENING = "What are you working on?";

/**
 * #550: the app's own lines where a Companion has none published. They name no world, place or
 * person, state no number of Steps, and keep the dialogue's behaviour (Not sure sets 30 minutes).
 */
export const NEUTRAL_LINES = {
  notSure: "Then thirty minutes.",
  splitQuestion: "Do you want it split fine, or kept in a few broad pieces?",
  planIntro: "Here is a plan. Change anything before you start.",
} as const;

export const TIME_QUESTION = "How long do you have?";

/** His reaction and the time question share one slip, as in prototype v4 (#235). */
export function timeQuestionSlip(reaction: string): string {
  return reaction ? `${reaction} ${TIME_QUESTION}` : TIME_QUESTION;
}

/** The split-failed screen (GD-F). */
export const SPLIT_FAILED_TITLE = "That one wouldn’t split.";

export function splitFailedLine(goal: string): string {
  return `Nothing is lost. Your words are kept: “${goal}”.`;
}

type Random = () => number;

/** One line of a pool at random; "" for an empty pool (nothing is shown then). */
function pick(items: readonly string[], random: Random): string {
  if (items.length === 0) return "";
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

const BIG_WORDS =
  /\b(learn|master|understand|whole|entire|all of|everything|study for (?:the|my) exams?)\b/i;
const VAGUE_WORDS = /\b(stuff|things|something|work|whatever|some)\b/i;

/**
 * Prototype stand-in for the shape classifier (FLOW 4.3 says the model classifies the shape; the
 * gateway has no such call yet). Deterministic and local: the goal text is not sent anywhere.
 */
export function classifyGoalShape(goal: string): GoalShape {
  const text = goal.trim();
  if (BIG_WORDS.test(text)) return "big";
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  if (wordCount < 2 || (wordCount <= 3 && VAGUE_WORDS.test(text))) return "vague";
  return "specific";
}

/**
 * Where the dialogue's lines come from (#550): the current story's published opening and pools,
 * and the Companion's published lines. Plain data, so a server page can pass it to the dialogue.
 */
export type DialogueSource = {
  /** The story's published opening; "" when it has none (or there is no story). */
  opening: string;
  /** The story's published pools; null or absent when none is published. */
  story?: StoryGoalLines | null;
  /** The Companion's published lines; null or absent when none is published. */
  companion?: CompanionGoalLines | null;
};

export type GoalLines = {
  opening: string;
  /** "" means no line: the dialogue shows the time question alone (#543, #550 AC3). */
  reaction: (shape: GoalShape, random?: Random) => string;
  /** "" means no line: no splitting slip is shown (#543, #550 AC3). */
  splittingLine: (random?: Random) => string;
  notSure: string;
  splitQuestion: string;
  planIntro: string;
};

/**
 * The dialogue's lines for one Companion on one story (#550). Every Companion, the default one
 * included, gets the same rule: the story's published opening (the neutral question when it has
 * none, never "Not written yet"), a reaction and a splitting line from the story's published
 * pools only, and his own published lines after Not sure, for the split question and over the
 * plan (the neutral app text when he has none). No other Companion's line ever appears.
 */
export function goalLinesFor(source: DialogueSource | null): GoalLines {
  const story = source?.story ?? null;
  const companion = source?.companion ?? null;
  return {
    opening: source?.opening.trim() || NEUTRAL_OPENING,
    reaction: (shape, random = Math.random) => pick(story?.reactions[shape] ?? [], random),
    splittingLine: (random = Math.random) => pick(story?.splitting ?? [], random),
    notSure: companion?.notSure?.trim() || NEUTRAL_LINES.notSure,
    splitQuestion: companion?.splitQuestion?.trim() || NEUTRAL_LINES.splitQuestion,
    planIntro: companion?.planIntro?.trim() || NEUTRAL_LINES.planIntro,
  };
}
