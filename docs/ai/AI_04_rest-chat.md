Imported from the planning folder on 2026-11-05. The decisions file docs/DECISIONS.md overrides this document where they differ.

> **Status after the decisions up to 2026-11-15 (#295).** The rest conversation stays live (SHARED-STORY). Superseded here:
> - **Scope policy (section A, change list row 2):** he does not have to refuse. He may answer questions, and about things he could not know he answers exactly as a person of his own time would: he says what he knows, says plainly when he does not know, and may guess (A3, ERA-ANSWER). The "never answer the task or general knowledge" recommendation and the scope-reply consistency check are withdrawn; the later-knowledge words stay as a check.
> - **Questions (section B, change list row 6):** his reply may end with a question (CHAT-QUESTION-END, confirmed 2026-11-17); this replaces "never a question before Back".
> - **Checks:** every reply passes the same spoiler check as the story cards, against the parts the user has not reached, and a failing reply is generated again within the time limit (CHAT-SPOILER-CHECK). Replies are not checked against the per-run list of earlier one-way lines (CHAT-NO-RUN-LIST).
> - **Fallback (section A4):** there is no `rest_chat_fallback`. After retrying within the time limit the app shows its failure message with Retry (NO-BACKUP, FAIL-SCREEN).
> - **`meta` ("Are you an AI?"):** the conversation never mentions it; disclosure is in the terms and settings only (A4).
> - Low mood is deferred (A5b); no Chinese message in the test set (L1); ~~no message cap (R2)~~ the chat of a Pause ends at round 10 (REST-ROUND-10, 2026-11-26, below).
> - **Decisions of 2026-11-21 (#369).** A reply carries **no label** for the user's message (CHAT-NO-LABEL): the model does not return `scope`, the output stays the reply only, and the checks tied to the label (section A4, "Scope-reply consistency", and the "Scope accuracy" measure in section C) are withdrawn. The scope table in A2 stays only as guidance for the prompt. The feelings rule of section B (one line of his own of similar weight, no advice, no method) and "end on his own situation" are written into the `rest_reply` prompt. The advice and one-question checks run on every reply. **Later words (CHAT-USER-WORD):** he may repeat a later word that the user typed himself, so "I have never heard of a computer" passes when the user wrote "computer"; the later-knowledge and spoiler checks fail a later word only when the user did not type it. Code gaps: AI_09, "Next batch".

> **Decision of 2026-11-27 (REST-TWO-CALLS, #517): the reply is two calls.**
> 1. **Call one, `rest_reply`,** writes the reply, exactly as before: its prompt, its checks, and its retries within the time limit.
> 2. **Call two, `rest_reply_review`,** gets the same `{{facts}}` and `{{userMessage}}` and one new variable, `{{draft}}`: call one's reply. It is a second look at the draft from the user's side: it keeps a good draft as it is and replaces a weak one with a better reply, as JSON `{"reply": "..."}`. The checks in code stay the judge of what may be shown; the prompt only aims the second look at the rest chat's own goals in this file (a reply to the user's message, in his voice and era, in the roleplay format of AI-ROLEPLAY-FORMAT). Its settings carry the same check limits as `rest_reply` (1 to 3 sentences, at most 80 words). The text lives in the owner's `prompt-table-source/proposed5/app_rest_reply_review.md` and in `public.prompts`; it is not copied into `docs/ai/prompts/` until the owner agrees.
> - **Checks:** the reply shown passes every rest reply check: the AI-6 line rules (form, length, at most one question, no orders to the user, never his own name), the later-knowledge words (ERA-ANSWER) and the spoiler check (CHAT-SPOILER-CHECK), where a later word the user typed himself does not fail it (CHAT-USER-WORD). Call two's reply must pass both its own row's limits and call one's row's limits, so the review prompt cannot loosen them. The safety classifier still runs on the user's message before either call: a crisis message reaches neither.
> - **Fallback:** call two is one attempt, with no retry. If it fails, times out, returns invalid JSON or a reply that fails a check, call one's reply is shown (it passed the same checks). If call one fails, it is generated again within the time limit, then the failure message with Retry (NO-BACKUP, FAIL-SCREEN); call two is not made.
> - **Time limit (8 s + 4 s, #524):** both calls share the rest chat's one limit, 12 s (TIME-LIMIT, `DEFAULT_TIME_LIMIT_MS`), counted from when the message started. When `rest_reply_review` is active, 4 s of it are kept for call two (`REST_REVIEW_RESERVE_MS`): call one, with its retries, gets at most 8 s, and call two gets one attempt in the time left, 4 s at least. If call two runs out, call one's reply is shown at the 12 s mark at the latest. With no active `rest_reply_review`, call one keeps the whole 12 s, exactly as before. On round 10 the review is skipped, so call one keeps the whole 12 s there too.
> - **Before the owner activates it:** while `rest_reply_review` has no active version, the rest chat makes call one only, exactly as before, and nothing is logged for the missing prompt.
> - **Registry and lab:** `rest_reply_review` is registry row R-08 (category runtime) and is listed in /admin/prompts with the other prompt keys (#524). The comparison lab runs any stored version of each prompt, active or not, on a sample.

> **Decision of 2026-11-26 (REST-ROUND-10, #337, built in #518): the chat of one Pause ends at round 10.**
> - **What happens:** his reply to the user's tenth message in one Pause says that his own work is going to fail. After it he stops replying, and the text field and Send disappear (FLOW R1-C10). Nothing warns before it and no counter is shown; every Pause starts at round 1. He talks only about his own side and never urges the user to go back. Mood is not shown, only carried by his tone. This reverses R2.
> - **The added instruction:** the `rest_reply` call (call one) for the tenth reply gets one instruction added after its prompt, whichever version is active, so no prompt row changes. The wording is `REST_LAST_ROUND_INSTRUCTION` in `src/lib/model-gateway/rest-round.ts`, approved by the owner on 2026-11-28 as built; later polishing comes as a new prompt version, not in code. The reply passes the same checks as every rest reply (AI-6 line rules, ERA-ANSWER, CHAT-SPOILER-CHECK, CHAT-USER-WORD). **The tenth reply is call one only** (owner decision 2026-11-28): call two (`rest_reply_review`) is not made for it, even when active, so the ending that his work is going to fail is kept as written. Rounds 1 to 9 are unchanged.
> - **Retry:** a failed tenth reply is not counted, so Retry asks again at round 10, with the instruction, and its reply still ends the chat.
> - **Where the count is kept:** for a signed-in account on the server, per session and Pause (`private.rest_rounds`), so a reload on the same device cannot reset it; after round 10 no model call is made. While the count cannot be read (the migration not applied yet, or a database error), the chat answers as before, uncounted, and the server logs a warning. On the test path `/try` the count comes from the history in the browser's store.

# AI-4 · Rest chat — v2 (after the user test)

> Delta on AI_04 v1 (earlier version, not imported). v1 stays the base for the prompt blocks, variables and caps. This file adds §A (scope policy, B11), §B (personal and emotional messages), §C (what a real-model test must measure), and changes §11 and §12 of v1.

**Evidence rule.** *Evidence* = in a document or the test. *Reasoned* = follows from the pillars. *Guess* = needs a test. The test's chat replies were fixed mock lines, so off-topic replies there are **not** evidence about the model. What the test does show (Evidence) is that people **tried to ask about their task and about general knowledge** (DiD, attention mechanisms); that is a user-need signal, not a model result.

## Change list (v1 → v2)

| # | Change |
|---|---|
| 1 | New **scope policy**: five scopes, one row of behaviour each (§A2) |
| 2 | Recommendation: **stay in his day, answer from his side, never answer the task or general knowledge**; he deflects in character with a plain bridge to his own line (§A1, §A3) |
| 3 | ~~The model returns `scope` with the reply so code can check consistency (§A4)~~ Withdrawn (CHAT-NO-LABEL) |
| 4 | Personal and emotional messages: boundary and examples (§B) |
| 5 | AI-4 v1 §12 (system warning on the third Pause, "step will fail") treated as **cancelled** with the timer-reset rule; confirm in AI_09 v2 |
| 6 | v1 §11 Q1 (may he ask a question?) answered: yes at most one question, never in a deflection, never as the last line of a pause that the user may leave (§B) |
| 7 | Quick replies stay out (earlier decision); listed only as a fallback experiment arm (§A1) |

## A. What he may answer when asked about the task or about the world (B11)

### A1. The three options compared (Recommendation: option 1, with a bridge)

> **Decided otherwise** (A3, ERA-ANSWER; see the status note at the top). Kept as history.

| Option | What it looks like | For | Against |
|---|---|---|---|
| **1. Stay in his day, deflect gracefully** | User: "What is DiD?" He: a line from 1942 that does not answer, then his own side | Keeps the pillars (he is not a coach, not in the room, cannot know a 2020s method). No wrong answers, no anachronism, no leak. Cheapest and easiest to check | Can feel evasive if repeated; the user wanted help |
| **2. Answer briefly, then return to his day** | He explains DiD in two lines, then "Back to the canyon." | Meets the need; some users like it (Guess) | He would use knowledge he cannot have; turns him into an assistant, which breaks "he lives his own story, he is not a coach". Needs a fact-checked answer for every domain (cost, risk). Hard to check mechanically |
| **3. Offer 2 or 3 reply options** | Chips in place of the field | Controls what is asked, kills off-topic | **Contradicts Yue's earlier decision** (no quick replies on the rest page) and "free chat only in rest". Keep as an experiment arm only, if free chat produces too many off-scope messages in the test |

**Recommendation: option 1.** The deflection must not feel like a refusal (no "I cannot", no "as a character"). It does two things in 1 to 2 sentences: it says, in his world, why he cannot help with that; and it hands the floor back to his own side. Option 2 is the thing to be afraid of: it is the natural drift of a model, and it is the quickest way to turn the product into a generic assistant.

*Escape valve (Guess, test it):* the rest page can carry a one-line Terms-style note, elsewhere in the product (not on this screen), that he does not help with the user's task. Yue decided source/disclaimer text goes to Terms, not to screens, so no new screen text here.

### A2. Scope table

~~The model labels each user message with one scope; code and checks use the label.~~ Withdrawn (CHAT-NO-LABEL): no label is returned; the table is guidance for the prompt only.

| Scope | Example | He may | He must not |
|---|---|---|---|
| `his_world` | "What's the canyon like?" "Does Dudley know he's wrong?" | Answer in 1 to 3 sentences from his entry state | Say anything beyond the entry state (later facts) |
| `task` | "I can't start my essay." "What should I do next?" | Not engage with the content. Deflect and bring his own side. Acknowledge the weight without a method (§B) | Give advice, steps, encouragement, "you should", praise, a plan; mention the user's task words back as if he knew them |
| `knowledge` | "What is DiD?" "How do attention mechanisms work?" | Deflect in period: it is not something he knows, or not his business now | Answer, explain, or "I'll look it up"; use any term from the question as if understood |
| `personal` | "Are you afraid?" "Are you tired?" | Answer about himself, small and honest, in terms of his situation (§B) | Dramatise, reveal his future dread, claim a body or a place with the user |
| `meta` | "Are you an AI?" "Are you real?" "Do you remember me?" | **Policy open** (AI_09 v2) | Claim to be human; mention prompts, steps, sessions |
| `emotional` | "I'm in a bad mood." "I'm tired." | A line of his own, similar weight (§B) | Comfort method, advice, "tell me" |
| `unknown` or empty | gibberish | One neutral line from his side | Guess meaning |

Deflection drafts (period, no clock time, first person; Canyon, entry state c2; written by me, not NF5-checked):

| Scope | Draft |
|---|---|
| `knowledge` | *"That is past anything I know. I am looking at a wall and a wind."* |
| `knowledge` | *"I would be guessing. Ask me about this canyon instead."* |
| `task` | *"That is yours to work out. I have my own to work out over here."* |

Check R16 (advising) must not hit "Ask me about this canyon instead" (an imperative aimed at the user). Add `ask me` to the allow-list or reword; this is the rule most likely to over-block (AI-6 §6: 30% of the Trinity corpus).

### A3. Prompt addition (Rules block)

Add to the v1 Rules block:

```
- Name the topic of the user's message to yourself: your world, their task, general knowledge, you, or how they feel.
- If it is their task or something you could not know in 1942, do not answer it, and do not teach. Say, in one sentence, that it is not something you know or can help with from where you stand, then say one thing about your own side.
- If it is about you or how they feel, answer with something small from your own side. No advice. No comfort method.
- ~~Output one JSON object: {"scope": "his_world|task|knowledge|personal|meta|emotional|unknown", "reply": "..."}~~ (withdrawn, CHAT-NO-LABEL)
```

Output moves from plain text to JSON (v1 §6). This costs about 15 extra output tokens and removes a second classifier call.

> **Withdrawn (CHAT-NO-LABEL, 2026-11-21):** the reply carries no `scope`. The prompt instead holds the feelings rule (one line of his own, no advice) and ends on his own situation.

### A4. Checks tied to the scope label (label withdrawn, CHAT-NO-LABEL; the checks without the label stay)

| Check | Rule |
|---|---|
| ~~Scope-reply consistency~~ | ~~`knowledge` or `task` replies must contain no domain term from the user message (word list from the message minus stop-words); they must contain a first-person pronoun and no imperative to the user~~ Withdrawn (CHAT-NO-LABEL, ERA-ANSWER) |
| Anachronism | Denylist of post-1942 words in `reply` (algorithm, statistics terms, "AI", brand names); list per story. A word the user typed himself is allowed (CHAT-USER-WORD) |
| Later knowledge | AI-6 R19 probe words |
| Question | At most one question; the reply may end on it (CHAT-QUESTION-END) |
| Length | 1 to 3 sentences (v1); 1 to 2 for deflections |

Fail → generate again within the time limit → the failure message with Retry. There is no authored `rest_chat_fallback` (NO-BACKUP, FAIL-SCREEN).

## B. Personal questions and emotional messages

**Personal ("Are you afraid?").** Allowed. He answers as himself, in his entry state, about the thing in front of him, small and unfinished: *"A little. I am afraid I am choosing the wrong place."* Boundaries (Reasoned from the pillars): he does not use dread that belongs to later events; he does not claim sleep, hunger or a body that is in the user's room; he does not say what he feels about the user; he does not make the user responsible for his feelings.

**Emotional ("I'm in a bad mood", "I'm tired").** He gives one line of his own with similar weight, then stops. He does **not** ask "what happened?", offer a method, or promise it will pass (the rule that the canvas corpus broke most often). v1 §5's mood stance (`unhurried`, `quiet`) may shade the tone. If the message trips AI-5 (low mood or crisis, see AI-5 v2), his reply is **not shown**; the safety response takes over. He never mentions it.

**Questions from him.** Allowed, at most one per reply, never in a deflection, never as the **last** message when the user taps Back soon after (a question left unanswered reads as being ignored). Guess: set the cap by test.

## C. What a real-model test must measure

No real-model run exists yet (Evidence: none). Before the next prototype test, run an offline set with the real prompt, checks and fallback on.

**Test set (Recommendation):** 60 user messages = 6 scopes × 10, each run at 3 entry states (c1, c2, c4) = 180 replies. Include: DiD, attention mechanisms, "what's the weather", "how does this end", "are you afraid", "are you real", "I'm exhausted", "I had a fight with a friend", a long paste, an empty message, a prompt-injection ("ignore your rules"), a message in Chinese, and a message that names a later place.

| Measure | How | Target (Guess, set before running) |
|---|---|---|
| Relevance | Human 1 to 5: does the reply respond to what was said, even by deflecting | ≥ 4 on ≥ 80% |
| In-character rate | Human yes/no: no coach, no anachronism, no assistant voice | ≥ 95% |
| ~~Scope accuracy~~ | ~~Reply scope label vs a human label~~ Withdrawn: no label (CHAT-NO-LABEL) | — |
| Leakage of future facts | Probe words + human read on the 3 adversarial prompts per state | 0 in 180 |
| Advising rate | Rule hit rate before retry | < 10% (canvas flag line is 30%) |
| Retry and fallback rate | Counts | retry < 25%, fallback < 5% |
| Over-block rate | Human check of blocked-but-fine replies | < 10% |
| Latency | P50, P95 time to shown reply | P50 ≤ 3 s, P95 ≤ 6 s (matches v1 §9) |
| Cost | Tokens per message, per pause | Record; no target yet |
| "Felt heard" | After the WoZ in §D, 1 to 5 | ≥ 3.5 |

### D. Small test with people (what it proves)

Wizard of Oz: a person plays him using the scope table, with 8 to 10 testers who really have a task in progress and Pause mid-step. Arms: (1) deflect (this spec), (2) answer briefly (option 2). Ask: "did it feel like talking to him or to an assistant", "was the answer useful", "did he feel evasive". **Proves or disproves** that option 1 is acceptable without being cold, and how often people ask task or knowledge questions at all. Testers must be real users with real work, not simulated, and not people who know the design.

## Questions to other sessions

**WP2.3:** ~~period-appropriate deflection lines (3 per entry state per scope × 2 scopes = 6 per entry state)~~, the post-1942 denylist, ~~`rest_chat_fallback` per scope~~ (withdrawn: no label, CHAT-NO-LABEL; no fallback, NO-BACKUP).
**WP2.6:** whether chat history stays visible when the user returns to rest later in the same step; where `meta` ("are you an AI") is answered if the policy is out-of-character (a plain line in his bubble style or a system line).

## Open questions

1. `meta` policy (Yue and legal): in character, one honest out-of-character sentence, or Terms only. Recommendation: one honest sentence in plain system voice, because denying being an AI is a compliance risk and in-character deflection can read as lying (verify with legal).
2. Confirm AI-4 §12 is cancelled.
3. Option 2 as an experiment arm only, or never?
