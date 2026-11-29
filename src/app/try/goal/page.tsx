import { connection } from "next/server";
import { getStoryContent } from "@/lib/content/repository";
import { guestStartStoryId } from "@/lib/prototype/guest-start";
import { storyProfiles } from "@/lib/prototype/story-inputs";
import { GoalDialogue } from "./goal-dialogue";

export const instant = false;

export default function TryGoalPage() {
  return <TryGoalPageContent />;
}

// The stories are read from the story content when the page is requested (#284).
async function TryGoalPageContent() {
  await connection();
  const content = await getStoryContent();
  return (
    <GoalDialogue stories={storyProfiles(content)} startStoryId={guestStartStoryId(content)} />
  );
}
