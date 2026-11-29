# 0044: The free chat is saved in one table, gated on an active free_reply
- Status: proposed
- Date: 2026-11-29
- Issue: #519 (owner decisions of 2026-11-26 and 2026-11-27 on #337; prototype FREE-CHAT, #503)

## Context
FREE-CHAT gives each user one free chat per Companion, outside the session, once they have finished a Goal with him. Unlike the rest chat (whose messages stay on the device, `docs/decisions/0014`), its history must survive a reload and a sign-in on another device, and go with the account. Its prompt, `free_reply`, is written by the story-pipeline session and published by the owner later, so the code must ship without changing anything live.

## Options
| Option | For | Against |
|---|---|---|
| Keep the thread in the browser store, as the rest chat | No migration | Lost on another device; AC3 asks for it to survive a new device sign-in |
| A security-definer function that writes both rows | The person cannot write "his" rows | More SQL; the issue asks for row level security on a table |
| **A table with row level security (select and insert of own rows); the server action writes the message and his checked reply together** | Plain PostgREST reads and writes with the account's own session; RLS keeps accounts apart; deleted with the account | An account could insert a row as "him" (or "you") into its own thread with its own key: it only changes what that account's own chat shows and sends as context (`docs/api/free-chat.md`, known limit) |

## Decision
- **Table** `public.free_chat_messages (seq identity, user_id, companion_id, sender 'you'|'him', body 1..2000, created_at)`, migration `20261213000000_free_chat.sql` (a Human step). RLS: select and insert where `user_id = auth.uid()`; no update or delete policy; anon has no access. `delete_my_account()` deletes the rows before the auth user (and the foreign key cascades).
- **Write.** Only after his reply passed its checks, the server writes the message and the reply in one insert, in that order. A crisis message, a failed reply and a request that is refused write nothing. A reply that cannot be saved is still shown and logs `free_chat_save_failed`.
- **Read.** The page reads the newest 200 messages when it opens; the reply action reads the same from the database (not from the browser) for the safety context (the last two of the person's messages), the prompt's history (the last six) and CHAT-USER-WORD (all of the person's messages read).
- **Gate.** The entries (CPAGE, END) and the page show only when the account has finished a Goal with him, his Last seen story has a place, `free_reply` has an active version (`getActivePrompt("free_reply")`, an optional key) and the account is not in the study condition (#114). The page is not found otherwise.
- **Last seen.** The furthest of his stories with a session of this account (any state, the Story not turned off) is the Last seen story. "Begun" includes a session that was later restarted or is on hold: the user did begin that story with a plan, even though a restarted session does not count as story progress on the Life Path. The Last seen story's own later parts are not spoiler-checked: in the free chat the event is over and he knows that story (decided by the owner on 2026-11-29: also for a story still in progress, as the spec says); its stage 0 `story.place` is the header. The spoiler words are those of every later story (`laterStoryWords` with no Step reached, from the live stage 0 in the content, #526); after his last story there are none.
- **Model.** One call, `free_reply`, through the gateway's common pipeline (parse, the free chat's own line checks, the spoiler check with CHAT-USER-WORD; retries with the reason within the 12 s time limit). No round limit and no counter.
- **Checks (owner decision 2026-11-29, #545).** In the free chat he looks back on his life with someone he trusts, so he speaks freely; the rest chat's line rules rejected natural replies and caused retries and slow answers. `free_reply` keeps only: JSON `{"reply": "..."}`, not empty, no Chinese characters, no failure wording, no AI words (even when the person typed one), the own-name label dropped, and a silent safeguard of 400 words against a runaway answer; then the spoiler check unchanged. It drops the dash, hook word, ending, praise, backstage, order, first person, question and sentence and word limit rules, and reads no `checks` setting (a row without one is valid). `rest_reply` and `rest_reply_review` keep every check.
- **Back.** From END the link carries the session id (`?from=<session>`), so ‹ Back returns to that summary; otherwise to his Life Path.

## Consequences
- The migration must be applied before the owner activates a `free_reply` version; until then nothing reads the table.
- The END page renders the entry's link counting its own session as finished, because the last Done can still be on its way to the account; the button shows only when finishing the run reports that the server holds a finished Goal with him (`talk` from `finishRunAction`, `endTalkCompanion`; owner decision 2026-11-29). If the last Done never reached the server, the button stays hidden, so there is no dead link. Hidden entries while `free_reply` is inactive are covered by unit tests only (owner decision 2026-11-29).
- CPAGE-S does not exist in the app (a Companion with stories opens CPAGE), so the CPAGE entry covers it.
