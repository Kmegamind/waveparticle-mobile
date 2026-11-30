import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { storyFields } from "@/lib/content-fields/pages";
import { readCompanionsData } from "@/lib/content-fields/reader";

// #527 review I2: before migration 20261212000000 the stories table has no closing_line or
// carry_line. Every admin reader reads the stories again without them, logs a warning, and works
// as before; only the story page's two lines are unavailable.

const STORY = {
  id: "trinity",
  companion_id: "oppenheimer",
  sequence: 1,
  title: "T",
  period: "P",
  goal_short: "G",
  who: "W",
  opening: "O",
  path: "",
};

/** A stand-in client whose stories table has no closing columns (unless `migrated`). */
function client(migrated: boolean) {
  const selects: string[] = [];
  const from = (table: string) => ({
    select(columns: string) {
      if (table === "stories") selects.push(columns);
      const answer = () => {
        if (table === "companions")
          return { data: [{ id: "oppenheimer", key_code: "opp" }], error: null };
        if (table === "content_fields") return { data: [], error: null };
        if (!migrated && columns.includes("closing_line")) {
          return { data: null, error: { code: "42703", message: "column does not exist" } };
        }
        return {
          data: [migrated ? { ...STORY, closing_line: "", carry_line: "" } : STORY],
          error: null,
        };
      };
      const query = {
        eq: () => query,
        order: async () => answer(),
      };
      return query;
    },
  });
  return { client: { from } as unknown as SupabaseClient, selects };
}

describe("#527 review I2 the admin works before the migration", () => {
  it("test_527_i2_the_stories_are_read_again_without_the_two_columns_and_a_warning_is_logged", async () => {
    const { client: before, selects } = client(false);
    const log = vi.fn();
    const data = await readCompanionsData(before, "oppenheimer", log);
    expect(data.ok).toBe(true);
    expect(data.closingLines).toBe(false);
    expect(data.stories).toEqual([STORY]);
    // #550: the first read also names the goal-dialogue columns, the second the closing columns
    // without them, the last neither.
    expect(selects).toHaveLength(3);
    expect(selects[2]).not.toContain("closing_line");
    expect(log).toHaveBeenCalledTimes(1);
    // The story page leaves the two lines out; every other field is there.
    const labels = storyFields("opp", STORY, [STORY], data.fields, data.closingLines).map(
      (entry) => entry.label,
    );
    expect(labels).not.toContain("Closing line");
    expect(labels).not.toContain("Carry line");
    expect(labels).toContain("Opening line");
  });

  it("test_527_i2_after_the_migration_one_read_and_no_warning", async () => {
    const { client: after, selects } = client(true);
    const log = vi.fn();
    const data = await readCompanionsData(after, undefined, log);
    expect(data).toMatchObject({ ok: true, closingLines: true });
    expect(selects).toHaveLength(1);
    expect(log).not.toHaveBeenCalled();
    const labels = storyFields("opp", STORY, [STORY], [], data.closingLines).map((e) => e.label);
    expect(labels).toEqual(expect.arrayContaining(["Closing line", "Carry line"]));
  });
});
