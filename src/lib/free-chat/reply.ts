import type { StoryContent } from "@/lib/content/types";
import type { ModelGateway } from "@/lib/model-gateway";
import type { AccountProgress } from "@/lib/progress/account-progress";
import { generationInputs } from "@/lib/prototype/story-inputs";
import { keywordOnlySafetyCheck, type SafetyCheck } from "@/lib/safety/check";
import { gateFreeText } from "@/lib/safety/crisis";
import { FREE_CHAT_HISTORY_LIMIT, type FreeChatHistory, type FreeChatMessage } from "./history";
import { freeChatOpen, freeChatView, laterThanLastSeen, storySoFar } from "./last-seen";

/**
 * His reply in the free chat (FREE-CHAT, #519), for a signed-in account.
 *
 * 1. The safety layer runs first on every message (keyword check, then the classifier, with the
 *    person's last two saved messages as context). A crisis message gets no reply, is never saved
 *    and never reaches the reply model.
 * 2. The chat must be open: a finished Goal with him, story data, and an active `free_reply`
 *    (without it the gateway fails the call: no stored text stands in, NO-BACKUP).
 * 3. One `free_reply` call with its own checks (#545, not the rest chat's line rules); the spoiler words are those of his stories
 *    after the Last seen story. No round limit and no counter.
 * 4. A reply that passed is saved together with the message; a failed reply saves nothing (the
 *    page shows the failure with Retry, which sends the same message again).
 */

export type FreeReplyResponse =
  { status: "ok"; text: string } | { status: "failed" } | { status: "crisis" };

/** The longest message sent to the model (a silent safeguard, as in the rest chat). */
export const FREE_MESSAGE_MAX_CHARS = 1_000;

const COMPANION_ID = /^[a-z][a-z0-9-]*$/;

export type FreeReplyRequest = { companionId: string; message: string };

/** The request as the page sends it, or null when it is not one. */
export function normaliseFreeRequest(raw: unknown): FreeReplyRequest | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { companionId, message } = raw as Record<string, unknown>;
  if (typeof companionId !== "string" || !COMPANION_ID.test(companionId)) return null;
  if (typeof message !== "string") return null;
  const text = message.trim().slice(0, FREE_MESSAGE_MAX_CHARS);
  return text.length > 0 ? { companionId, message: text } : null;
}

export type FreeReplyDeps = {
  /** Null when the model is not configured: the reply fails (no test data here). */
  gateway: ModelGateway | null;
  safety?: SafetyCheck;
  history: FreeChatHistory;
  /** Read only after the safety check, so a crisis message never waits for them. */
  loadContent: () => Promise<StoryContent | null>;
  loadProgress: () => Promise<AccountProgress | null>;
  /** Told when the reply was shown but could not be saved (no text, only that it happened). */
  warn?: (problem: "save") => void;
  /**
   * True when this account may not use the free chat (the study condition, #114). Asked only
   * after the safety check, so a failed read can never keep a crisis message from S1 (review I-1);
   * a read that throws refuses.
   */
  refused?: () => Promise<boolean>;
  /** How long the history read for the safety context may take (default 3 s). */
  historyTimeoutMs?: number;
};

/** The history read for the safety context never holds the safety check for long (review M-6). */
export const FREE_HISTORY_READ_TIMEOUT_MS = 3_000;

const within = <T>(work: Promise<T>, ms: number): Promise<T | null> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });

/** Crisis text is never in what reaches the model, as in the rest chat. */
const safeText = (message: FreeChatMessage) =>
  message.from === "him" || gateFreeText(message.text).action === "continue";

export async function freeReply(deps: FreeReplyDeps, raw: unknown): Promise<FreeReplyResponse> {
  const request = normaliseFreeRequest(raw);
  if (!request) return { status: "failed" };
  const safety = deps.safety ?? keywordOnlySafetyCheck;
  let saved: FreeChatMessage[] | null = null;
  try {
    saved = await within(
      deps.history.read(request.companionId, FREE_CHAT_HISTORY_LIMIT),
      deps.historyTimeoutMs ?? FREE_HISTORY_READ_TIMEOUT_MS,
    );
  } catch {
    saved = null;
  }
  const previous = (saved ?? []).filter((item) => item.from === "you").map((item) => item.text);
  const context = { position: "free_chat" as const, previous };
  // A check that throws falls back to the keyword layer, never to "no check".
  const gate = await safety(request.message, context).catch(() =>
    keywordOnlySafetyCheck(request.message, context),
  );
  if (gate.action === "crisis-page") return { status: "crisis" };
  if (deps.refused && (await deps.refused().catch(() => true))) return { status: "failed" };
  if (!deps.gateway || saved === null) return { status: "failed" };

  const [content, progress] = await Promise.all([
    deps.loadContent().catch(() => null),
    deps.loadProgress().catch(() => null),
  ]);
  if (!content || !progress) return { status: "failed" };
  const view = freeChatView(content, progress, request.companionId);
  if (!freeChatOpen(view)) return { status: "failed" };
  const { lastSeen } = view;
  const inputs = generationInputs(content, lastSeen.storyId);
  const kept = saved.filter(safeText);

  let text: string | null = null;
  try {
    const result = await deps.gateway.writeFreeReply({
      companionName: inputs.companionName,
      userMessage: request.message,
      facts: freeFacts(inputs),
      place: lastSeen.place,
      storySoFar: storySoFar(content, request.companionId, lastSeen),
      wholeLife: lastSeen.wholeLife,
      history: kept,
      forbidTerms: inputs.forbidTerms,
      // CHAT-USER-WORD: everything the person typed in this free chat, this message included.
      userTexts: [
        ...kept.filter((item) => item.from === "you").map((item) => item.text),
        request.message,
      ],
      ...laterThanLastSeen(content, request.companionId, lastSeen),
    });
    if (result.source === "generated" && result.text.trim()) text = result.text.trim();
  } catch {
    text = null;
  }
  if (text === null) return { status: "failed" };
  try {
    await deps.history.append(request.companionId, request.message, text);
  } catch {
    deps.warn?.("save");
  }
  return { status: "ok", text };
}

/** Who he is in the Last seen story, the place, its goal sentence, the era rule and the tone. */
function freeFacts(inputs: ReturnType<typeof generationInputs>): string {
  return [
    inputs.who,
    // A stored place may end with a full stop already (review M-5): never "..".
    `Place: ${inputs.place.replace(/[.\s]+$/, "")}.`,
    inputs.goalShort,
    "If he is asked something he could not know, he answers as a person of his own time would: he says what he knows, says plainly when he does not know, and may guess.",
  ]
    .filter(Boolean)
    .join(" ");
}
