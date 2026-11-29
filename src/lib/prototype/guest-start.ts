import type { StoryContent } from "@/lib/content/types";
import { storyForNewSession } from "@/lib/summary/life-path";

/**
 * The story a guest on /try plays when no chapter is chosen (#532): the next unlocked story of the
 * default Companion by the Life Path's in-order rule (D4). /try keeps no finished-story record
 * anywhere (the browser holds one goal, the one current session and the last opening line only,
 * and /try/end has no summary), so there is nothing to pass but empty progress and the result is
 * always the first story by sequence. When /try records finished stories, pass them here. Read
 * from the content; no story id is written in code.
 */
export function guestStartStoryId(content: StoryContent): string | null {
  return storyForNewSession(content, { userId: "guest", goals: [], sessions: [] });
}
