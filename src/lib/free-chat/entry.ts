import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoryContent } from "@/lib/content/types";
import type { AccountProgress } from "@/lib/progress/account-progress";
import { getActivePrompt } from "@/lib/prompts/repository";
import { storyIsOff } from "@/lib/research/condition";
import { freeChatView, showTalkEntry } from "./last-seen";

/**
 * FREE-CHAT (#519), server only: whether `free_reply` has an active version. Until the owner
 * publishes one the entries stay hidden and the chat page is not found, so merging changes nothing
 * live. A failed read counts as none.
 */
export async function freeReplyIsActive(): Promise<boolean> {
  return (await getActivePrompt("free_reply").catch(() => null)) !== null;
}

/**
 * Whether the "Talk with him" entry shows for this account and Companion (CPAGE, END): a finished
 * Goal with him, his story data, an active `free_reply`, and not the study condition (#114: the
 * Companion is off; a failed read of the flag hides it too).
 */
export async function talkEntryShows(
  client: SupabaseClient,
  content: StoryContent,
  progress: AccountProgress,
  companionId: string,
): Promise<boolean> {
  const view = freeChatView(content, progress, companionId);
  if (!showTalkEntry(view, true)) return false;
  const [active, off] = await Promise.all([
    freeReplyIsActive(),
    storyIsOff(client).catch(() => true),
  ]);
  return active && !off;
}
