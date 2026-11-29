"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useAppText } from "@/lib/app-text/provider";
import type { FreeChatMessage } from "@/lib/free-chat/history";
import type { FreeReplyResponse } from "@/lib/free-chat/reply";
import { gateFreeText } from "@/lib/safety/crisis";
import { CrisisPage } from "../../../safety/crisis-page";
import { loadFreeReply } from "./actions";

/** Three quiet dots appear only when a reply takes longer than this (as on R1-C). */
const DOTS_AFTER_MS = 600;

const noSubscription = () => () => {};

/**
 * FREE-CHAT (#519, prototype #503): the look of R1-C outside the session. Header ‹ Back and
 * "Last seen: <place>" (one line with an ellipsis, the full place in the title attribute); the
 * saved thread; the composer. No chapter number, mood label, limit or counter. On the first visit
 * the thread is empty and he does not write first (owner default 2); there is no divider between
 * earlier and new messages (owner default 3).
 */
export function FreeChat({
  companionId,
  place,
  history,
  backHref,
  backLabel,
  loadReply = loadFreeReply,
}: {
  companionId: string;
  place: string;
  /** The saved thread, oldest first; null when it could not be read. */
  history: FreeChatMessage[] | null;
  backHref: string;
  backLabel: string;
  loadReply?: (request: { companionId: string; message: string }) => Promise<FreeReplyResponse>;
}) {
  const failureText = useAppText("ui.R1.fail.body");
  const retryLabel = useAppText("ui.R1.fail.retry");
  const [messages, setMessages] = useState<FreeChatMessage[]>(history ?? []);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [showDots, setShowDots] = useState(false);
  const [replyFailed, setReplyFailed] = useState(false);
  const [crisis, setCrisis] = useState(false);
  const log = useRef<HTMLElement>(null);
  // Ready once the page runs in the browser, so Send never meets a page that is not live yet.
  const ready = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const unreadable = history === null;

  const shown = messages.length;
  useEffect(() => {
    const element = log.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [shown, showDots, replyFailed]);

  useEffect(() => {
    if (!waiting) return;
    const id = window.setTimeout(() => setShowDots(true), DOTS_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [waiting]);

  function askForReply(message: string) {
    setShowDots(false);
    setWaiting(true);
    setReplyFailed(false);
    loadReply({ companionId, message })
      .catch((): FreeReplyResponse => ({ status: "failed" }))
      .then((result) => {
        setWaiting(false);
        if (result.status === "ok") {
          setMessages((current) => [...current, { from: "him", text: result.text }]);
        } else if (result.status === "crisis") {
          // The server's check flagged it: the message is discarded, never kept or saved.
          setMessages((current) =>
            current.at(-1)?.from === "you" && current.at(-1)?.text === message
              ? current.slice(0, -1)
              : current,
          );
          setCrisis(true);
        } else {
          setReplyFailed(true);
        }
      });
  }

  function onSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waiting || unreadable) return;
    const text = draft.trim();
    if (text.length === 0) return;
    // Every message passes the safety gate first; crisis text is discarded and never sent.
    if (gateFreeText(text).action === "crisis-page") {
      setDraft("");
      setCrisis(true);
      return;
    }
    setDraft("");
    setMessages((current) => [...current, { from: "you", text }]);
    askForReply(text);
  }

  function onRetry() {
    const last = messages.at(-1);
    if (last?.from === "you") askForReply(last.text);
  }

  if (crisis) {
    return <CrisisPage onBack={() => setCrisis(false)} />;
  }

  return (
    <main className="rest-page free-page" data-ready={ready ? "true" : "false"}>
      <header className="free-header">
        <Link
          aria-label={backLabel}
          className="button-plain button-small free-back"
          href={backHref}
        >
          <span aria-hidden="true">‹&nbsp;</span>Back
        </Link>
        <p className="free-last-seen" title={`Last seen: ${place}`}>
          Last seen: {place}
        </p>
      </header>

      <section aria-label="Conversation" aria-live="polite" className="rest-log" ref={log}>
        {unreadable ? (
          <div className="rest-failure">
            <p>{failureText}</p>
            <button
              className="button-filled button-small"
              onClick={() => window.location.reload()}
              type="button"
            >
              {retryLabel}
            </button>
          </div>
        ) : null}
        {messages.map((message, position) =>
          message.from === "him" ? (
            <figure className="rest-slip" data-testid="his-message" key={position}>
              <span aria-hidden="true" className="focus-tape" />
              <p>{message.text}</p>
            </figure>
          ) : (
            <p className="rest-yours" data-testid="your-message" key={position}>
              {message.text}
            </p>
          ),
        )}
        {waiting && showDots ? (
          <p aria-hidden="true" className="rest-dots">
            <span />
            <span />
            <span />
          </p>
        ) : null}
        {replyFailed && !waiting ? (
          <div className="rest-failure">
            <p>{failureText}</p>
            <button className="button-filled button-small" onClick={onRetry} type="button">
              {retryLabel}
            </button>
          </div>
        ) : null}
      </section>

      {unreadable ? null : (
        <form className="rest-composer" onSubmit={onSend}>
          <label className="sr-only" htmlFor="free-message">
            Message
          </label>
          <input
            autoComplete="off"
            className="rest-field"
            id="free-message"
            onChange={(event) => setDraft(event.target.value)}
            type="text"
            value={draft}
          />
          <button aria-label="Send" className="rest-send" disabled={waiting} type="submit">
            <span aria-hidden="true">↑</span>
          </button>
        </form>
      )}
    </main>
  );
}
