import { connection } from "next/server";
import { DEFAULT_COMPANION_ID } from "@/lib/content/companions";
import { getStoryContent } from "@/lib/content/repository";
import { companionGoalLines, dialogueStories } from "@/lib/goal-dialogue/lines";
import { guestStartStoryId } from "@/lib/prototype/guest-start";
import { GoalDialogue } from "./goal-dialogue";

export const instant = false;
/** #552: the goal split may take up to 30 s (PLAN_SPLIT_TIME_LIMIT_MS) after the safety check. */
export const maxDuration = 60;

export default function TryGoalPage() {
  return <TryGoalPageContent />;
}

// The stories are read from the story content when the page is requested (#284). #550: each
// story brings its published opening and pools, and the default Companion his published lines.
async function TryGoalPageContent() {
  await connection();
  const content = await getStoryContent();
  return (
    <GoalDialogue
      companionLines={companionGoalLines(content, DEFAULT_COMPANION_ID)}
      startStoryId={guestStartStoryId(content)}
      stories={dialogueStories(content)}
    />
  );
}
