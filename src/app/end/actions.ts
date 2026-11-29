"use server";

import { getStoryContentForViewer } from "@/lib/content/repository";
import { endTalkCompanion } from "@/lib/free-chat/last-seen";
import { createServerModelGateway } from "@/lib/model-gateway/server";
import { modelIsConfigured } from "@/lib/prototype/focus-cards";
import { createSupabaseProgressStore } from "@/lib/progress/supabase-progress";
import { finishAccountRun, sessionIdOf, type FinishOutcome } from "@/lib/summary/finish-run";
import { createSupabaseRunWriter } from "@/lib/summary/run-writer";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";
import { storyIsOff } from "@/lib/research/condition";

/**
 * END's outcome. `talk` (FREE-CHAT, #519; owner decision 2026-11-29 on M-4): true only when the
 * server's own progress for this account has a finished Goal with the session's Companion, so
 * "Talk with him" never shows when the last Done never reached the server.
 */
export type EndOutcome = FinishOutcome & { talk?: boolean };

/**
 * END (#258): his live closing line and carried line for the signed-in account's completed
 * session, stored once on that session. A public endpoint: `finishAccountRun` checks the input.
 * Nothing about the Goal, the Steps or the lines is logged. Without a model it fails (no test data).
 */
export async function finishRunAction(input: unknown): Promise<EndOutcome> {
  try {
    const client = await createSupabaseServerClient();
    const user = await getCurrentUser(client);
    // #114 (review N2): a flagged account gets no closing line and no model call, whatever its
    // session says; a failed read of the flag refuses too.
    if (user && (await storyIsOff(client).catch(() => true))) return { status: "failed" };
    const store = createSupabaseProgressStore(client);
    const loadContent = () => getStoryContentForViewer(client);
    const outcome = await finishAccountRun(input, {
      userId: user?.id ?? null,
      store,
      writer: createSupabaseRunWriter(client),
      gateway: modelIsConfigured() ? createServerModelGateway() : null,
      // #521: the account's own content: a Companion who is not public only for an admin or writer.
      loadContent,
      nowIso: new Date().toISOString(),
    });
    if (outcome.status !== "ok" || !user) return outcome;
    const sessionId = sessionIdOf(input);
    const talk = await Promise.all([loadContent(), store.read(user.id, user.id)])
      .then(([content, progress]) =>
        sessionId ? endTalkCompanion(content, progress, sessionId) !== null : false,
      )
      .catch(() => false);
    return { ...outcome, talk };
  } catch {
    return { status: "failed" };
  }
}
