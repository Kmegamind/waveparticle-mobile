import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getAppTexts } from "@/lib/app-text/repository";
import { AppTextProvider } from "@/lib/app-text/provider";
import { playableCompanion } from "@/lib/content/companion-access";
import { getStoryContentForViewer } from "@/lib/content/repository";
import { talkEntryShows } from "@/lib/free-chat/entry";
import {
  FREE_CHAT_HISTORY_LIMIT,
  supabaseFreeChatHistory,
  type FreeChatMessage,
} from "@/lib/free-chat/history";
import { freeChatBackHref, freeChatView } from "@/lib/free-chat/last-seen";
import { createSupabaseProgressStore } from "@/lib/progress/supabase-progress";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";
import { FreeChat } from "./free-chat";

export const instant = false;

const COMPANION_ID = /^[a-z][a-z0-9-]*$/;

/**
 * FREE-CHAT (#519): /companions/<id>/talk, the one free chat with a Companion, outside the
 * session. Not found unless the entry would show (a finished Goal with him, his story data, an
 * active `free_reply`, not the study condition). The saved history is shown when it opens.
 */
export default async function FreeChatPage({
  params,
  searchParams,
}: PageProps<"/companions/[id]/talk">) {
  await connection();
  const { id } = await params;
  if (!COMPANION_ID.test(id)) notFound();
  const client = await createSupabaseServerClient();
  const user = await getCurrentUser(client);
  if (!user) redirect("/auth/sign-in");
  const [progress, content] = await Promise.all([
    createSupabaseProgressStore(client).read(user.id, user.id),
    getStoryContentForViewer(client),
  ]);
  const companion = playableCompanion(content, id);
  if (!companion || !(await talkEntryShows(client, content, progress, companion.id))) notFound();
  const lastSeen = freeChatView(content, progress, companion.id).lastSeen;
  if (!lastSeen) notFound();
  const history: FreeChatMessage[] | null = await supabaseFreeChatHistory(client, user.id)
    .read(companion.id, FREE_CHAT_HISTORY_LIMIT)
    .catch(() => null);
  const { from } = await searchParams;
  const backHref = freeChatBackHref(companion.id, from);
  return (
    <AppTextProvider texts={await getAppTexts()}>
      <FreeChat
        backHref={backHref}
        backLabel={backHref.startsWith("/end") ? "Back to the summary" : "Back to his Life Path"}
        companionId={companion.id}
        history={history}
        place={lastSeen.place}
      />
    </AppTextProvider>
  );
}
