"use server";

import { getStoryContentForViewer } from "@/lib/content/repository";
import { freeChatAction } from "@/lib/free-chat/action";
import { supabaseFreeChatHistory } from "@/lib/free-chat/history";
import type { FreeReplyResponse } from "@/lib/free-chat/reply";
import { logEvent } from "@/lib/logging/server-log";
import { createServerModelGateway } from "@/lib/model-gateway/server";
import { createSupabaseProgressStore } from "@/lib/progress/supabase-progress";
import { modelIsConfigured } from "@/lib/prototype/focus-cards";
import { storyIsOff } from "@/lib/research/condition";
import { serverSafetyCheck } from "@/lib/safety/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/session";

/**
 * FREE-CHAT (#519): his reply in the free chat. The safety layer runs first on every message,
 * before the study condition is read and before any model call or save (review I-1): a failed
 * read can never turn a crisis message into Retry. The study condition (#114: the Companion is
 * off; a failed read of the flag refuses too) is applied after the check. Nothing about the
 * message or the reply is logged.
 */
export async function loadFreeReply(request: unknown): Promise<FreeReplyResponse> {
  return freeChatAction(request, {
    safety: serverSafetyCheck,
    account: async () => {
      const client = await createSupabaseServerClient();
      const user = await getCurrentUser(client);
      if (!user) return null;
      return {
        gateway: modelIsConfigured() ? createServerModelGateway() : null,
        history: supabaseFreeChatHistory(client, user.id),
        refused: () => storyIsOff(client),
        loadContent: () => getStoryContentForViewer(client),
        loadProgress: () => createSupabaseProgressStore(client).read(user.id, user.id),
        warn: () => logEvent("model-gateway", { event: "free_chat_save_failed" }),
      };
    },
  });
}
