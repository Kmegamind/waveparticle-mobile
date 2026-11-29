import type { StoryContent } from "@/lib/content/types";
import { storyForNewSession } from "@/lib/summary/life-path";

/**
 * The story a guest on /try plays when no chapter is chosen (#532): the next unlocked story of the
 * default Companion by the Life Path's in-order rule (D4). A guest has no account progress, so it
 * is the first story by sequence. Read from the content; no story id is written in code.
 */
export function guestStartStoryId(content: StoryContent): string | null {
  return storyForNewSession(content, { userId: "guest", goals: [], sessions: [] });
}
