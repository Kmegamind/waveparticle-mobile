import { readdirSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import {
  FREE_FEATURE,
  freeCheckSql,
  freeSeedSql,
  freeUndoSql,
} from "../scripts/ai-features/free-reply-seed.mjs";
import { RUNTIME_FEATURE_IDS } from "../scripts/ai-features/seed.mjs";
import { attempt, lastRows, rows, storyDatabase } from "./support/story-database";

// #519 (FREE-CHAT): the saved free chat (supabase/migrations/20261212000000_free_chat.sql), run in
// an in-memory Postgres with every migration, and the R-09 registry row SQL. Nothing here connects
// to a real database. Every id and message is invented.

const MIGRATION = "20261212000000_free_chat.sql";
const USER = { id: "00000000-0000-4000-8000-000000000519", email: "user@invented.test" };
const OTHER = { id: "00000000-0000-4000-8000-0000000005b9", email: "other@invented.test" };

let db: PGlite;

/** SQL as a signed-in account; the last statement's rows, or the error message. */
async function as(userId: string | null, sql: string): Promise<Record<string, unknown>[] | string> {
  try {
    const role = userId ? "authenticated" : "anon";
    const claim = userId ? `set local request.jwt.claim.sub = '${userId}';` : "";
    const results = await db.exec(`begin; ${claim} set local role ${role}; ${sql}`);
    await db.exec("commit");
    return (results.at(-1)?.rows ?? []) as Record<string, unknown>[];
  } catch (error) {
    await db.exec("rollback").catch(() => {});
    return error instanceof Error ? error.message : String(error);
  }
}

const add = (userId: string, owner: string, sender = "you", body = "An invented message.") =>
  as(
    userId,
    `insert into public.free_chat_messages (user_id, companion_id, sender, body)
     values ('${owner}', 'oppenheimer', '${sender}', '${body}');`,
  );

beforeAll(async () => {
  db = await storyDatabase();
  await db.exec(`
grant usage on schema public to authenticated, anon;
insert into auth.users (id, email) values ('${USER.id}', '${USER.email}'), ('${OTHER.id}', '${OTHER.email}');
insert into public.profiles (user_id) values ('${USER.id}');
`);
}, 120_000);

describe("#519 AC3 the free chat history table", () => {
  it("test_519_ac3_the_migration_runs_after_every_earlier_one", () => {
    const names = readdirSync(path.join(import.meta.dirname, "..", "supabase", "migrations"))
      .filter((file) => file.endsWith(".sql"))
      .sort();
    expect(names.indexOf(MIGRATION)).toBeGreaterThan(
      names.indexOf("20261211000000_story_switch_stage_zero.sql"),
    );
  });

  it("test_519_ac3_an_account_saves_and_reads_its_own_thread_in_order", async () => {
    expect(await add(USER.id, USER.id, "you", "First invented message.")).toEqual([]);
    expect(await add(USER.id, USER.id, "him", "First invented reply.")).toEqual([]);
    const read = await as(
      USER.id,
      `select sender, body from public.free_chat_messages
       where companion_id = 'oppenheimer' order by seq;`,
    );
    expect(read).toEqual([
      { sender: "you", body: "First invented message." },
      { sender: "him", body: "First invented reply." },
    ]);
  });

  it("test_519_ac3_row_level_security_keeps_other_accounts_out", async () => {
    // Writing a row for another account is refused.
    expect(await add(OTHER.id, USER.id)).toMatch(/row-level security/);
    // Another account reads none of this account's rows.
    expect(await as(OTHER.id, "select count(*)::int as n from public.free_chat_messages;")).toEqual(
      [{ n: 0 }],
    );
    // No account: no access at all.
    expect(await as(null, "select count(*) from public.free_chat_messages;")).toMatch(
      /permission denied/,
    );
    // No update or delete for anyone through the API.
    expect(await as(USER.id, "update public.free_chat_messages set body = 'x';")).toMatch(
      /permission denied/,
    );
    expect(await as(USER.id, "delete from public.free_chat_messages;")).toMatch(
      /permission denied/,
    );
  });

  it("test_519_ac3_bad_rows_are_refused", async () => {
    expect(await add(USER.id, USER.id, "someone")).toMatch(/check constraint/);
    expect(await add(USER.id, USER.id, "you", "")).toMatch(/check constraint/);
  });

  it("test_519_ac3_the_history_is_deleted_with_the_account", async () => {
    expect(await add(OTHER.id, OTHER.id, "you", "The other invented message.")).toEqual([]);
    expect(
      await rows(
        db,
        `select count(*)::int as n from public.free_chat_messages where user_id = '${USER.id}';`,
      ),
    ).toEqual([{ n: 2 }]);
    expect(await as(USER.id, "select public.delete_my_account();")).toEqual([
      { delete_my_account: "" },
    ]);
    const left = await rows<{ user_id: string }>(
      db,
      "select user_id from public.free_chat_messages;",
    );
    expect(left.map((row) => row.user_id)).toEqual([OTHER.id]);
    expect(await rows(db, `select id from auth.users where id = '${USER.id}';`)).toEqual([]);
  });
});

describe("#519 the R-09 registry row of free_reply", () => {
  it("test_519_registry_row_is_a_new_runtime_id_for_free_reply", () => {
    expect(FREE_FEATURE).toMatchObject({
      featureId: "R-09",
      slug: "free_reply",
      promptKeys: ["free_reply"],
      category: "runtime",
      status: "exploring",
    });
    expect(Object.values(RUNTIME_FEATURE_IDS)).not.toContain("R-09");
  });

  it("test_519_registry_dry_run_check_seed_and_undo", async () => {
    const before = await rows(db, "select slug from public.ai_features where slug = 'free_reply';");
    expect(before).toEqual([]);
    // Dry run: nothing kept; the last result is the row it would add.
    expect(await lastRows(db, freeSeedSql({ dryRun: true }))).toEqual([
      expect.objectContaining({ slug: "free_reply", feature_id: "R-09", dry_run: "would add" }),
    ]);
    expect(
      await rows(db, "select slug from public.ai_features where slug = 'free_reply';"),
    ).toEqual([]);
    // Apply, twice: one row.
    expect(await attempt(db, freeSeedSql())).toBe("ok");
    expect(await attempt(db, freeSeedSql())).toBe("ok");
    const check = await lastRows(db, freeCheckSql());
    expect(check).toEqual([
      expect.objectContaining({ slug: "free_reply", feature_id: "R-09", category: "runtime" }),
    ]);
    // It never writes a prompt version.
    expect(await rows(db, "select key from public.prompts where key = 'free_reply';")).toEqual([]);
    // Undo.
    expect(await attempt(db, freeUndoSql())).toBe("ok");
    expect(
      await rows(db, "select slug from public.ai_features where slug = 'free_reply';"),
    ).toEqual([]);
  });
});
