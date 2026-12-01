import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAppTexts } from "@/lib/app-text/repository";
import { AppTextProvider } from "@/lib/app-text/provider";
import { playableCompanion } from "@/lib/content/companion-access";
import { DEFAULT_COMPANION_ID } from "@/lib/content/companions";
import { getStoryContentForViewer } from "@/lib/content/repository";
import { parseLine } from "@/lib/goals/goals-view";
import { createSupabaseProgressStore } from "@/lib/progress/supabase-progress";
import { dialogueSource } from "@/lib/goal-dialogue/lines";
import { storyForNewSession } from "@/lib/summary/life-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";
import { GoalDialogue } from "../try/goal/goal-dialogue";
import { goalTurnForAccountAction, startGoalAction } from "./actions";

export const instant = false;
/** #552: the goal split may take up to 30 s (PLAN_SPLIT_TIME_LIMIT_MS) after the safety check. */
export const maxDuration = 60;

export default function GoalPage(props: PageProps<"/goal">) {
  return <GoalContent {...props} />;
}

async function GoalContent({ searchParams }: PageProps<"/goal">) {
  await connection();
  const client = await createSupabaseServerClient();
  const user = await getCurrentUser(client);
  if (!user) redirect("/auth/sign-in");
  // #77: New goal and Start on Goals open the dialogue with their line in the composer.
  const { line, companion } = await searchParams;
  const { voice, dialogue } = await dialogueFor(client, user.id, companion);
  return (
    <AppTextProvider texts={await getAppTexts()}>
      <GoalDialogue
        focusPath="/focus"
        home={{ href: "/", label: "Back to Home" }}
        initialDraft={parseLine(line)}
        turn={goalTurnForAccountAction}
        start={startGoalAction}
        voice={voice}
        dialogue={dialogue}
      />
    </AppTextProvider>
  );
}

/**
 * #521: `?companion=<id>` from a Companion's Life Path. Another Companion must have stories this
 * account may play (a Companion who is not public: admins and writers only); otherwise the page
 * goes back to the Companions list, where he shows with Enter off. His name and portrait head the
 * dialogue (`voice`); the default Companion (or none) keeps his default name and portrait.
 *
 * #550 (GOAL-LINES-PER-STORY): every Companion, the default one included, speaks his current
 * story's published lines (the story a new session plays): its opening, reactions and splitting
 * lines, and his own published lines (`dialogueSource`). For the default Companion a failed read
 * leaves the dialogue working with the neutral lines, as before #550 it needed no read at all.
 */
async function dialogueFor(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  value: string | string[] | undefined,
) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || raw === "" || raw === DEFAULT_COMPANION_ID) {
    try {
      const content = await getStoryContentForViewer(client);
      const progress = await createSupabaseProgressStore(client).read(userId, userId);
      const storyId = storyForNewSession(content, progress, DEFAULT_COMPANION_ID);
      return { voice: undefined, dialogue: dialogueSource(content, storyId, DEFAULT_COMPANION_ID) };
    } catch {
      return { voice: undefined, dialogue: { opening: "" } };
    }
  }
  const content = await getStoryContentForViewer(client);
  const companion = playableCompanion(content, raw);
  if (!companion) redirect("/companions");
  const progress = await createSupabaseProgressStore(client).read(userId, userId);
  const storyId = storyForNewSession(content, progress, companion.id);
  return {
    voice: { id: companion.id, name: companion.shortName, portrait: companion.portrait },
    dialogue: dialogueSource(content, storyId, companion.id),
  };
}
