import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { companionsForViewer, withoutGoalLines } from "@/lib/content/companion-access";
import type { Companion, StoryContent } from "@/lib/content/types";

// #550 review: a Companion's goal-dialogue lines reach the browser only on the goal dialogue, not
// on Home or the Companions list (invented lines).
const LINES = {
  notSure: "Invented not sure.",
  splitQuestion: "Invented split?",
  planIntro: "Invented plan.",
};

const companion = (id: string, enterHref: string | null): Companion => ({
  id,
  name: `Invented ${id}`,
  shortName: id,
  tags: "",
  line: "",
  portrait: "/p.png",
  enterHref,
  goalLines: LINES,
});

describe("#550 Companion goal lines stay off other pages", () => {
  it("test_550_review_without_goal_lines_drops_only_the_lines", () => {
    const stripped = withoutGoalLines(companion("inv-a", "/companions/inv-a"));
    expect(stripped).not.toHaveProperty("goalLines");
    expect(stripped.name).toBe("Invented inv-a");
  });

  it("test_550_review_the_companions_list_carries_no_goal_lines", () => {
    const content = {
      companions: [companion("inv-a", "/companions/inv-a"), companion("inv-b", null)],
      stories: [],
    } as unknown as StoryContent;
    for (const role of [null, "admin"] as const) {
      for (const listed of companionsForViewer(content, role)) {
        expect(listed).not.toHaveProperty("goalLines");
      }
    }
  });

  it("test_550_review_home_hands_companions_without_goal_lines", () => {
    const page = readFileSync(
      path.join(import.meta.dirname, "..", "src", "app", "page.tsx"),
      "utf8",
    );
    expect(page).toMatch(/companions=\{content\.companions\.map\(withoutGoalLines\)\}/);
  });
});
