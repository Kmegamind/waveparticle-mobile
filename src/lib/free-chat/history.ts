import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The saved free chat (FREE-CHAT, #519): one thread per account and Companion, in
 * `public.free_chat_messages` (supabase/migrations/20261212000000_free_chat.sql). Row level
 * security lets an account read and add only its own rows; the rows go with the account
 * (`delete_my_account`). Only messages that passed the safety layer and got his checked reply are
 * saved, both together; a crisis message or a failed reply saves nothing.
 */

export type FreeChatMessage = { from: "you" | "him"; text: string };

export type FreeChatHistory = {
  /** The newest `limit` messages with this Companion, oldest first. Throws when it cannot read. */
  read: (companionId: string, limit: number) => Promise<FreeChatMessage[]>;
  /** Saves the person's message and his reply, in that order. Throws when it cannot write. */
  append: (companionId: string, message: string, reply: string) => Promise<void>;
};

/** Most messages shown when the screen opens, and read for the reply's checks. */
export const FREE_CHAT_HISTORY_LIMIT = 200;

/** The longest message kept (the database refuses longer ones). */
export const FREE_CHAT_MESSAGE_MAX = 2_000;

type Row = { sender: unknown; body: unknown };

const isMessage = (row: Row): boolean =>
  (row.sender === "you" || row.sender === "him") && typeof row.body === "string";

export function supabaseFreeChatHistory(client: SupabaseClient, userId: string): FreeChatHistory {
  return {
    async read(companionId, limit) {
      const { data, error } = await client
        .from("free_chat_messages")
        .select("sender, body, seq")
        .eq("user_id", userId)
        .eq("companion_id", companionId)
        .order("seq", { ascending: false })
        .limit(limit);
      if (error || !Array.isArray(data)) throw new Error("free chat read failed");
      return (data as Row[])
        .filter(isMessage)
        .reverse()
        .map((row) => ({ from: row.sender as "you" | "him", text: row.body as string }));
    },
    async append(companionId, message, reply) {
      const { error } = await client.from("free_chat_messages").insert([
        { user_id: userId, companion_id: companionId, sender: "you", body: message },
        { user_id: userId, companion_id: companionId, sender: "him", body: reply },
      ]);
      if (error) throw new Error("free chat write failed");
    },
  };
}
