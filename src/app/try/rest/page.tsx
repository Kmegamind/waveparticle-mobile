import { connection } from "next/server";
import { getStoryContent } from "@/lib/content/repository";
import { guestStartStoryId } from "@/lib/prototype/guest-start";
import { storyProfiles } from "@/lib/prototype/story-inputs";
import { RestScreen } from "./rest-screen";

export const instant = false;

// /try/rest: the rest page of the sign-in-free test path (R1, R1-C). Pause on /try/focus opens it.
export default function TryRestPage() {
  return <TryRestPageContent />;
}

// The story with no chosen chapter is read from the story content (#532).
async function TryRestPageContent() {
  await connection();
  const content = await getStoryContent();
  return <RestScreen stories={storyProfiles(content)} startStoryId={guestStartStoryId(content)} />;
}
