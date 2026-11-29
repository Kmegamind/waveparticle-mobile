import { companionHref } from "@/lib/content/companion-access";
import type { StoryContent } from "@/lib/content/types";
import type { AccountProgress } from "@/lib/progress/account-progress";
import { isStoryOff } from "@/lib/progress/focus-session";
import { laterStoryWords } from "@/lib/prototype/rest-later-words";
import { generationInputs, storyById, storyIds } from "@/lib/prototype/story-inputs";

/**
 * FREE-CHAT (#519): who he is in the free chat with one Companion, from the account's progress.
 *
 * - `canTalk`: the account has finished at least one Goal with him (a completed session of his
 *   that did not have the Story turned off, as the Life Path counts it).
 * - `lastSeen`: the furthest of his stories the account has begun (a session with a plan for it)
 *   or finished (owner default 1). A story that only shows Begin does not count. Its stored place
 *   is the header's "Last seen: <place>". What he knows follows that story; after his last story
 *   (`wholeLife`) he knows his whole life.
 * - A Companion without story data (no stories, or no place on the Last seen story) gets no free
 *   chat (owner default 4).
 *
 * Pure: the caller reads the content (as the viewer may play it) and the progress.
 */

export type LastSeen = {
  storyId: string;
  /** 0-based place of the story among his stories. */
  index: number;
  place: string;
  /** True when it is his last story: he knows his whole life. */
  wholeLife: boolean;
};

export type FreeChatView = {
  canTalk: boolean;
  lastSeen: LastSeen | null;
};

export function freeChatView(
  content: StoryContent,
  progress: AccountProgress,
  companionId: string,
): FreeChatView {
  const ids = storyIds(content, companionId);
  let furthest = -1;
  let finished = false;
  for (const session of progress.sessions) {
    if (session.companionId !== companionId || isStoryOff(session)) continue;
    const index = ids.indexOf(session.storyId);
    if (index < 0) continue;
    if (session.state === "completed") finished = true;
    if (index > furthest) furthest = index;
  }
  if (furthest < 0) return { canTalk: false, lastSeen: null };
  const storyId = ids[furthest];
  const place = generationInputs(content, storyId).place;
  return {
    canTalk: finished,
    lastSeen: place
      ? { storyId, index: furthest, place, wholeLife: furthest === ids.length - 1 }
      : null,
  };
}

/** The free chat is open for this account and Companion: a finished Goal and story data. */
export function freeChatOpen(view: FreeChatView): view is FreeChatView & { lastSeen: LastSeen } {
  return view.canTalk && view.lastSeen !== null;
}

/** The free chat page of a Companion; from END it goes back to that summary. */
export function freeChatHref(companionId: string, fromSession?: string): string {
  const base = `${companionHref(companionId)}/talk`;
  return fromSession ? `${base}?from=${encodeURIComponent(fromSession)}` : base;
}

/**
 * Where ‹ Back goes: the summary that opened the chat (a session id from END), or his Life Path.
 */
export function freeChatBackHref(companionId: string, from: unknown): string {
  const session = Array.isArray(from) ? from[0] : from;
  return typeof session === "string" && /^[0-9a-f-]{36}$/i.test(session)
    ? `/end?session=${encodeURIComponent(session)}`
    : companionHref(companionId);
}

/**
 * The entry ("Talk with him") on CPAGE and END: only after a finished Goal with him, only while
 * `free_reply` has an active version (so merging changes nothing live), and only with story data.
 */
export function showTalkEntry(view: FreeChatView, promptActive: boolean): boolean {
  return promptActive && freeChatOpen(view);
}

/**
 * END's entry, checked again after the run is finished (owner decision 2026-11-29, M-4 of #536):
 * the Companion of this session when the account's progress as the server holds it has a
 * finished Goal with him and his story data, so the free chat page will open; otherwise null and
 * the button stays hidden (the last Done may never have reached the server).
 */
export function endTalkCompanion(
  content: StoryContent,
  progress: AccountProgress,
  sessionId: string,
): string | null {
  const session = progress.sessions.find((item) => item.id === sessionId);
  if (!session) return null;
  return freeChatOpen(freeChatView(content, progress, session.companionId))
    ? session.companionId
    : null;
}

/** His stories up to and including the Last seen one, one line each: "Title: goal sentence". */
export function storySoFar(content: StoryContent, companionId: string, lastSeen: LastSeen): string {
  return storyIds(content, companionId)
    .slice(0, lastSeen.index + 1)
    .map((id) => {
      const story = storyById(content, id);
      return `${story.title}: ${story.goalShort.trim()}`;
    })
    .join("\n");
}

/**
 * The spoiler words of the free chat: those of his stories after the Last seen story (each one's
 * spoiler words of every part, and its scene's later words and names, as the rest chat reads them,
 * CHAT-SPOILER-CHECK). After his last story there are none. Read from the live stage 0 in the
 * content (#526).
 */
export function laterThanLastSeen(
  content: StoryContent,
  companionId: string,
  lastSeen: LastSeen,
): { laterFacts: string[]; laterWords: string[] } {
  const laterFacts = new Set<string>();
  const laterWords = new Set<string>();
  for (const id of storyIds(content, companionId).slice(lastSeen.index + 1)) {
    // No Step reached: every part of that story is later.
    const words = laterStoryWords(content, id, { stepIndex: -1, stepCount: 1 });
    for (const word of words.laterFacts) laterFacts.add(word);
    for (const word of words.laterWords) laterWords.add(word);
  }
  return { laterFacts: [...laterFacts], laterWords: [...laterWords] };
}
