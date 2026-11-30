import { DEFAULT_COMPANION_ID } from "@/lib/content/companions";
import type { CompanionGoalLines, StoryContent, StoryGoalLines } from "@/lib/content/types";
import type { DialogueSource } from "@/lib/prototype/goal-lines";
import { storyIds } from "@/lib/prototype/story-inputs";

// #550 (GOAL-LINES-PER-STORY): where the goal dialogue's lines come from, read from the story
// content (published lines only). Pure: no database, no React. No story id is named here.

/** A Companion's published goal-dialogue lines; null when he has none or is not in the content. */
export function companionGoalLines(
  content: StoryContent,
  companionId: string,
): CompanionGoalLines | null {
  return content.companions.find((companion) => companion.id === companionId)?.goalLines ?? null;
}

/**
 * The lines of one Companion's dialogue on one story (`storyId`, for example the story a new
 * session plays, `storyForNewSession`): the story's published opening and pools, and the
 * Companion's own lines. With no story (or a story not in the content) only the Companion's lines
 * are given, and the dialogue opens with the neutral question.
 */
export function dialogueSource(
  content: StoryContent,
  storyId: string | null,
  companionId: string,
): DialogueSource {
  const story = storyId
    ? content.stories.find((item) => item.id === storyId && item.companionId === companionId)
    : undefined;
  return {
    opening: story?.opening ?? "",
    story: story?.goalLines ?? null,
    companion: companionGoalLines(content, companionId),
  };
}

/** One story as the test path's dialogue needs it: its opening and its published pools. */
export type DialogueStory = { id: string; opening: string; goalLines: StoryGoalLines | null };

/** The test path's stories (the default Companion's when none is named), in story order. */
export function dialogueStories(
  content: StoryContent,
  companionId: string = DEFAULT_COMPANION_ID,
): DialogueStory[] {
  const ids = new Set(storyIds(content, companionId));
  return content.stories
    .filter((story) => ids.has(story.id))
    .map((story) => ({ id: story.id, opening: story.opening, goalLines: story.goalLines ?? null }));
}
