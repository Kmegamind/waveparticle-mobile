import { keywordOnlySafetyCheck, type SafetyCheck } from "@/lib/safety/check";
import {
  freeReply,
  normaliseFreeRequest,
  type FreeReplyDeps,
  type FreeReplyResponse,
} from "./reply";

/**
 * The free chat's server action, in testable form (FREE-CHAT, #519, review I-1). The safety layer
 * runs on every message before anything that can refuse it:
 *
 * - `account()` gives the signed-in account's reply dependencies (with `refused`, the study
 *   condition read, asked only after the safety check), or null when nobody is signed in. If it
 *   throws (an auth or client failure), or nobody is signed in, the keyword layer still checks the
 *   message, so a crisis message reaches S1; no model is called for a request without an account.
 * - A server check that cannot be made falls back to the keyword layer.
 */
export async function freeChatAction(
  raw: unknown,
  deps: {
    account: () => Promise<Omit<FreeReplyDeps, "safety"> | null>;
    safety: () => SafetyCheck;
  },
): Promise<FreeReplyResponse> {
  let account: Omit<FreeReplyDeps, "safety"> | null = null;
  try {
    account = await deps.account();
  } catch {
    account = null;
  }
  if (!account) {
    const request = normaliseFreeRequest(raw);
    if (!request) return { status: "failed" };
    const gate = await keywordOnlySafetyCheck(request.message, { position: "free_chat" });
    return gate.action === "crisis-page" ? { status: "crisis" } : { status: "failed" };
  }
  let safety: SafetyCheck;
  try {
    safety = deps.safety();
  } catch {
    safety = keywordOnlySafetyCheck;
  }
  try {
    return await freeReply({ ...account, safety }, raw);
  } catch {
    return { status: "failed" };
  }
}
