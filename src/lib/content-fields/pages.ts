import {
  FIELD_LIMITS,
  companionFieldKey,
  periodChoices,
  periodFieldKey,
  periodsOf,
  storyFieldKey,
  type StoryField,
} from "./fields";
import type { CompanionRow, StoryFieldsRow } from "./reader";
import { fieldView, type ContentFieldRow, type FieldView } from "./view";

// What the Companion and story field pages show (#309), from the rows the reader returns. Pure.

export type FieldEntry = {
  label: string;
  limit: number;
  view: FieldView;
  choices?: string[];
  /** #550: a short note under the field (how to write it). */
  help?: string;
};

/** #550: the help under a goal-dialogue pool. */
export const POOL_HELP =
  "One line per row. The goal dialogue picks one at random; with none published it shows nothing here.";
/** #550: the help under a Companion's goal-dialogue line. */
export const COMPANION_LINE_HELP =
  "One line, in his voice. With none published the goal dialogue shows the app's neutral line.";

/** #550: his goal-dialogue lines, in dialogue order, with their columns and labels. */
const COMPANION_LINE_LABELS: [
  "not_sure" | "split_question" | "plan_intro",
  "goal_not_sure" | "goal_split_question" | "goal_plan_intro",
  string,
][] = [
  ["not_sure", "goal_not_sure", "Goal dialogue: after Not sure"],
  ["split_question", "goal_split_question", "Goal dialogue: split question"],
  ["plan_intro", "goal_plan_intro", "Goal dialogue: plan introduction"],
];

export type CompanionPage = {
  id: string;
  name: string;
  key: string;
  mode: string;
  profile: FieldEntry[];
  /**
   * #442: the line under his name on the Companions screen. Read only here: no content field
   * holds it yet, so it cannot be drafted or published from the admin (owner decision).
   */
  oneLine: { label: string; key: string; text: string };
  /** #550: his goal-dialogue lines; empty before migration 20261215000000. */
  goalLines: FieldEntry[];
  periods: { number: number; name: string; field: FieldEntry; stories: StoryFieldsRow[] }[];
};

export function companionPage(
  companion: CompanionRow,
  stories: StoryFieldsRow[],
  fields: ContentFieldRow[],
  /** #550: false before migration 20261215000000; his goal-dialogue lines are then left out. */
  goalLines = true,
): CompanionPage {
  const code = companion.key_code;
  const entry = (field: "name" | "tags" | "who", label: string): FieldEntry => {
    const key = companionFieldKey(code, field);
    return { label, limit: FIELD_LIMITS[field], view: fieldView(key, companion[field], fields) };
  };
  const byId = new Map(stories.map((story) => [story.id, story]));
  return {
    id: companion.id,
    name: companion.name,
    key: `chr.${code}`,
    mode: companion.mode,
    profile: [entry("name", "Name"), entry("tags", "Tags"), entry("who", "Who I am")],
    oneLine: { label: "One line (Companions)", key: `chr.${code}.line`, text: companion.line },
    goalLines: goalLines
      ? COMPANION_LINE_LABELS.map(([field, column, label]) => {
          const key = companionFieldKey(code, field);
          return {
            label,
            limit: FIELD_LIMITS[field],
            view: fieldView(key, companion[column] ?? "", fields),
            help: COMPANION_LINE_HELP,
          };
        })
      : [],
    periods: periodsOf(stories).map((period) => {
      const key = periodFieldKey(code, period.number);
      return {
        number: period.number,
        name: period.name,
        field: {
          label: `Period ${period.number}`,
          limit: FIELD_LIMITS.period,
          view: fieldView(key, period.name, fields),
        },
        stories: period.storyIds.map((id) => byId.get(id)!),
      };
    }),
  };
}

const STORY_LABELS: [StoryField, keyof StoryFieldsRow, string][] = [
  ["title", "title", "Title"],
  ["period", "period", "Period"],
  ["goal", "goal_short", "Goal sentence"],
  ["who", "who", "Who I am"],
  ["opening", "opening", "Opening line"],
  ["path", "path", "Life Path description"],
  // #527: made ahead with the cards; END shows the published closing line. Where the carry line
  // is shown is not decided yet (STORY-LINES-LATER): it is stored and edited only.
  ["closing", "closing_line", "Closing line"],
  ["carry", "carry_line", "Carry line"],
  // #550: the goal dialogue's reactions and splitting lines of this story, one line per row.
  ["specific", "goal_specific", "Reaction: specific goal"],
  ["vague", "goal_vague", "Reaction: vague goal"],
  ["big", "goal_big", "Reaction: big goal"],
  ["splitting", "goal_splitting", "Splitting lines"],
];

const POOLS = new Set<StoryField>(["specific", "vague", "big", "splitting"]);

export function storyFields(
  code: string,
  story: StoryFieldsRow,
  stories: StoryFieldsRow[],
  fields: ContentFieldRow[],
  /** #527 review I2: false before migration 20261212000000; the two lines are then left out. */
  closingLines = true,
  /** #550: false before migration 20261215000000; the four pools are then left out. */
  goalLines = true,
): FieldEntry[] {
  const labels = STORY_LABELS.filter(
    ([field]) =>
      (closingLines || (field !== "closing" && field !== "carry")) &&
      (goalLines || !POOLS.has(field)),
  );
  return labels.map(([field, column, label]) => {
    const key = storyFieldKey(code, story.id, field);
    return {
      label,
      limit: FIELD_LIMITS[field],
      view: fieldView(key, String(story[column] ?? ""), fields),
      choices: field === "period" ? periodChoices(stories, story.id) : undefined,
      ...(POOLS.has(field) ? { help: POOL_HELP } : {}),
    };
  });
}
