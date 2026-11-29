"use server";

import { getStoryContentForViewer } from "@/lib/content/repository";
import { supabaseFreeChatHistory } from "@/lib/free-chat/history";
import { freeReply, type FreeReplyResponse } from "@/lib/free-chat/reply";
import { logEvent } from "@/lib/logging/server-log";
import { createServerModelGateway } from "@/lib/model-gateway/server";
import { createSupabaseProgressStore } from "@/lib/progress/supabase-progress";
import { modelIsConfigured } from "@/lib/prototype/focus-cards";
import { storyIsOff } from "@/lib/research/condition";
import { serverSafetyCheck } from "@/lib/safety/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";

/**
 * FREE-CHAT (#519): his reply in the free chat. Signed in and not in the study condition (#114:
 * the Companion is off, so no model call; a failed read of the flag refuses too). The safety layer
 * runs first, before any model call or save. Nothing about the message or the reply is logged.
 */
export async function loadFreeReply(request: unknown): Promise<FreeReplyResponse> {
  try {
    const client = await createSupabaseServerClient();
    const user = await getCurrentUser(client);
    if (!user) return { status: "failed" };
    if (await storyIsOff(client).catch(() => true)) return { status: "failed" };
    return await freeReply(
      {
        gateway: modelIsConfigured() ? createServerModelGateway() : null,
        safety: serverSafetyCheck(),
        history: supabaseFreeChatHistory(client, user.id),
        loadContent: () => getStoryContentForViewer(client),
        loadProgress: () => createSupabaseProgressStore(client).read(user.id, user.id),
        warn: () => logEvent("model-gateway", { event: "free_chat_save_failed" }),
      },
      request,
    );
  } catch {
    return { status: "failed" };
  }
}
