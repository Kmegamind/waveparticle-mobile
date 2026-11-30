import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LifePathList } from "@/app/companions/oppenheimer/life-path-list";
import { contentForViewer } from "@/lib/content/companion-access";
import type { Story, StoryContent } from "@/lib/content/types";
import type { AccountProgress } from "@/lib/progress/account-progress";
import { goalLinesFor, timeQuestionSlip } from "@/lib/prototype/goal-lines";
import { storyProfile } from "@/lib/prototype/story-inputs";
import { lifePath } from "@/lib/summary/life-path";
import { seedContent } from "./support/seed-content";

// #543: a Companion's published lines show; no placeholder where a value exists, no Oppenheimer
// line in another Companion's flow. Every text here is invented.

const PREVIEW = "snape";
const GOAL = "Invented published goal sentence.";
const WHO = "Invented published who-I-am text.";
const OPENING = "Invented published opening. What are you working on?";

function published(id: string, sequence: number): Story {
  return {
    id,
    companionId: PREVIEW,
    sequence,
    title: `Invented story ${sequence}`,
    period: "Invented period",
    goalShort: GOAL,
    who: WHO,
    opening: OPENING,
    inputs: {
      goal: "Invented goal.",
      facts: [{ id: `${id}-f1`, taskId: "invented_aim", text: "Invented fact." }],
      forbiddenTerms: [],
      keySlices: [],
      stageZero: { story: { place: "Invented place." } },
      scene: null,
    },
  };
}

const seed = seedContent();
const full: StoryContent = {
  companions: seed.companions,
  stories: [...seed.stories, published("inv-one", 1), published("inv-two", 2)],
};
const asAdmin = contentForViewer(full, "admin");
const account: AccountProgress = { userId: "u1", goals: [], sessions: [] };

describe("#543 published lines show", () => {
  it("test_543_ac1_no_placeholder_for_a_field_that_has_a_published_value", () => {
    const profile = storyProfile(asAdmin, "inv-one");
    expect(profile.goalShort).toBe(GOAL);
    expect(profile.who).toBe(WHO);
    expect(goalLinesFor({ opening: profile.opening }).opening).toBe(OPENING);
    const html = renderToStaticMarkup(
      createElement(LifePathList, { view: lifePath(asAdmin, account, undefined, PREVIEW) }),
    );
    expect(html).toContain(GOAL);
    expect(html).not.toContain("Not written yet");
  });

  it("test_543_ac1_the_focus_page_reads_the_published_goal_and_who", () => {
    const source = readFileSync(
      path.join(import.meta.dirname, "..", "src/app/focus/account-progress.ts"),
      "utf8",
    );
    expect(source).toContain("story.goalShort || NOT_WRITTEN_YET");
    expect(source).toContain("story.who || NOT_WRITTEN_YET");
  });
});

describe("#543 no Oppenheimer line in another Companion's flow", () => {
  it("test_543_ac2_the_dialogue_lines_of_another_companion_are_never_his", () => {
    // #550: with no published pools of his story, no reaction and no splitting line at all (no
    // Companion's line lives in code since #550, so none can stand in for his).
    const lines = goalLinesFor({ opening: OPENING });
    expect(lines.opening).toBe(OPENING);
    for (const shape of ["specific", "vague", "big"] as const) {
      for (const random of [0, 0.5, 0.99]) {
        expect(lines.reaction(shape, () => random)).toBe("");
        expect(lines.splittingLine(() => random)).toBe("");
      }
    }
    // With no reaction the time question stands alone.
    expect(timeQuestionSlip(lines.reaction("specific"))).toBe("How long do you have?");
  });
});
