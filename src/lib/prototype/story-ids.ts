/**
 * Client-safe helpers for the chosen story on the test path (#254). No story data lives here and no
 * story is named in code (#532, AI-CHARACTER-NEUTRAL). A guest who has chosen no chapter plays the
 * start story the server worked out from the data (`guestStartStoryId`, the Life Path's in-order
 * rule, D4).
 */

/**
 * The chosen story's profile; when none is chosen (or the id is unknown), the start story. Returns
 * undefined only when there are no stories at all.
 */
export function pickStory<T extends { id: string }>(
  stories: T[],
  storyId: string | undefined,
  startStoryId: string | null,
): T | undefined {
  return (
    stories.find((story) => story.id === storyId) ??
    stories.find((story) => story.id === startStoryId) ??
    stories[0]
  );
}
