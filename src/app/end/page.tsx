import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAppTexts } from "@/lib/app-text/repository";
import { AppTextProvider } from "@/lib/app-text/provider";
import { getStoryContentForViewer } from "@/lib/content/repository";
import { talkEntryShows } from "@/lib/free-chat/entry";
import { freeChatHref } from "@/lib/free-chat/last-seen";
import { createSupabaseProgressStore } from "@/lib/progress/supabase-progress";
import { summaryOf } from "@/lib/summary/finish-run";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";
import { EndScreen, NoSummary } from "./end-screen";

export const instant = false;

// /end?session=<id> (END, #258): opened by the last Done of the signed-in focus page (#257).
export default function EndPage({ searchParams }: PageProps<"/end">) {
  return <EndContent searchParams={searchParams} />;
}

async function EndContent({ searchParams }: Pick<PageProps<"/end">, "searchParams">) {
  await connection();
  const client = await createSupabaseServerClient();
  const user = await getCurrentUser(client);
  if (!user) redirect("/auth/sign-in");
  const { session } = await searchParams;
  const progress = await createSupabaseProgressStore(client)
    .read(user.id, user.id)
    .catch(() => null);
  // #521: the account's own content (a Companion who is not public only for an admin or writer).
  const content = await getStoryContentForViewer(client).catch(() => null);
  const view =
    progress && content && typeof session === "string"
      ? summaryOf(content, progress, session)
      : null;
  // FREE-CHAT (#519): "Talk with him" between Next and Home, under the same rule as on CPAGE.
  // The last Done may still be on its way to the account, so this session counts as finished
  // here; the screen shows the entry only when finishing the run reports that the server holds a
  // finished Goal with him (`talk`, owner decision 2026-11-29 on M-4 of #536).
  const companionId = view
    ? progress?.sessions.find((item) => item.id === view.sessionId)?.companionId
    : undefined;
  const finishedHere =
    view && progress
      ? {
          ...progress,
          sessions: progress.sessions.map((item) =>
            item.id === view.sessionId ? { ...item, state: "completed" as const } : item,
          ),
        }
      : null;
  const talkHref =
    view && finishedHere && content && companionId
      ? (await talkEntryShows(client, content, finishedHere, companionId).catch(() => false))
        ? freeChatHref(companionId, view.sessionId)
        : null
      : null;
  return (
    <AppTextProvider texts={await getAppTexts()}>
      {view ? <EndScreen talkHref={talkHref} view={view} /> : <NoSummary />}
    </AppTextProvider>
  );
}
