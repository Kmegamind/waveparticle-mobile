# Decision log

This file records every product decision that overrides an older document. When this file and another document disagree, this file wins. Each decision has an id that matches the planning folder (`1_Projects/Newfeatures/PRODUCT_doc-map-and-open-decisions_2026-11-04_v1_draft.md`).

Decider: Yue (product owner). Dates are the day the decision was given.

The specification documents were brought in line with the decisions up to 2026-11-15 in issue #295, and with the decisions of 2026-11-21 in issue #369.

## 1. Decided

### Scope and platform

| Id | Date | Decision | Consequences |
|---|---|---|---|
| S1 | 2026-11-04 | Release 1 contains everything in the current wireframes: Home, companion browsing, Life Path, goal dialogue, Goals and Me, focus page with story cards, rest conversation, summary. | This is larger than the recommended vertical slice. The backlog is split into milestones so that a testable core loop comes first. |
| S3, G5 | 2026-11-04 | The text a user writes (goal names, step names, step descriptions) is stored on our server, tied to the account (Supabase). | History works across devices. A clear privacy notice and account deletion are required. |
| S2 | 2026-11-05, 2026-11-24 | **Resolved 2026-11-24:** the product owner tested on a real iPhone and a real Android phone (issue #153): vibration, notifications and the clock behave as expected. The test covered what the phones can do; it does not decide how a time-up notification is delivered to a locked screen, which waits on the owner (#116). Earlier finding (2026-11-05): mobile web background timers are not reliable, so the clock must use timestamps. iOS/iPadOS Home Screen web apps support Web Push from 16.4 onward, but notifications still require permission, a service worker and an installed eligible web app. Vibration is optional and is not promised across phones. | Keep haptics and lock-screen notifications capability-gated and opt-in. Do not use a page timer for elapsed time. The 00:00 haptic (US-PLAT-3, #115) is built and follows the time-up signal setting. See [`docs/research/2026-11-05-phone-features.md`](research/2026-11-05-phone-features.md). |

### Focus page and rest conversation

| Id | Date | Decision | Consequences |
|---|---|---|---|
| F1 | 2026-11-04, refined 2026-11-05 | Pause has no limit and no timer reset. Pausing never adds a screen, a pop-up or a penalty. Every Pause opens the same conversation: the character first sends a message about the snag his own task has hit and how he feels about it (a Pause means his side of the story has stalled). The message is generated live. The prompt receives the number of the pause. From the third Pause in one step, the prompt changes: every Pause stalls his own story and he remembers the earlier setbacks, so the new stuck situation is much harder and he says he is worried that he may fail. **Changed 2026-11-12 (decision PAUSE-3): he never gives the user an instruction and never asks the user to stop pausing.** | The change lives entirely in the prompt (pause count passed in, rules for the third pause and after). No new screen. The earlier "comments once" idea and the quiet line (A2, C7) are replaced by this. **From the fourth pause on, the same strong tone continues in new words each time; nothing else happens (decided 2026-11-05).** |
| F2 | 2026-11-04 | Leaving the app freezes the step clock. A setting named "Keep the clock running when I leave" is available. | A phone call is not quitting. |
| F3 | 2026-11-04 | Done never asks a question and is always allowed. Every Done can be undone. | A short Undo is shown after each Done, as it already is after the last step. |
| F4 | 2026-11-04 | Enforcement stops at level 1: when the user returns, the character shows a card about his own situation. Level 2 (one opt-in notification) is not built or tested. Level 3 (blocking apps) is never built. | No push notifications in Release 1 for this purpose. |
| F5 | earlier | Signals: a light vibration at 00:00, no vibration for a new card by default, nothing on the lock screen by default. | Checked: S2 was resolved on 2026-11-24 by the product owner's test on a real iPhone and a real Android phone (#153). How a lock-screen notification reaches a locked screen is still for the owner to decide (#116). |
| X3 | 2026-11-05 | After Done, the next step opens on the same page. The clock shows the new target, holds for 1.2 seconds, then starts without a tap. Done is greyed out during the hold. | There is no landing page (screens L1 and L2 are removed). |

### Story cards

| Id | Date | Decision | Consequences |
|---|---|---|---|
| X2, X6 | 2026-11-05 | A step opens with exactly one card. Further cards appear one at a time while the user works. Cards form a stack: one card is visible, a new card sits on top, swiping the top card left shows the previous card, swiping right brings the newer card back. Dots show position. Two buttons (Earlier card, Newer card) give the same function without a gesture. | The prototype showed four cards at step start, which is wrong. The content reveal schedule and the number of cards per step must change. |
| C2 | 2026-11-05 | Each story marks 2 to 4 key slices (turning points), confirmed by the content owner. A key slice ends a step when possible. When there are fewer steps than key slices, the summary lists the merged key moments, one first-person line each. | The goal dialogue does not forbid few steps. |
| M2 | 2026-11-05, refined the same day | The background card, told in the character's own voice at the start of the story, introduces the people who are present. There are no short introduction phrases in later cards, and no separate "what you need to know" screen. Names are not tappable. | Replaces the earlier rule of an introduction phrase of about 12 words in the first card where each person appears. A person who arrives mid-chapter is introduced only through the story's own words. |
| QUOTED-DIALOGUE | 2026-11-21 | The introduction check (M2) ignores text inside quotation marks: straight and curly, double and single where they enclose speech. A line like "My name is Oppenheimer." said to another person is dialogue, not him introducing himself. An introduction in his own voice outside quotes still fails. | Card text is not edited. An apostrophe inside a word (don't) is not a quote. Issue #365. |

### Cards, steps and time (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| T1 | 2026-11-05 | The character's goal mirrors the user's goal. If the user has x steps of y minutes each, the character also has x steps of y minutes each. The whole story is given to the AI with the instruction: the story is divided into x steps; according to the story's progress, split each step sensibly into n story cards. The number n is chosen by the AI for each step and is not fixed (five was only an example). A card appears every y divided by n minutes during that step. | Replaces the fixed 15-minute and 10-minute proposals and the idea of five cards. Cards belong to steps; each step has its own stack that starts again with one card. Assumption to confirm: the n cards include the card shown when the step opens. |
| T2 | 2026-11-05 | The user may choose any number of steps. There is no maximum. The goal dialogue asks, in this order: the user's task, the time available, then whether to split the task into finer steps. The assistant proposes a split and the user can adjust it. The question suits users who have a detailed task. | Replaces the maximum of 5 or 6 steps. |
| T3 | 2026-11-05 | The story is treated as a whole. The number and duration of the user's steps are matched by an AI that distributes the story across them; the content of each step may vary. Story slices do not decide how many steps there are. **Decided: the AI writes each step's cards live from the story's facts and the key turning points (given as must-use facts). Every card passes the same checks as authored cards (first person, no future facts, no clock times). The pre-written cards from the 8 slices remain as the safety net when a card fails the checks or generation is slow.** **Changed 2026-11-12 (decision NO-BACKUP): there is no safety net of pre-written cards. A card that fails the checks is generated again within the time limit.** **Changed 2026-11-14 (decisions SHARED-STORY and CARDS-PER-PART): story cards are made ahead once per story part and shared; the app spreads the parts across the user's steps.** | The key-slice rule (C2) still holds: key moments are inputs the AI must use, and the summary lists any that were merged. The content team's work shifts to the facts, the leak map, the checks and the reference examples (formerly called fallback cards). |
| T4 | 2026-11-05 | When the user first enters the story, an extra background card is shown first. It is not progress, so it is not counted among the n story cards. It tells who is in the story, the places, and the knowledge needed. | Assumption to confirm: it appears once at the start of the goal, not at the start of every step. |
| T5 | 2026-11-05 | Start over restarts the character's night, because the character's task has failed. | Resolves the open conflict between the story design and the prototype note. |
| T6 | 2026-11-05, final version the same day | **There is no time limit on resuming.** However long the user was away, they can resume their task. Before the clock restarts, a pop-up appears in which the character says what he did during that time and how he felt. When the user taps the start button in the pop-up, the original task resumes and the clock starts. This version replaces the earlier same-day rule and the 24-hour cut-off. | Removes the 24-hour rule, the Start-from-step-1 behaviour, the "not completed" History entry for lapsed tasks, and the older "Home keeps the task after 24 hours" rule. The pop-up text is generated by the AI. Open: in which return cases the pop-up appears (see the open list). |

### Goal dialogue, plan and content (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| R2 | 2026-11-05 | ~~The rest conversation has no message limit and no hidden cap.~~ **Reversed 2026-11-26 (REST-ROUND-10, #518):** in one Pause the rest chat stops after his reply to the tenth message. | Removes the 30-message cap proposed for cost control; cost control is handled elsewhere (for example per-message length). There is still no counter and no warning (REST-ROUND-10). |
| D1a | 2026-11-05 | The user types their own goal in a free text box. There is no restriction on what a goal can be and no list of unsupported kinds. | Remove "supported kinds" and "explicitly unsupported kinds" from the documents and the user stories. |
| D1b | 2026-11-05 | How a plan is split for different kinds of goals is the job of the AI planning prompt (a planning expert that already exists in the AI workflow). The product documents do not specify splitting rules per kind. | The repository must receive the real planning prompt from the AI workflow; the text in docs/ai/AI_01 is only a placeholder. |
| D1c | 2026-11-05 | Each step has a short title and a description of one or two sentences that expands the title (what to do and what to watch for). Example: title "English reading", description "Do the reading questions; pay attention to ..." | The description is generated with the plan and shown on the focus page. |
| D1d | 2026-11-05 | The plan always matches the time the user gave, so there is no "plan is longer than your time" message. The user can edit fully: change each step's time, the number of steps, the titles and descriptions. If the edits change the total, the goal's time follows the edits. | Removes the over-time line. |
| D3 | 2026-11-05 | The background card is told in the character's own voice, as storytelling: who is here, where this is, and what each person knows. It is never written from a third-party point of view, to keep the experience fully immersive. | Replaces the proposal of a three-line summary. |
| D4 | 2026-11-05, refined the same day | All 26 stories in the story database can be played in the first demo, because the content is generated live by the AI. The Life Path shows all 26 chapters. **Chapters are played in order: chapters ahead of the current one are visible but not tappable.** | The earlier idea of "coming soon" chapters is gone; chapters are not locked because of missing content, only by order. FLOW must not make later rows tappable. ~~Authored fallback cards exist for only two stories.~~ Changed (NO-BACKUP): no stored or authored text is ever shown; the authored cards of two stories are reference examples and evaluation material only, and the cards shown are the made-ahead, published cards (SHARED-STORY, PUBLISH-FIRST). |
| G1 | 2026-11-05 | History shows the date, the duration and the steps the user marked as done. A "step the user marked as done" means a step on which the user pressed Done; it is not text the user typed. A session record page is added. | The weekly total row is removed. |
| G4 | 2026-11-05 | A one-time goal moves to Done automatically when its last step is finished. | |
| X5 | 2026-11-05 | The listen button is not in the first demo. | Confirmed. |

### Return pop-up (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| R1 | 2026-11-05 | The return pop-up (the character says what he did and how he felt, then the user taps a start button to restart the clock) appears when the user taps Back from the rest conversation, and when the user returns to the app after being away for 5 minutes or more. A shorter glance at another app resumes the clock with no pop-up. | The pop-up text is generated by the AI. The return line on the card stack and the separate "away card" are not needed for this purpose. |

### Defaults accepted by Yue (2026-11-05)

Yue replied "use the defaults" to the following list.

| Id | Decision | Consequences |
|---|---|---|
| D2 | Tone by moment and "three small turns of feeling per step" are rules inside the AI prompts, not product requirements. Every card must make sense on its own so a user can look back at it. A plainer English version is not in the first demo. | The AI prompts carry the tone rules. No reading-level setting in Me. |
| G2 | The session record page shows the date, the duration, the goal name and the steps the user marked done. It opens from Me, History. | Rows in History become tappable. |
| G3 | Settings have one "Signals" sub-page (for example vibration at 00:00 and keeping the clock running when leaving). There is no reading-level setting. | |
| H3 | For tired or low-mood users, only what the character shows is adjusted, never what he says. | |
| H4 | The wording of the "hardest afternoon of his life" promise in user-facing copy is softened. | |
| H5 | After finishing, Home keeps a small trace of the character. | |
| H6 | On the first visit Home shows one card and no sample data. | |
| H7 | After a long absence with nothing in progress, Home shows no "welcome back". | |
| D5 | ~~For the 24 stories without pre-written cards, a few generic fallback lines in the character's voice are shown if generation fails or is slow.~~ **Withdrawn 2026-11-12 (decision NO-BACKUP): no stored lines are ever shown to the user.** | |
| A7 | The end-of-story line is written by the model. Data retention by the model provider depends on the provider's terms and is not decided now. | |
| S2 | Engineering checks which phone features (vibration, lock-screen alerts, background timers) a web app can use on iPhone and Android. | Not a product decision. Resolved on 2026-11-24 by the product owner's device test (#153); see S2 under Decided. |

### Goal dialogue order (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| D1e | 2026-11-05 | The optional "how do you feel about this task?" question is removed. The goal dialogue is: goal, time, then "split into finer steps?". | The plan prompt receives no feeling. FLOW screen GD3 is the split question only. |

### Time-up and card timing (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| T8 | 2026-11-05 | The last story card of a step arrives exactly when the clock reaches 00:00 and is written to say the character is still at it. There is no separate time-up card. At 00:00 nothing else happens except the light vibration already decided; the clock stays at 00:00 until the user presses Done. | The n story cards of a step arrive at y/n, 2y/n, ... y minutes after the step starts. |
| T9 | 2026-11-05 | Details settled by default while applying the decisions: the first step opens with the background card as its one card; steps after the first open with the card about what he just finished (the landing of the previous step); the n story cards then arrive on the schedule in T8; the background card is the oldest card in the stack and needs no button to dismiss; Home's Continue and the Goals Continue go through the same return pop-up rule as other returns (pop-up when the user was away 5 minutes or more). | Stated here so the documents agree; reverse if Yue disagrees. |

### Goal dialogue and return details (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| D1f | 2026-11-05 | A vague goal gets no follow-up question. The planning prompt handles vague goals by turning them into concrete first steps, and the user can edit them. The goal dialogue has three turns: goal, time, split question. | Removes FR-START-5's follow-up and the follow-up line slot. |
| T10 | 2026-11-05 | Return details settled by default: with "Keep the clock running when I leave" on, leaving the app does not stop the clock, so there is no return pop-up for that case (the pop-up still appears after Back from the rest conversation); system back on the return pop-up goes to Home and the step stays paused. The Back button on the rest page is named "Back to step" (not "Back to task"), to follow the vocabulary Companion, Goal, Step. | |

### Sign-in and model provider (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| LOGIN | 2026-11-05 | Users sign in with an email address and a password. | Not magic links: a link in an email opens in the browser, not in the app installed to the Home Screen, which gives a session in one place and not the other. The sign-in issues (US-ACC-1, US-ACC-2) need a password reset by email and the rules for a valid password; whether the email address must be confirmed is decided in those issues. Supabase email sign-in is switched on. |
| LOGIN-CONFIRM | 2026-11-05 | Email confirmation is required before a newly registered account can sign in. | Sign-up tells the user to confirm the email first; sign-in remains unavailable until Supabase reports a confirmed account. |
| PROV | 2026-11-05 | DeepSeek is the first model provider to benchmark in issue #130, with Gemini as the comparison. | The benchmark needs a DeepSeek key in the local `.env` (the name is in `.env.example`); issue #130 asks for at least two providers, and Gemini (Google) is the comparison provider (decided 2026-11-05; its key goes in `.env` as `GEMINI_API_KEY`). Open, and not settled by this choice: the provider's data-retention terms (A7b) and where user text is processed. User goals, steps and chat text would be sent to DeepSeek's servers, so the privacy notice (US-ACC-4) and a legal review must cover that before real users are invited. ~~The safety classifier (A5) and the checks on generated text stay in our code, not with the provider.~~ **Changed 2026-11-22 (decision SAFETY-PROVIDER, owner decision): the safety classifier runs through the same provider, and all free text goes to it for classification; the checks on generated text stay in our code.** |

### Card limits (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| T7 | 2026-11-05 | The gap between cards is at least 5 minutes, and a step has between 1 and 5 cards. The AI is told these limits and the app ignores any extra cards it returns. A step of 10 minutes therefore has at most 2 cards. | Limits apply to the n story cards, not to the extra background card. |

### Rules removed or deferred (2026-11-05)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| H8 | 2026-11-05 | The rule "he never waits for the user" is deleted. There is no rule about whether he waits. The AI writes freely; if he says he waits, he waits; if not, nothing is said. User experience comes first. There is no guilt problem now because the bond between user and character is still light. | No prompt change for this. The constitution wording about "waiting for you" needs no change. |
| N1 | 2026-11-05 | The "start rate" north-star measure and the success-measures section are removed from the PRD. Measurement will be designed later. | PRD section 9 becomes a one-line note. |
| ACC | 2026-11-05 | The user must create an account as soon as they open the product. | The earlier plan to ask for sign-up after the first finished step is cancelled. |
| A5b | 2026-11-05 | Safety tier 2 (low mood) is not in the first demo, because its rules are complicated. The first demo has the crisis tier (real hotlines by region) and ordinary stress only. | Amends A5. |

### Story map and entry

| Id | Date | Decision | Consequences |
|---|---|---|---|
| M1 | 2026-11-05 | New users start at chapter 1 of the character's path. There is no designated entry story. | The existing authored content covers chapter 8 ("finding the place") and the Trinity night only. Chapter 1 content must be written. |
| M3 | 2026-11-05 | No markers for turning points or scenes on the map rows or on the current card. | |
| M4 | 2026-11-05 | No user-facing switch to turn the story off in Release 1. An internal research flag only. A Quiet mode may be tested later. | |

### Language

| Id | Date | Decision | Consequences |
|---|---|---|---|
| L1 | 2026-11-05 | Release 1 is English only. There is no language setting anywhere, no Chinese interface, and no Chinese test sets. | Remove the Language row from the prototype and from the Me page. Remove Chinese test-set work from the AI to-do list. |

### Vocabulary and fields

| Id | Date | Decision | Consequences |
|---|---|---|---|
| X1 | 2026-11-05 | The words are Companion, Goal and Step. The words Mission and Task are not used for the user's work. | All documents, screens and code identifiers follow this. |
| X4 | 2026-11-05 | "Start with…" is cancelled everywhere. | The short step description, generated with the plan and shown read-only, replaces it. |

### AI behaviour

| Id | Date | Decision | Consequences |
|---|---|---|---|
| C1 | 2026-11-05 | The AI workflow is already configured: the AI first generates a stuck story, then the character describes his predicament and how he feels. This is live generation. | Authored snag lines become reference examples and evaluation material only and are never shown to the user (changed 2026-11-12, decision NO-BACKUP). The content team supplies the generator's inputs (scene table, allowed props, allowed names, rules). Confirmed 2026-11-21 (PAUSE-TWO-CALLS): two calls, with the category and the prop chosen by code; one scene table per Story (SCENE-PER-STORY). |
| A3 | 2026-11-05 | The rest conversation is in the character's world and voice. He may answer questions; he does not have to refuse. | Resolved 2026-11-12 (decision ERA-ANSWER): he answers as a person of his own time would, and may guess about things he could not know. |
| A4 | 2026-11-05 | The fact that the character is AI is disclosed only in the terms and in settings. The conversation does not mention it. | Legal risk: some regions require a clear answer when a user asks directly. Check with a lawyer before release. |
| A5 | 2026-11-05, amended by A5b | Safety had three tiers (crisis, low mood, ordinary stress) in Release 1; the low-mood tier is now deferred (A5b), with a classifier and real hotlines by region. | Replaces the earlier decision to park safety. Needs legal and clinical review, a hotline list by region, English test sets, and a logging rule. |
| A6, H2 | 2026-11-05 | The line shown when the user returns after hours is generated live by the AI. | ~~A small authored fallback is still required.~~ Withdrawn 2026-11-12 (decision NO-BACKUP). |

### Decisions of 2026-11-12

Yue answered the questions raised by the three audits (AI specifications, product documents, content and character pack). Ids are descriptive on purpose.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| CHAT-QUESTION-END | 2026-11-12 | In the rest conversation, his reply may end on its one question. One-way lines (step cards, stuck story, return pop-up) still end with a full stop. | The line check accepts a rest reply ending in "?" (issue #215). |
| CHAT-NO-RUN-LIST | 2026-11-12 | Rest chat replies are not checked against the per-run list of earlier one-way lines (exact repeat, same three-word opening, similarity). | They answer the user and are not one-way lines. Recorded in issue #215. |
| PAUSE-3 | 2026-11-12 | Every Pause means the character's own story is blocked, and the AI generates a new stuck story each time. From the third Pause the stuck situation is much harder, and because he remembers the earlier setbacks he says he is worried he may fail. The message is never an instruction to the user and never asks the user to stop pausing. | Replaces the wording in F1 that had him ask the user not to pause again. The pause prompt receives the pause number. |
| TIME-WORDS | 2026-11-12 | In the return pop-up the character may describe how the time felt in any words he would use ("a while", "it felt very long"). It is not limited to one phrase. | Applies to R1 and T6. Open: whether exact clock numbers are allowed; until decided they stay out. |
| ERA-ANSWER | 2026-11-12 | When the user asks something the character could not know, he answers exactly as a person of his own time would: he says what he knows, says plainly when he does not know, and may guess. | Resolves the open part of A3. A list of later-knowledge words stays as a check. Refined 2026-11-21 (CHAT-USER-WORD): a later word the user typed himself does not fail his reply. |
| NO-BACKUP | 2026-11-12 | No stored or pre-written text is ever shown to the user. Everything shown (background card, step cards, stuck story, pause message, return pop-up, closing line, goal split) is generated live for the situation, because a backup would make the product features meaningless. The first card of the next step is generated ahead of time, during the previous step. If generation takes long, the user waits up to a time limit that is set by testing. A card that fails the checks is generated again within that limit. **Changed 2026-11-14 (decision SHARED-STORY): the background card, step cards and closing line are made ahead and read before publishing; this rule now covers the live parts only.** **Changed 2026-11-21 (decision PUBLISH-FIRST): they are read after publishing, not before.** | Withdraws the safety nets in T3, D5 and A6/H2 and the fallback role in C1. Existing authored cards (the Trinity night, "finding the place", Moriarty story 1) become reference examples and evaluation material. The model gateway's stored fallback lines must be replaced by the failure behaviour below. |
| FAIL-SCREEN | 2026-11-12 | If generation still fails after retrying within the time limit (for example the network is down), the app shows one calm message in the app's own voice, for example "He is not here right now. Please try again.", with a retry button. The step clock does not start while this message is shown. No stored story text is substituted. | Wording and the time limit are decided later by testing. |
| END-TONE | 2026-11-12 | The closing line at the end of a story tells what happened to the character that day and how he feels about it. It does not count the user's pauses and does not judge the user. | Replaces the smooth-or-rough mood that depended on the number of stuck events. |
| READ-STATUS | 2026-11-12 | Every written or generated piece of content that Yue must judge (for example a character's cards) carries one of three states: written, checked by script, read by a person. Only Yue, or a person Yue names, may set "read by a person". **Changed 2026-11-21 (decision PUBLISH-FIRST): "read by a person" is not a condition for publishing; Yue reads published content on the phone and a published card can be edited.** | A script check passing never counts as "read". ~~Content that nobody has read is not treated as approved.~~ Withdrawn 2026-11-21 (PUBLISH-FIRST): published content that nobody has read is live. |
| PERIODS | 2026-11-12 | The user never sees dates or ages for a story. The Life Path groups stories into named periods, like chapters of a book (for Oppenheimer for example his youth, the Berkeley period, the Manhattan Project period). | Removes the date precision and age rules from the story-record requirements (issue #45) and the approximate-date flag. The period names are drafted later for Yue to approve. |
| CARD-LENGTH | 2026-11-12 | A story card is one to three sentences and at most 45 words. The background card is at most 70 words. | To be revisited after Yue reads real generated cards. |
| CARD-NEW | 2026-11-12 | Every card must contain something new: a card that repeats earlier information is not acceptable. | The checks and the prompts enforce it. |
| KEY-MOMENTS-DRAFT | 2026-11-12 | The machine-derived key moments stay for now, marked unconfirmed. Yue and the content owner review them later. | The confirmed flag set on all of them is reset to unconfirmed. |
| KNOWLEDGE-CHECK | 2026-11-12 | The background knowledge, names and notes in the planning story database are cross-checked first. What can be used directly is imported; for the rest Yue and the team decide the final content together. | Nothing is imported before the cross-check. |
| GOAL-TIME | 2026-11-12 | If the goal text already says how long the user will work ("study chemistry for one hour"), the goal dialogue does not ask for the time again. It shows the time it understood, and the user can change it. | Refines T2 and D1e. |
| TIME-SLIDER | 2026-11-12 | The time question is a slider from 0 to 3 hours. No fixed example times such as "one hour" are shown. If the goal text already states a time, the question is skipped (GOAL-TIME). Source: Yue's round 2 answers, `_handoff/2026-11-12-spec-audit/01_DECISIONS_FROM_YUE_2026-11-12.md`, "Time questions". | Replaces the quick replies (30 min, 1 hour, 2 hours) and the typed time box of US-GD-3. "Not sure" stays. Built in issue #32. |
| STEP-EDIT | 2026-11-12 | The user can edit steps freely: rename, change minutes without a minimum or maximum other than one minute, add, delete, and move up or down with buttons. The goal's time follows the edits (D1d). | Adds the move buttons. |
| NO-STEP-COUNT | 2026-11-12 | The character's lines never state the number of steps or how many are left. He speaks only about his own story. | |
| NO-READ-ALOUD | 2026-11-12 | The writing rules for cards that sound good when read aloud are not done now. | The story "Cards written so that they can be read aloud" (issue #108) is parked. |
| TEST-LATER | 2026-11-12 | The first user test is chosen after the live-generation demo works, so the test uses the real product. | |
| ACCOUNT-SCREENS | 2026-11-12 | The sign-in, sign-up, email confirmation, forgot-password, new-password and account-deletion screens are added to the screen list. | A documentation change only. |
| SUMMARY-RECORD | 2026-11-12 | The record on the summary screen shows only the plan length and the focus time, with no verdict. | |
| OTHER-COMPANIONS | 2026-11-12 | The other six companions of the old product are out of scope for Release 1 until each has a content plan. | Only Oppenheimer and Moriarty are being built. |
| MORIARTY-1 | 2026-11-12 | Moriarty has one overall theme, "The Invisible Empire", and every one of his stories has its own goal that serves that theme. | A character pack has one theme and one goal per story. |
| MORIARTY-2 | 2026-11-12 | The original-novel version is the base and is adapted freely. The BBC-style Moriarty of the old Python application is not used. | |
| MORIARTY-3 | 2026-11-12 | The story does not have to follow the source text, so he may say how he feels; the general voice rule that characters say their feelings directly stays for him. | |
| MORIARTY-4 | 2026-11-12 | His eighth story is included. It ends just before the fall at the waterfall and has an open ending. Because the character is adapted, new stories follow after it. | The waterfall is not the end of his path, so his knowledge cut-off and forbidden words are reworked. |
| MORIARTY-5 | 2026-11-12 | There is no "intellectual game with the user". His game is against Holmes. His relationship with the user is trust. | |
| MORIARTY-6 | 2026-11-12 | Yue first reads the 31 cards of Moriarty story 1 and marks which sound like him and which do not. These become the evaluation baseline. Stories 2 to 7 wait for that. | |

### Decisions of 2026-11-14

| Id | Date | Decision | Consequences |
|---|---|---|---|
| SESSION-PAGES-OPEN | 2026-11-14 | The signed-in session pages (`/goal`, `/focus`, `/rest`, `/end`) are no longer gated by `PROTOTYPE_ENABLED`. They exist in every environment for signed-in users. The owner monitors usage and accepts the model-call cost without a per-account cap. | Every link to them always shows. Sign-in is still required. The per-account daily cap (#256) stays in "Later". The per-browser daily limit of 20 stays on `/goal` and `/try` until #256 (a daily cap per signed-in account) is built, unless the owner switches it off for the test stage (TEST-NO-CAP). The sign-in-free test path `/try` stays gated exactly as before (`docs/decisions/0011`). Issue #278. |
| SHARED-STORY | 2026-11-14 | The story content is made ahead of time, once per story, and shared by all users: the background card, the step story cards and the closing line. A person reads it before it is published. **Changed 2026-11-21 (decision PUBLISH-FIRST): it is published first; Yue reads it on the phone afterwards and a published card can be edited.** Only the pause message, the rest conversation, the return pop-up and the goal split are generated live. | Reverses the live-card part of T3 and the "everything live" part of NO-BACKUP. NO-BACKUP still holds for the live parts: no stored text stands in for a failed live message, and FAIL-SCREEN applies to them. The existing `step_cards` and `closing_line` prompts become prompts for making stories ahead, not for live calls. |
| CARDS-PER-PART | 2026-11-14 | Story cards are made for each part of a story, not for each number of user steps. When the user starts a story, the app spreads the parts across however many steps the user has (example: 4 parts and 2 steps gives parts 1 and 2 in step 1, parts 3 and 4 in step 2). | Replaces "an AI distributes the story across the steps" in T3. The spreading is plain app code (`src/lib/story/start.ts`), with no model call. |
| ADMIN | 2026-11-14 | A content admin website at `/admin` in the same app lets writers and the product manager edit Companions, stories, cards, app text, prompts and checks, and (amended 2026-11-23, HOTLINES) the hotline list, which only the admin role edits and publishes; writers may only read it, and the product owner owns it. Every change is a draft first and goes live only when someone presses Publish; an older version can be restored. The app reads only published content. | Only signed-in accounts with the admin or writer role can open it, checked on the server. It builds on the prompts table (`docs/decisions/0015`) and the story content tables (#284). Plan and prototype: Yue's product folder, `content-admin/`. |
| APP-TEXT | 2026-11-14 | The app's own words (button labels, messages, empty states) are stored in the database under fixed keys, for example `ui.F3.fail.body`. If the database cannot answer, the app shows the text written in the code, so a screen is never blank. | New. This is interface text, not story text, so NO-BACKUP does not apply to it. |
| PROMPT-PARTS | 2026-11-14 | Every prompt is built from four parts: the shared base, the historical or fictional rules, the Companion, and the story. Each part has its own version. Every generated card and live message records the prompt version that wrote it. | Removes the remaining hard-coded Oppenheimer text from prompts and checks. |
| NAMING | 2026-11-15 | One naming scheme for the admin, the database, the documents and the issues: admin pages `ADM-nn`, pipelines `FL-n`, Companions `chr.<short>.<field>`, stories `<short>.<slug>`, cards `crd.<story>.<part>.<kind>`, app text `ui.<screen>.<slot>`, prompts `PR-<feature>.<name> v<n>`, checks `CK-<letter><nn>` (G all Companions, C one Companion, S one story, H historical only, F fictional only, R rest conversation). Screen ids (`docs/FLOW.md`) and AI feature ids (AI-1 to AI-10) are kept. Short names: `opp`, `mor`, `dra`. | Versions are `v1`, `v2` and are never reused. Card, period and prompt names are refined by NAMING-CODE (2026-11-18). |
| LEN-CARD | 2026-11-15 | CARD-LENGTH applies everywhere: a step story card is 1 to 3 sentences and at most 45 words; the background card at most 70 words; the closing line 1 to 3 sentences and at most 45 words. A card over the limit cannot be published. | The content model's 2 to 4 sentences and 60 words, and the closing line's 40 words in the prompt settings, are replaced. |
| LEN-CARD-WIDE | 2026-11-28 | A made-ahead (published) step story card should be 1 to 4 sentences and at most 60 words. Over the limit is a warning, not a block: the admin card checks and `npm run check:export-cards` show it, clearly labelled, but it does not stop Publish, the switch-over check or the export check. This replaces the step-card part of LEN-CARD (1 to 3 sentences, 45 words) and of CARD-LENGTH for made-ahead cards only. Live step-card replies stay at 1 to 3 sentences and 45 words. The background card (at most 70 words, still blocks) and the closing line (1 to 3 sentences, at most 45 words) are unchanged. The owner decided "the 86 cards pass, as they are" and does not want this changed again. | The story pipeline wrote the Snape and Oppenheimer cards to 60 words and 4 sentences. Sentences are counted as before and the cards are not rewritten: 82 Oppenheimer step cards over 4 sentences and 4 over 60 words (86 cards) now show a warning and pass. Issue #523. |
| LEN-PAUSE | 2026-11-15 | His pause message (the snag in his own work, on the rest page) is 1 or 2 sentences and at most 30 words. | From the third pause he must say both the harder snag and that he is worried (PAUSE-3); 20 words is too tight. Replaces 20 (prompt settings, AI_03) and 25 (content model). ~~Main still checks 20 words (`docs/ai/prompts/stuck_story.md`); a code gap for the next batch (PAUSE-TWO-CALLS).~~ Built in #56: 30 words, also a cap in code. |
| STORY-PARTS | 2026-11-15 | A story has 2 to 5 parts (the Companion's tasks in that story). | Moriarty's four fit. With CARDS-PER-PART, stories need not have the same number of parts. |
| NO-FALLBACK-TABLES | 2026-11-15 | The hand-written fallback cards and their tables are removed from the content model and the product requirements. | Follows NO-BACKUP and SHARED-STORY. |
| FICTION-RULES | 2026-11-15 | The rule "every quotation must be in the source" applies to historical Companions only. A fictional Companion's notebook may invent freely but must stay consistent with that Companion's world record, which is stored with the Companion. | The fictional notebook prompt is split into the fictional rules and the world record when the prompt library is built. |
| KEY-UNCONFIRMED | 2026-11-15 | The 54 machine-derived key moments are stored as unconfirmed when the content moves into the database, and wait for review. | Applies KEY-MOMENTS-DRAFT to the data, which still marks them all confirmed. |
| DATES-ADMIN-ONLY | 2026-11-15 | Exact dates stay in the notebooks for writers (ordering and fact checks) and are visible only in the admin. They are never passed to a card prompt, and the checks reject a year, date or age in a card. | Applies PERIODS to the model inputs. |
| CHAT-SPOILER-CHECK | 2026-11-15 | Every rest conversation reply passes the same spoiler check as the story cards, against the parts the user has not reached. A failing reply is generated again within the time limit. | New check on the rest reply. Refined 2026-11-21 (CHAT-USER-WORD): a later word the user typed himself does not fail the reply. |
| CLOSING-AHEAD | 2026-11-15 | The closing line is made ahead with the story's cards and read and published with them. | Follows SHARED-STORY. END-TONE still applies. Changed 2026-11-21 (PUBLISH-FIRST): it is published with the cards and read afterwards. |

### Decisions of 2026-11-17

Yue answered the 19 questions that the specs clean-up (issue #295, pull request #296) left open. Recorded in issue #298.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| CARDS-SPREAD | 2026-11-17 | The cards of all parts are spread across the user's Steps in story order. No card is ever dropped, so T7's 1-to-5 limit no longer cuts cards. More cards in a Step means closer together, fewer means further apart. Every Step gets at least one new card. With more Steps than parts, a part's cards are split across neighbouring Steps. There is no special "just finished" card at the start of a Step and no special "still at it" card at 00:00. | Replaces T8's last card and T9's opening card for later Steps, and T7's card limit. |
| LEAK-BY-PART | 2026-11-17 | The spoiler check runs when cards are made and before publishing, against the parts after the card's own part. | "A key slice ends a Step" (C2) is withdrawn. |
| FAIL-PREMADE | 2026-11-17 | If pre-made cards or the closing line fail to load, the app shows the failure screen with Retry (FAIL-SCREEN). The clock does not start. | Extends FAIL-SCREEN to made-ahead content. |
| FIXED-LINES | 2026-11-17 | His goal-dialogue lines picked from written lists are authored fixed lines (APP-TEXT), not "stored text" under NO-BACKUP. | |
| HOME-LINE | 2026-11-17 | The Home card line is the last line he said in the user's most recent session, stored in that session's record. There are no separate status lines. | |
| STEP-RANGE | 2026-11-17 | A Step is 1 to 1440 minutes. | Sets the maximum that STEP-EDIT left open. |
| NO-ROUNDING | 2026-11-17 | The goal time is not rounded to 15 minutes. A new Step defaults to 15 minutes. | |
| SLIDER-RANGE | 2026-11-17 | The time slider runs from 1 minute to 3 hours. There is no 0. | Refines TIME-SLIDER. |
| JUST-SPLIT-AFTER-SEND | 2026-11-29 | "Just split it" is offered only after the goal is sent, on GD2 under the time slider. It is not on the opening screen (GD1). It skips the time question and splits with 30 minutes, or with the time already chosen if the user went back to GD2 after choosing one. Source: Yue, #539. | Replaces the GD1 shortcut of FR-START-4 and US-GD-3. |
| TAP-SIZE | 2026-11-17 | The Move up and Move down buttons are at least 44 by 44 px. | Code follow-up, not part of the documentation change. Replaces the 44 by 35 px area of pull request #273. |
| OFFLINE-RESUME | 2026-11-17 | Going back to a Step offline shows the failure screen with Retry. | Removes the R-OFF promise "You can still go back to your Step". |
| PORTRAIT-SHEET | 2026-11-17 | Tapping his portrait on the focus page opens the "Who I am" sheet, as in prototype v4 F1-C. | Code follow-up. |
| DONE-LINE | 2026-11-20 | Each finished Step's line under "What I have done" in the "Who I am" sheet is the first sentence of the last card shown in that Step. No model call. | Gives FLOW F1-C's "one line per finished Step" a source, since CARDS-SPREAD removed the "just finished" card the prototype took it from (#72). |
| AGE-TEXT | 2026-11-17 | `{age}` in a Companion's period text is visible only in the admin and never reaches a prompt. | Applies DATES-ADMIN-ONLY. |
| LEN-RETURN | 2026-11-17 | The return pop-up is 1 or 2 sentences and at most 30 words. | Replaces 25 to 40 words (content model) and 14 words (AI spec). |
| SAFETY-PREMADE | 2026-11-21 | Pre-made content (cards, closing line) gets only the banned style words (`BANNED` in `src/lib/model-gateway/checks.ts`), the same as the admin save check, before publishing. The further AI-6 line rules for live replies (hook, form, len, name, back, praise, first_person, failure_text, you) do not apply to pre-made cards. | Changes the 2026-11-17 wording "The output safety check also runs on pre-made content before publishing". The other card checks stay (LEN-CARD, LEAK-BY-PART). Issues #55 and #378. |
| CHAT-QUESTION-END (confirmed) | 2026-11-17 | A rest reply may end with a question. This replaces "never a question before Back". | Confirms CHAT-QUESTION-END of 2026-11-12. |
| US-CON-5 | 2026-11-17 | The user story US-CON-5 is settled by CARD-NEW. | The unrecorded "blocked by C3" is removed. |
| US-FMT-7 | 2026-11-17 | The user story US-FMT-7 stays parked and unchanged. | |

### Decisions of 2026-11-18

Yue approved these five recommendations on 2026-11-17 and 2026-11-18. They answer the points that pull request #299 left open. Recorded in issue #305.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| CARD-TIMING | 2026-11-18 | Cards arrive evenly through the Step's time, as before. The last card of a Step arrives at the end of the Step; it is not a special card. The first card of the next Step is simply the story's next card, at the start of that Step. | Settles the timing that CARDS-SPREAD left open. |
| NO-MERGED-MOMENTS | 2026-11-18 | The summary no longer lists "merged key moments". This covers the summary (END) and the record of a finished Story (`/me/history/<session>/chapter`, US-MAP-10); neither lists key moments. | Withdraws US-MAP-9 AC4, C2's summary list and the key moments on the record (US-MAP-10). |
| LEAK-BY-PART-ONLY | 2026-11-18 | FR-STORY-9 ("a card is limited to what he knew where the Step starts") is replaced by the spoiler check against the parts after the card's own part (LEAK-BY-PART), because parts can be split across Steps. | |
| REST-OFFLINE | 2026-11-18 | The rest page offline also shows the failure screen with Retry. | Removes the "no retry" line of R-OFF. |
| CLOSING-FAIL | 2026-11-18 | If the closing line cannot be loaded, the summary shows the failure screen with Retry. | The summary has no clock, so FAIL-PREMADE's "the clock does not start" does not apply there. |

### The content admin's look (2026-11-18)

Yue decided these on 2026-11-18. Recorded in issue #313.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| ADMIN-DESKTOP | 2026-11-18 | The content admin (`/admin`) is a desktop web tool for company staff, not a phone screen. At desktop widths it looks like the admin prototype (`content-admin/admin-prototype_2026-11-14_v1.html`; ADM-14 and ADM-15 are drawn in `docs/design/prototype/admin-hotlines_2026-11-23_v1.html`, added 2026-11-24 for #118, and the owner's file stays the reference for every other admin page): its colours light and dark, its type sizes and font lists (as written, none loaded; **changed 2026-11-25 (ADMIN-FONTS): the fonts are loaded**), its page margin (**added 2026-11-25, ADMIN-MARGIN**), spacing, buttons, menu rows, tables inside panels, state pills, id chips and breadcrumbs. Its minimum width is 1024 px. It has no phone-width layout, and the phone app's rules (the 44 by 44 px tap size, `DESIGN.md` tokens and controls) do not apply to it. | Reverses the #287 design spec's look choice ("`DESIGN.md` tokens only, no prototype teal, no IBM Plex or Fraunces") for the admin only. The phone app keeps the app's own design (`DESIGN.md`). The admin's values are the `--adm-*` tokens in `src/app/tokens.css`. |
| NAMING-CODE | 2026-11-18 | NAMING is refined to match the code. Period names are numbered: `chr.<short>.period.<n>` (for example `chr.opp.period.2`). Cards are numbered within their part: `crd.<short>.<story>.p<n>.c<n>`, and the background card is `crd.<short>.<story>.bg`; a card's kind is not part of its key. Prompts are named by their table key (`plan_split`, `step_cards`, `stuck_story`, `rest_reply`, `return_popup`, `closing_line`, `retry_hints`) with versions `v1`, `v2`, never reused. | Replaces NAMING's `crd.<story>.<part>.<kind>` and `PR-<feature>.<name> v<n>`, which no code uses. No code changes. |

### Decisions of 2026-11-21

Yue answered the ten questions in `docs/sprints/decisions-needed_2026-11-21.md`. Recorded in issue #369. Decision 7 (the planning prompt) added no new id: P1 stayed open until 2026-11-24 (PLAN-PROMPT).

| Id | Date | Decision | Consequences |
|---|---|---|---|
| STORY-LINES-LATER | 2026-11-21 | The three stored lines of a Story (the present-tense line for the current card, the past-tense memory line and the carry line) are not fixed. Yue will add a framework with the character's inner thoughts later. | Nothing is built for these lines now. Issue #45 waits for that framework and is not closed. Today (main) Life Path rows show the Story's goal sentence and the carry line is written with the closing line; this is a fact about main, not a requirement (FR-MAP-4, FR-MAP-5, FR-END-1, US-CON-1). Changed 2026-11-29 (CARRY-ON-END): a story's published carry line is shown on END with its published closing line. |
| PUBLISH-FIRST | 2026-11-21 | There is no human review gate. Made-ahead content (the background card, the step story cards, the closing line and the scene table) is published first. Yue reads it on the phone afterwards, and a published card can be edited and published again. | Changes SHARED-STORY, READ-STATUS and CLOSING-AHEAD: "read by a person" is not a condition for publishing, and published content that nobody has read is live. The automatic card checks stay: a card that fails them or is over its length limit cannot be published (LEN-CARD, LEAK-BY-PART, SAFETY-PREMADE). Issues #46, #48 and #84. |
| SCENE-PER-STORY | 2026-11-21 | Each Story has one scene table, as drafted (`scene` in `docs/demo/<story>.stage0.json`: people present, allowed names, props, one pause prop, later words). There are no weather or light scales. Reading it is not a gate (PUBLISH-FIRST). | Replaces the scene per entry state and the one-way scales of rain, wind and sky (C5 proposal, FR-CONTENT-6, US-CON-4). The table is an input to the pause message and to the checks (C1). Issues #64 and #65. |
| PAUSE-TWO-CALLS | 2026-11-21 | The pause message is made with two calls, as in C1 and FR-REST-2: first the stuck story, then his description of the predicament and his feelings. Code chooses the snag category and the prop, as in `docs/ai/AI_03` section A1. The message he shows is 1 or 2 sentences and at most 30 words (LEN-PAUSE). | Confirms C1 and FR-REST-2. ~~Code gap for the next batch: main makes one call (`stuck_story`) with a 20-word limit, no category and no prop, and there is no prompt for the second call (`docs/ai/AI_09`, "Next batch").~~ Built in #56: `stuck_story` version 3 and `pause_predicament` version 1; the code picks the category and the prop. |
| CHAT-NO-LABEL | 2026-11-21 | A rest reply carries no label for the user's message (his world, the user's work, knowledge, him, feelings, unclear). The feelings rule (one line of his own, no advice) and "end on his own situation" are written into the rest reply prompt. | Withdraws the scope label, the `scope` field in the answer and the checks tied to it (`docs/ai/AI_04` sections A2 to A4, AI_09 T11, US-AI-6). The advice and one-question checks keep running on every reply. Issue #59. |
| CHAT-USER-WORD | 2026-11-21 | In the rest conversation he may repeat a later word that the user typed himself. Example: "I have never heard of a computer" passes when the user wrote "computer". | Refines the later-knowledge words check (ERA-ANSWER) and the spoiler check on replies (CHAT-SPOILER-CHECK): a later word fails a reply only when the user did not type it. Issues #59 and #60. |
| GOAL-SHAPE-LOCAL | 2026-11-21 | Version 1 decides the Goal's shape (specific, vague, big or unknown) with the local rule `classifyGoalShape` (`src/lib/prototype/goal-lines.ts`), with no model call. A model call may be added later. | Changes FR-START-5, FR-AI-3, FR-AI-5 and FR-AI-9: the goal text goes to the model only for the split (and to the safety classifier). The problem points in the current prompts are to be marked for a later full rewrite (`docs/ai/AI_01`, `AI_01a`). Issue #40. |
| NO-DENYLIST | 2026-11-21 | There is no word list of dangerous method or instruction words. The output guard is the shared checks (the AI-6 rules and the banned words in `src/lib/model-gateway/checks.ts`); the style checks stay. | Withdraws "an output guard with a denylist owned by compliance" (FR-SAFETY-12, `docs/ai/AI_05` section 3, US-SAF-9). SAFETY-PREMADE still holds, as changed on 2026-11-21: pre-made content gets only the banned style words before publishing, not the other AI-6 line rules. Issue #55. |
| END-LINE-PENDING | 2026-11-21 | His line after the final Story must exist; its prompt is designed later. Finishing all Stories also unlocks a long-term chat with that Companion. Both are pending. | Listed with the Later items (section 4; PRD 10.5). FR-MAP-11 and FR-END-6 wait for that prompt. Whether a new session after the end replays the last Story is not decided. Issue #52. The long-term chat is replaced by the free chat, open after one finished Goal (FREE-CHAT, 2026-11-27). |

### Safety classifier (2026-11-22)

Yue decided the blocking gaps of issue #117 (US-SAF-4) on 2026-11-22; the other answers follow the engineering recommendations accepted the same day.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| SAFETY-PROVIDER | 2026-11-22 | The safety classifier runs through the same AI provider as the other live calls, through the gateway's provider settings. Optional separate settings (`SAFETY_MODEL_API_KEY`, `SAFETY_MODEL_API_URL`, `SAFETY_MODEL_NAME`) can point it at another model. All free text goes to the provider for classification. | Changes PROV ("the classifier stays in our code") and FR-SAFETY-3 ("never sends it to a model"): crisis text is never sent to the reply model; a message the keyword layer flags is sent to no model at all, the classifier included. Privacy notice and A7b cover the classifier too. Issue #117. |
| SAFETY-CHECK-FIRST | 2026-11-22 | The classifier runs before the reply call, the split or any save, not in parallel with them. It has one attempt and 1.5 seconds, the prompt read included. | Adds at most 1.5 s to a free-text submission. Replaces "in parallel with the AI-1 or AI-4 call" in `docs/ai/AI_05_safety.md` section 4. |
| SAFETY-TIERS-2 | 2026-11-22 | The classifier answers `crisis`, `stress` (everyday pressure) or `none`, or `unsure`, which counts as crisis (an ambiguous message is treated as a crisis). An answer that is not exactly one of these is a classifier failure. The keyword layer's low-mood match counts as stress (A5b). The higher tier wins. English only; no language field (L1). | The prompt is `safety_classifier` in `public.prompts` (`docs/ai/prompts/safety_classifier.md`). |
| SAFETY-CONTEXT | 2026-11-22 | The classifier sees the message and at most the two earlier messages of the same field: in the rest chat the person's earlier messages (never his); in the goal dialogue and single-value fields none. Nothing is stored for this. | Earlier messages the keyword layer flagged are left out. |
| SAFETY-ALARM | 2026-11-22 | When the classifier fails or takes longer than 1.5 seconds, the keyword layer decides alone, the server logs an error line, and a webhook is posted to the server-only setting `SAFETY_ALARM_WEBHOOK_URL` at most once a day (UTC), on the day's first failure, with its time and reason; later failures that day are in the server log and the day counter, not in the webhook (fix round 1, I2: a post on the first failure cannot carry the day's total; whether the owner also wants a daily digest is an open question). The webhook never carries user text. Without the setting the server only logs. | A day counter shared by all server instances (`private.safety_alarm_days`). Issue #117. |
| SAFETY-FIELDS | 2026-11-22 | The classifier runs on every free-text field with a server-side check: the rest chat (both pages), the goal dialogue's goal line, the split, Start (the goal, the title, and the Steps in pieces of whole Steps up to 2,000 characters) and the Goal rename. In the rest chat, the person's earlier messages he has not answered are checked again, with their own context, and dropped from what he sees when flagged or when the re-check fails. The browser keeps its keyword-only check; the Goals search box stays on the device. | Calls per submission (fix round 2, N2): one for a goal line, a split or a rename. A rest message: one, plus one for each earlier message of the person he has not answered (at most 3, usually none; they appear only after a crisis page or a failed reply). Start: one for the goal, one for the title, and one per piece of whole Steps up to 2,000 characters (a usual Plan is one or two pieces; the worst case, 50 Steps with long descriptions, is 50 pieces, so 52 calls at once). All calls of one submission run at the same time, so the wait stays at most 1.5 s. A burst the provider refuses or slows (rate limits) is safe: each piece that fails is decided by the keyword layer alone and raises the alarm; for a rest message's earlier messages a failed re-check drops that message from what he sees. The cost is accepted under SESSION-PAGES-OPEN as an owner item to confirm (#393); the calls do not count toward the `/try` daily limit. |
| SAFETY-FIELDS-NAME | 2026-11-23 | Extends SAFETY-FIELDS (owner decision via #392): the display name on Me also has a server-side check. The length check (1 to 60 characters) runs first, then the keyword layer and the classifier, with no earlier messages (a one-off field), then the save. Crisis and unsure save nothing and show S1 in place of Me, at the same address; Back returns to Me in edit mode with the field emptied, and the saved name is unchanged. Stress and none save as before; a failed or slow classifier leaves the keyword layer to decide alone, and the name is saved. Position `display_name`. There is no browser-side check on this field. | One classifier call per save. A name that passes the keyword layer goes to the model provider for the safety check, so the privacy notice must name the display name among the checked fields (US-ACC-4); it does since #398 (notice dated November 23, 2026). Names saved before this change are not checked again. On S1 at `/me` the app header and the tab bar stay visible, because the shell decides them from the address (FLOW.md 3.2 says S1 has no tab bar; hiding it needs a shell change, left open). |

### Story card checks in the admin (2026-11-23)

Yue answered the open choices of issue #377 (pull request #394, `docs/decisions/0028`) on 2026-11-23.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| ROLLBACK-WARN | 2026-11-23 | Rolling back a story card shows a warning, never a block. Before a roll back, both roll back buttons for story cards (the card's Versions in ADM-06 and the row in Publish history) run the same checks as Publish, the whole-Story checks included, on the version that would become live. If it has problems, the admin sees them and confirms; on confirm the roll back runs as before. With no problems there is no extra step. | The server never refuses a roll back for a check problem (`docs/decisions/0023` stays). Prompts, app text and Companion and story fields roll back as before. Issue #377. |
| CARD-PAIR-OTHERS | 2026-11-23 | A problem between two other cards of a Story does not block publishing a card. Only problems that involve the card itself block it: an earlier card it repeats, or a later card that would repeat it. | Fixing either card of a failing pair is always allowed. Both cards of the pair show the problem. Issue #377. |
| FIX-BY-ACCOUNT | 2026-11-23 | The SQL fix for the published cards (`scripts/story-cards/fix-published.mjs`) publishes as the admin account named with `--by`, so each Publish history row names that account. | The owner runs it with their own admin account (`docs/deploy.md`, Story cards). Issue #377. |

### Planning prompt (2026-11-24)

Yue supplied the planning prompt on 2026-11-24 (batch 2, answer A; issue #40). It closes open item P1.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| PLAN-PROMPT | 2026-11-24 | The goal split (AI-1, call 1b) uses the owner's planning prompt, word for word: `docs/ai/prompts/plan_split.md` version 2, the same text in `docs/ai/AI_01_goal-split.md` section 4. The old prompt was `5_Code/Waveparticle-python-main/services/llm_service.py` lines 99-147. The code checks stay: title at most 40 characters, Step title at most 80, Step description at most 40 words, minutes positive whole numbers that add up to the total, no limit on the number of Steps, no multiples of 15. The Goal's shape stays the local rule (GOAL-SHAPE-LOCAL). | Closes P1. The outdated rules in AI_01 section 4 are marked removed. The owner publishes version 2 in `/admin/prompts` (or loads it with the prompt import). Issue #40. |

### Help lines by region (2026-11-23)

Yue answered the blocking questions of issue #118 (US-SAF-5) on 2026-11-23. The other points follow the engineering recommendations of the same day, which were accepted with these answers (issue #402).

| Id | Date | Decision | Consequences |
|---|---|---|---|
| SAFETY-REGION | 2026-11-23 | The country for help lines is the one the user chooses under Me, Country (ME-REGION). The app never reads a location: no IP address or country header, no device location, no guess from the browser language or time zone. There is **no default country**. When no country is chosen, S1 shows the international directory link, a clearly labelled line "If you are in the United States: call or text 988", and a "Choose your country" link to Me (S1-0). When the chosen country has an entry in the hotline list, S1 shows that entry (S1-E). When it has none, S1 shows the directory (S1-N). The directory link is **always** shown on S1, as a text link, never as a third button. | Settles PRD 7.6 and `docs/ai/AI_05_safety.md` section 7 item 2. Changes FR-ME-2, US-SAF-2 and US-SAF-5 (they no longer assume that the app knows the user's region). The words of S1 stay subject to the legal and clinical review (US-SAF-8, #121). |
| SAFETY-REGION-STORE | 2026-11-23 | The chosen country is stored on the account (`profiles`), with a copy on the phone so S1 works offline. It is included in the data export and removed when the account is deleted. The privacy notice gets one sentence for it, and its date changes. | The phone copy holds the country and its published entry, so S1 works offline; it is refreshed whenever the app reads the account, and removed at sign out. A signed-out S1 (the `/try` test build only, US-ACC-1) shows S1-0 without the "Choose your country" link. |
| SAFETY-DIRECTORY | 2026-11-23 | The international directory is Find A Helpline (findahelpline.com), linked and never embedded. | Added to the legal review list on #121. A link leaves the app, so the privacy notice needs no change for it. |
| HOTLINES | 2026-11-23 | The hotline list is content edited in the admin (ADM-14 list, ADM-15 entry, drawn in `docs/design/prototype/admin-hotlines_2026-11-23_v1.html`), owned by the product owner. The only starting entry is the United States: "call or text 988", confirmed by the product owner. No other number, name or URL is added without the product owner. Each entry has a draft, Publish and restore, as ADMIN, and every publish and roll back writes a Publish history row of kind `hotline` (`docs/decisions/0018`, addition of 2026-11-23). | Only the admin role edits and publishes entries; writers may read them. Each entry carries the date it was last checked and who checked it. The product owner checks every entry at least every 6 months and before each release. The US entry is added to the legal review list on #121. When no country is known or the phone copy cannot be read and the database cannot answer, the app shows a copy of the S1-0 content written in the code (the directory link and the labelled line "If you are in the United States: call or text 988"; the "Choose your country" link is left out when offline), never an unlabelled US entry, so S1 is never blank and never assumes a country (as APP-TEXT; corrected 2026-11-24, review of #403 I-1). The service name of an entry is optional; an entry with no name shows only its contact line, so the US entry reads "Call or text 988" (pending the owner, I-2). The entry editor shows a note that a new or changed entry should be checked against the legal review (#121) before Publish; it is a note, not a block (pending the owner, M-1). |

### Test-stage model calls (2026-11-24)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| TEST-NO-CAP | 2026-11-24 | (owner) No daily cap on real model calls during the test stage; revisit before public release (#256). The per-browser daily limit of 20 on `/goal` and `/try` is kept in code but can be switched off by the server-only setting `MODEL_CALL_LIMIT_ENABLED`: `0` turns it off, unset or `1` keeps it on, any other value keeps it on and logs one warning. The owner sets `MODEL_CALL_LIMIT_ENABLED=0` for the test stage. #256 (a daily cap per signed-in account) stays open in "Later". | Until the owner sets the value in Vercel, the limit of 20 per browser still applies. With it off there is no limit on model calls at all: the owner watches usage in the model provider's dashboard (as in SESSION-PAGES-OPEN). Before public release, set it back to `1` (or remove it) and decide the cap in #256. See `docs/deploy.md`. Issue: "Switch to turn off the per-browser daily limit on /goal and /try". |

### Research flag (2026-11-24, proposed by the agent for #114; the owner confirms)

| Id | Date | Decision | Consequences |
|---|---|---|---|
| RESEARCH-FLAG | 2026-11-24 | (proposed, agent, #114; fix round 1 rulings by the coordinator) The internal research flag of M4 is one row in `public.research_conditions` (`user_id`, `condition` `no_story`, `assigned_at`): row level security on, no policy, closed to the API, so nobody reads or changes it through the app. The team assigns and removes it with one SQL command in the Supabase SQL editor (`docs/deploy.md`, Research flag), as content roles. The app asks `public.research_condition()`, which answers only for the signed-in account. No admin page, no list of emails in an environment setting, no setting, label or word about it in the interface. If the flag cannot be read, the focus page does not open ("Could not open this Goal. Try again.") and never falls back to the Story. A missing function is a failed read too once the server setting `RESEARCH_STUDY_ACTIVE=1` is set (before the first participant is assigned, logged at level error); without it a missing function reads as no flag, with one warning per server process. | The export shows `sessions.story_off_at` (open item RESEARCH-EXPORT). Deleting the account removes the row. |
| STUDY-SESSION | 2026-11-24 | (proposed, agent, #114; changed in fix round 1) The Story is off per session: `sessions.story_off_at` is the time it went off. A session keeps its `companion_id` and `story_id`. The flag decides on `/focus`: a new session is opened Story-off (its story is where the Life Path froze), and the account's open Story session gets `story_off_at` in place, keeping its done Steps and the cards already shown. A Step done before `story_off_at` was done with the Story on, at or after it with the Story off (`doneWithStory`). A session for an older Plan is restarted as it was. With `story_off_at` set: no more cards (no card goes back to the device and the server stores no new line), no closing line, no summary, no Story record, no Life Path row; the Life Path's current story stays where it was (the Story is frozen, never advanced silently). The device state of the current Step is dropped on the switch (a new device key), so its clock starts again at its full time (as `docs/decisions/0014`). A trigger keeps `story_off_at` once set (it only goes from null to a time), and END refuses a flagged account on the server. A Story-off session stays so until it ends, even if the flag is removed; the next session then plays the current story. | F1-STUDY and R1-STUDY in `docs/FLOW.md`. The pause message, the rest reply, the return pop-up and the step cards are refused on the server for a flagged account; END is not offered (it is his closing line). History (ME-CAL, ME-REC) records the Goal and the done Steps without the Companion name and without "His chapter". Home, Goals, the goal dialogue and the Companions tab are unchanged (open item RESEARCH-SURFACES). |

### AI feature pages and the admin look (2026-11-25)

Yue answered the questions of the comparison of the admin with its prototype (#430, phase 1) on 2026-11-25, in issue #430 ("Owner answers (2026-11-25)"). Recorded in issue #431. The page rule and the first drafts are in `docs/ai/AI_11_feature-pages.md`.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| AI-PAGES | 2026-11-25 | The content admin has one page per AI feature, 7 pages: Goal split, Step cards, Pause message (`stuck_story` and `pause_predicament`, the two calls of FR-REST-2), Rest reply, Return pop-up, Closing line, Safety classifier. `retry_hints` has no page of its own; every page shows it as "fix added after a rejected answer". Each page has six sections: (a) purpose, (b) pass standard as loose yes/no questions, (c) current approach, (d) status, (e) the full prompt text, (f) test results. A missing (a) or (b) is drafted from the specifications with the source quoted (file and line) and marked "draft - owner to edit"; with no source the section reads "Not written yet". Nothing is invented. | The owner's message said "8 pages" but listed 7; the owner confirmed 7 (AI-PAGES-7, which closes AI-PAGES-COUNT). The rule and the drafts are `docs/ai/AI_11_feature-pages.md` (#431). Replaces "every other prompt listed in /admin/prompts" in the first text of #430. From 2026-11-26 the 7 pages are the Runtime rows of the registry (AI-REGISTRY); the sections stay. |
| AI-PAGE-STORE | 2026-11-25 | Sections (a) to (d) of each feature page live in a database table and are edited in the admin. Section (e) is read live from `public.prompts`: the published version, and the draft when one exists. | A migration adds the table; it is seeded from `docs/ai/AI_11_feature-pages.md` (#430). After that the admin holds the current text, not the repository. The prompt text is never copied into the new table. |
| AI-PAGE-RUNS | 2026-11-25 | Section (f), the test results, is imported into a table: the offline runs of #42 and the stub runs. A run made with the fake model (the stub) is marked as such. Until the first real run the page reads "No real run yet". | The first real run and its owner-approved targets wait on #413. No real model is called for these pages. |
| AI-PAGE-STATUS | 2026-11-25 | The status of a feature is one of not started, exploring, passed or frozen (the story pipeline's four). Every feature starts as exploring. Only the admin role changes a status, and every change is kept in a history. | Writers may read the status but not change it. The history records who changed it, when, and from what to what. The same rule holds for every registry row (AI-REGISTRY-FIELDS). "Every feature starts as exploring" applied to the first 7 features; the 12 registry rows added on 2026-11-26 start with the status given in the seed (AI-SEED-STATUS). |
| ADMIN-VISUAL-GATE | 2026-11-25 | Every admin page that a pull request touches passes a visual gate: the fixed components (frame, menu, header, panels, tables, pills, buttons, fields) are compared by computed style with the admin prototype at 1024 px and wider (checked at 1024 and 1280 px). A difference over 1 px or a different colour fails. Sample data and seed data are not compared. | Each such pull request attaches side-by-side screenshots (prototype and live) at 1024 and 1280 px. Desktop only, as ADMIN-DESKTOP; no phone layout. The gate needs the repository copy of the prototype (ADMIN-PROTO-COPY). |
| ADMIN-FONTS | 2026-11-25 | The admin loads its fonts: Fraunces, IBM Plex Sans and IBM Plex Mono, the font lists of the admin prototype. | Changes ADMIN-DESKTOP's "font lists (as written, none loaded)". How the fonts are loaded is recorded in `docs/decisions/` by the pull request that loads them. The phone app keeps `DESIGN.md`. |
| ADMIN-MARGIN | 2026-11-25 | The admin copies the prototype's 8 px page margin. | Changes the live admin's 0 px margin; the prototype's margin is the browser default, kept on purpose. |
| ADMIN-PROTO-COPY | 2026-11-25 | The owner's admin prototype HTML (`content-admin/admin-prototype_2026-11-14_v1.html`) is copied into the repository under `docs/design/prototype/`, so that tests and agents can open it. | The owner's file stays the source; the copy is a byte copy with a note of where it came from. ADMIN-DESKTOP's reference is then the repository copy. |
| AI-PAGE-TITLES | 2026-11-25 | A feature page's title is the feature's name followed by its prompt key in brackets, for example "Goal split (plan_split)". | The Pause message page names both keys: "Pause message (stuck_story + pause_predicament)". The table keys stay the prompt names (NAMING-CODE). |
| AI-PAGES-7 | 2026-11-25 | ~~There are 7 AI feature pages, the 7 features listed in AI-PAGES: 7 pages, confirmed by the owner. There is no eighth page.~~ **Superseded 2026-11-26 (decision AI-REGISTRY): one registry of all AI features, Pipeline, Quality gate and Runtime; the 7 features of AI-PAGES are its Runtime rows.** | Closes AI-PAGES-COUNT. The index `/admin/ai-features` lists the 7 and each has its page `/admin/ai-features/<slug>` (#439). From AI-REGISTRY on, the same index lists all 19 rows. |
| AI-PAGE-EDIT | 2026-11-25 | Writers may edit (a) purpose, (b) pass questions and (c) current approach of an AI feature page, as admins may. Only a status change is admin only (AI-PAGE-STATUS). This is the same rule as prompt drafts, which writers save too. | Matches `public.save_ai_feature_sections` (content editors) and `public.set_ai_feature_status` (admin only) of #436. The editors are built in #430 T6; #439 is the read view. **Extended 2026-11-26 (AI-REGISTRY-FIELDS, PRD FR-AIREG-7):** the same rule covers the new registry fields: admin and writer edit every field except the status and the category, which are admin only; any role may mark an example candidate or confirmed (AI-EXAMPLE-CONFIRM). AI-PAGE-STATUS is unchanged. |

### AI feature registry and prompt lab (2026-11-26)

The owner's decisions of 2026-11-26, from the story-pipeline handoff (`story-pipeline/admin-handoff_2026-11-26/2_DECISIONS_entries.md`), recorded in issue #466. The requirements are `docs/PRD.md` sections 4.14 (FR-AIREG) and 4.15 (FR-AILAB); the 19 rows are listed in `docs/ai/AI_11_feature-pages.md` section 5.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| AI-REGISTRY | 2026-11-26 | The content admin has **one registry table of all AI features**, from book to dialogue. Each row has a category: Pipeline, Quality gate or Runtime. | Supersedes AI-PAGES-7 ("7 pages, no eighth"). The runtime features keep their keys and pages' sections; Pipeline and Quality gate rows are new. |
| AI-REGISTRY-FIELDS | 2026-11-26 | A row has: feature id, name, category, where it appears, requirement, full prompt, output format and rules, design rationale, room to improve, confirmed example, notes, status, pass standard, version history. | Extends AI-11 sections (a) to (f). The owner asked for these columns on 2026-11-26. Who edits which field: PRD section 4.14 and AI-PAGE-EDIT. |
| AI-ENGLISH-ONLY | 2026-11-26 | The admin and all its seeded content are English only. No Chinese translation is shown. | The prompts are English; a translation had been added for reading and is no longer wanted. |
| AI-LAB-SAMPLES | 2026-11-26 | The prompt lab fills `{{variables}}` from a **fixed sample library**, seeded with 3 samples (Oppenheimer story 1, Snape chapter 7, one dialogue scene); a finished story can be added later by a button. | Same input for both sides of a comparison. Hand-typed inputs and "every finished story" were not chosen. The sample texts are never committed (AI-SAMPLES-LOCAL). |
| AI-RUN-PERMISSION | 2026-11-26 | Admin and writer may both press Run. **There is no spending cap; every run is recorded** (who, prompt version, sample, model, input, output, tokens, cost). The model key stays on the server. | The owner accepted the risk that a mistaken loop could spend money before anyone notices; the record and a read-only "today's spend" line are the only guards. A soft warning can be added later (open: AI-SPEND-WARNING). Tests and agents use the fake model (AI-LAB-STUB). |
| AI-SOURCE-EXCERPTS | 2026-11-26 | The database stores **only the source excerpt each story uses**, in a table readable by admin and writer only, never by the app or users; the source is named on the row. No whole books. | Fan fiction and biography text; keeps copyright exposure small. The excerpts reach the database only through the import of AI-SAMPLES-LOCAL. |
| AI-EXAMPLE-CONFIRM | 2026-11-26 | Any user with a role may mark an example **confirmed**; a candidate becomes confirmed with one action. The row records who and when; a replaced confirmed example stays in history. | The owner chose no review step. The history is the guard. Open: AI-EXAMPLE-RECHECK. |
| AI-CHARACTER-NEUTRAL | 2026-11-26 | A prompt holds no information about one character. Persona, world record, standing task and story text are inputs. | Found on 2026-11-26: examples naming Oppenheimer and Harry in prompts, and wording ("this night", "the boy's side") that fitted one story. Fixed in the pipeline prompts. The checks name no character (#468, #485). |
| AI-ROLEPLAY-FORMAT | 2026-11-26 | Story cards and the Companion's own lines (rest reply, return pop-up, pause message) use the roleplay format: short actions in (brackets), what he says or thinks outside them. One sentence in the prompt is enough. | Proposed prompt versions are in `prompt-table-source/proposed4/`; open: stage directions carry no subject ("(stubs out the cigarette)"), and how brackets count toward word and sentence limits. Not imported in this work (AI-PROPOSED4-HOLD). |
| AI-REGISTRY-STORE | 2026-11-26 | (owner addition) The registry extends the existing AI feature tables of #437 and #454: `public.ai_features`, its status history (`public.ai_feature_status_history`) and its test runs (`public.ai_feature_test_runs`). There is no second registry table. The 7 runtime rows already in production keep their slugs and their edited sections; 12 rows are added. | The migration and the seed are a production step for the owner, each with a dry run, a check query and an undo. The Pipeline and Quality gate prompt texts reach `public.prompts` by a migration plus an import, also a production step; the app keeps reading only the runtime keys (PRD section 4.14). What FR-AIREG-5 needs from the schema: AI-PROMPT-CATEGORY. |
| AI-LAB-STUB | 2026-11-26 | (owner addition) The Run route uses the fake model in every test and end-to-end run, and the stub marker shows. Agents and tests never press Run on the live admin (AI-RUN-LIVE). | Same rule as AI-PAGE-RUNS: a stub run is marked as such. On the live admin, admin and writer both may press Run (AI-RUN-PERMISSION, AI-RUN-LIVE). The second sentence was "Only the owner presses Run on the live admin"; reworded after the owner's answer of 2026-11-26 (AI-RUN-LIVE). |
| AI-SAMPLES-LOCAL | 2026-11-26 | (owner addition) ~~Source excerpts and sample texts from books are never committed.~~ **Dropped by the owner on 2026-11-28 (TEXT-IN-GIT-DROPPED): the repository will be made private later.** An import script reads them from the local story-pipeline folder and prints SQL for the owner to run. Test fixtures use short invented text. | Applies to the sample library (AI-LAB-SAMPLES) and the source excerpts (AI-SOURCE-EXCERPTS). The seed file `registry-seed.json` stays in the planning folder too. |
| AI-PROPOSED4-HOLD | 2026-11-26 | (owner addition) The prompts in `prompt-table-source/proposed4/` are not imported or published in this work, because AI-ROLEPLAY-FORMAT has open questions. The registry only shows texts. | The published prompt of each Runtime row stays the current one. The seed text of R-02 to R-05 that mentions proposed versions: settled by the owner on 2026-11-26 (AI-PROPOSED-SEED-TEXT). |
| AI-RUN-LIVE | 2026-11-26 | (owner answer) Admin and writer both may press Run on the live admin, as AI-RUN-PERMISSION says. AI-LAB-STUB means only that agents and tests never press Run on the live admin: tests always use the fake model. | Closes the question raised in #466. |
| AI-SEED-STATUS | 2026-11-26 | (owner answer) The 12 new registry rows take the status given in `registry-seed.json`. The 7 runtime rows keep their current status. | "Starts as exploring" in AI-PAGE-STATUS applied to the first 7. In the seed: P-03 passed, P-04 frozen, G-03 and G-04 not started, the other new rows exploring. |
| AI-PROMPT-CATEGORY | 2026-11-26 | (owner answer) `public.prompts` gets a `category` column: runtime, pipeline or gate. New keys follow the existing key format (`^[a-z][a-z0-9_]*$`), made from the seed id and name, for example `p01_find_episodes`. The app's prompt reader (`get_active_prompts` and its callers) returns runtime keys only. The Feature ID (`P-01` and so on) is a new column of `public.ai_features` next to the slug. | The keys are listed in `docs/ai/AI_11_feature-pages.md` section 5.2. The migration plus the prompt import is the owner's production step, with a dry run, a check query and an undo. Settles FR-AIREG-5 (`docs/PRD.md` section 4.14). |
| AI-REQUIREMENT-FIELD | 2026-11-26 | (owner answer) The 7 runtime rows keep section (a) purpose as it is and get `requirement` as a separate field, filled from the seed. | The 12 new rows take their requirement from the seed too. |
| AI-P05-VERSION | 2026-11-26 | (owner answer, #491) P-05 (Plan, fictional) uses the version of its prompt file, 4.1 (`prompt-table-source/en/S4f.md`), not the version 3.5 that `registry-seed.json` names. | The prompt import already reads that file (`scripts/ai-features/import-pipeline-prompts.mjs`), so the stored prompt is version 4.1; no stored registry field names 3.5 (checked in #491). `docs/ai/AI_11_feature-pages.md` section 5.2 names 4.1. |
| AI-PROPOSED-SEED-TEXT | 2026-11-26 | (owner answer, #491) R-02 to R-05 show the published prompt versions, not the proposed versions in `prompt-table-source/proposed4/`. The seed's mentions of proposed versions ("v4 proposed", "Proposed v4", "roleplay format proposed") are not shown or stored. | Closes the open question of the same name. `scripts/ai-features/registry-seed.mjs` drops the mentions (`withoutProposedVersions`) and refuses a seed text that still names one. The room-to-improve text of R-02 to R-05 already stored by the #473 seed is fixed by `scripts/ai-features/registry-proposed-fix.mjs`, a production step for the owner with a dry run, a check query and an undo (pull request of #491). AI-PROPOSED4-HOLD still holds. |
| AI-PGLITE-DEV | 2026-11-26 | (owner answer, #491) `@electric-sql/pglite` is allowed as a dev dependency, for tests only: it runs the registry migration and seeds on a fresh Postgres in the test run. It is never imported by app code or shipped. | The work is tracked in #492, which checks the latest stable version and records the reason in a new `docs/decisions/` file (AGENTS.md, Stack). |
| AI-PROTOTYPE-REFS | 2026-11-26 | (owner answer, #491) The admin prototype keeps the leaner set of about 38 reference pictures (both widths for each default state, 1280 px only for the other states), not the 72 committed in #472. | The work is tracked in #493: `docs/design/reference/admin/ai-registry-*` is reduced and the list goes in `docs/design/README.md`; nothing the visual gate or a test reads is removed. |

### Slice definition (2026-11-27)

Owner definition, issue #505.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| SLICE-SUBTASK | 2026-11-27 | A story is one episode and the Companion's own goal for that moment. His goal is split into sub-tasks (the plan's aims; five by default), and **each sub-task is one slice**: `story_parts.part` 1 to 5 are the sub-tasks, and `story_cards.slice` is `s<part>`. A slice holds the facts of its sub-task (three to five in the fictional stories). A separate AI step splits each slice into story cards; a card shows what he is doing now, from his own point of view and in his own voice, and earlier events appear only as the reason for what he does now. A slice is not the user's Step (a Step covers one or more slices, or part of one, in order) and not a key slice (`keySlices`, two to four per story, which are cut points). | Replaces the glossary meaning "one to three historical facts" (PRD glossary, FR-CONTENT-2, CONTENT_MODEL 2.3) and the rule that slices serve only the authored fallback cards (follows NO-BACKUP, D5, NO-FALLBACK-TABLES). The 1-to-3-facts limit is no check on fictional stories. T3 (Step count is separate from slices) and the key slices (C2, FR-CONTENT-4) are unchanged. |

### Rest chat in two calls (2026-11-27)

Owner decision, issue #517 (`story-pipeline/admin-handoff_2026-11-26/8_dialogue_prompts_2026-11-27.md`).

| Id | Date | Decision | Consequences |
|---|---|---|---|
| REST-TWO-CALLS | 2026-11-27 | The rest chat reply is two model calls. Call one, `rest_reply`, writes the reply. Call two, `rest_reply_review`, reads that draft as the user would (its new variable `{{draft}}` is call one's reply) and returns it unchanged or rewritten, as JSON `{"reply": "..."}`. The final reply passes every rest chat check (the AI-6 rules, CHAT-USER-WORD, CHAT-SPOILER-CHECK; the safety classifier still runs on the user's message before either call). If call two fails, times out, returns invalid JSON or fails a check, call one's reply is shown (it passed the same checks). If call one fails, it is generated again within the time limit, then the failure message with Retry (NO-BACKUP, FAIL-SCREEN). While `rest_reply_review` has no active version, the rest chat makes call one only, as before. | Both calls share the rest chat's one time limit (12 s, TIME-LIMIT), counted from when the message started: call one, with its retries, may use all of it; call two gets one attempt, no retry, in the time call one left. Call two's reply must also pass call one's checks, so a review prompt cannot loosen the rest_reply limits. `rest_reply_review` is registry row R-08 (category runtime); its row and its prompt versions are owner SQL, inactive until the owner activates a version. The comparison lab runs any stored version of a prompt (#517). Built in #517. |

### Rest chat stops at round 10 (2026-11-26)

Owner decision on #337 (2026-11-26), drawn in the prototype as R1-C10 (#501, #503), built in #518.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| REST-ROUND-10 | 2026-11-26 | In one Pause, his reply to the user's **tenth** message in the rest chat says that his own work is going to fail. After it he stops replying: the text field and Send disappear, and only ‹ Back to step and Home stay, with their FLOW 3.10 meanings. Nothing warns before round 10 and no counter is shown. The count starts again at every Pause. He talks only about his own side and never urges the user to go back. Mood is not shown; it is only in his tone. The `rest_reply` call (call one of REST-TWO-CALLS) for the tenth reply gets one added instruction, after its prompt, whichever prompt version is active; the owner approved its wording as built on 2026-11-28 (later polishing comes as a new prompt version, not in code). The tenth reply is call one only: call two (`rest_reply_review`) is not made, even when active, so the ending is kept as written (owner decision 2026-11-28). If the tenth reply fails and the user presses Retry, the retry keeps the round, so it still ends the chat. | Reverses R2. A round is one message of the user answered by his reply: a failed reply and a message that opened the safety page (C1) are not counted. The count of a signed-in account is kept on the server, per session and Pause (`private.rest_rounds`, migration `20261210000000_rest_rounds.sql`), so a reload on the same device cannot reset it within the same Pause; after round 10 the server makes no model call, and the safety check still runs on the message. Each Pause has its own id, made on the phone when the Pause starts and kept in that device's store (decision 0014): a Pause whose device store is lost, or a session opened on another device, starts a new Pause at round 1. When the count cannot be read (the migration not applied yet, or a database error), the chat keeps working as before REST-ROUND-10: the safety check runs, the reply is made uncounted and without the round-10 ending, and the server logs a warning (owner decision 2026-11-28); a count that cannot be written after a reply keeps the reply and logs a warning. On the test path `/try` (no account) the count is the history in the browser's store. Built in #518 (`docs/decisions/0042-rest-round-10.md`). |

### Book and card text in git (2026-11-28)

Owner decision of 2026-11-28, added by #518.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| TEXT-IN-GIT-DROPPED | 2026-11-28 | The rule "book and card text never goes into git" is dropped, because the repository will be made private later. Source excerpts, sample texts, story text and card text may be committed. | Marks AI-SAMPLES-LOCAL and the "no text in git" reason of `docs/decisions/0038-story-draft-import.md` as dropped. The code guards stay as they are: the import scripts still read the owner's folder from a path argument and refuse a folder inside the repository, and the content export still skips a story marked `outsideRepository`; no work is planned on them. Prompt texts still enter `docs/ai/prompts/` only when the owner activates that version (a separate rule). |

### Story switch-over (2026-11-27)

Owner decision, issue #516; the details of the review rounds of #522 added by #518.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| SWITCH-STORY | 2026-11-27 | Regenerated cards of a Companion who already has published cards are imported as drafts next to them (`import-drafts.mjs --keep-published`): a key in both sets gets a new draft version, a new key a version 1 draft, an old key stays published. The owner switches over one story at a time with printed SQL (`switch-story.mjs`: dry run, run, check, undo): every card of the new set is published, the story's other published cards are retired, the part titles take the new count (3 to 5), and each change writes a Publish history row with the admin named by `--by`. A switch undo keeps every version a session pinned: a version the switch-over published that a session has pinned keeps its publish time, so that session keeps reading its cards. A re-import never buries an editor's draft: a key whose newest version is an editor's unpublished draft (saved in the admin) is left alone and reported as "kept: editor draft", so the switch-over publishes the editor's text. | The card checks of the admin's Publish do not run in that SQL; `npm run check:export-cards` runs them first. `merged_titles` is not stored. A session in progress keeps its cards until it ends (its pinned versions). A session already in progress gets the new stage 0 as soon as its story is switched over; stage 0 is not pinned per session (its cards are) (owner decision 2026-11-28; part of #526's behaviour). Built in #516 and #522 (`docs/decisions/0039-story-switch-over.md`). |

### Free chat with a Companion (2026-11-26 and 2026-11-27)

Owner decisions on #337, drawn in #503 (prototype FREE-CHAT), built in #519.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| FREE-CHAT | 2026-11-27 | Each user has **one free chat per Companion**, outside the session, in the look of R1-C (FLOW FREE-CHAT). Its entry, "Talk with him", is fixed under the header of his Life Path (CPAGE, and CPAGE-S where it exists) and sits on END between Next and Home; both show only after the user has finished at least one Goal with this Companion. The header is "Last seen: <place>": the stored place of the **furthest story begun or finished** (a story that only shows Begin does not count). What he knows follows that story; after his last story he knows his whole life. There is no chapter number, mood label, message limit or counter; the mood is only in his tone, and he speaks looking back, because the event is over. The history is saved per user and Companion and shown when the screen opens; it is deleted with the account. Every message passes the safety layer (keyword check and classifier) before any model call or save. His replies come from one model call, the runtime prompt `free_reply`, and pass the free chat's own checks (JSON, not empty, no Chinese characters, no failure wording or AI words, a silent length safeguard; none of the rest chat's line rules, #545; links, emoji and clock times are allowed, owner decision 2026-11-29) and CHAT-USER-WORD, with the spoiler check set to the stories **after** his Last seen story. Owner defaults where #503 left a choice: (1) "furthest" means begun or finished; (2) on the first visit he does not write first and the thread is empty; (3) there is no divider between earlier and new messages; (4) a Companion without story data shows no entry. | Replaces the long-term chat of END-LINE-PENDING ("unlocked when all Stories are finished"): it opens after one finished Goal. His line after the final Story stays pending. A failed reply shows the failure message with Retry and saves nothing (NO-BACKUP, FAIL-SCREEN); a crisis message opens S1 and is never saved. The `free_reply` prompt text is written by the story-pipeline session and published by the owner; while it has no active version the entries are hidden and the chat page is not found, so shipping the code changes nothing live. Registry row R-09 (category runtime) is owner SQL. The history table is `public.free_chat_messages` (migration `20261213000000_free_chat.sql`, CONTENT_MODEL section 5). The study condition (R1-STUDY) has no free chat. Built in #519 (`docs/decisions/0044-free-chat.md`). |

### Carry line on the end screen (2026-11-29)

Owner decision, issue #544 (question 7 of the #535 report).

| Id | Date | Decision | Consequences |
|---|---|---|---|
| CARRY-ON-END | 2026-11-29 | The story's published carry line is shown on END with its published closing line, now. It replaces "stored only" for the carry line (STORY-LINES-LATER, `docs/decisions/0043`). It sits where prototype END shows his hanging line: directly under the closing line, on its own slip in his voice. A story without a published carry line shows the closing line alone, with no live call for the carry line. | `get_story_content` also returns `carry_line` (migration `20261214000000_story_carry_line_on_end.sql`, a Human step); before it is applied END shows no carry line and no error. The carry line is stored on the session as its carried line, the same way as a live one, so a reload, the session record and Home's carried line show it too. A story with a published carry line but no published closing line keeps the live call for both lines. |
| COMPANION-PREVIEW | 2026-11-29 | A Companion is public when his Enter address (`enter_href`) is set. A Companion with stories and no Enter address is a preview: admins and writers can enter him and play his whole flow on the live site; users see him on Companions with Enter off and cannot reach his Life Path, sessions, cards or model calls. A preview reads published cards only. Making him public is one change, his Enter address. His published goal sentence, "Who I am" and opening show wherever they are used; a line with no per-Companion source (the reaction and the splitting line of the goal dialogue) is not shown for him and never replaced by another Companion's line. | Built in #521 and #543. Writers may preview too (owner decision). |

### Goal-dialogue lines per story (2026-11-29)

Owner decision, issue #550.

| Id | Date | Decision | Consequences |
|---|---|---|---|
| GOAL-LINES-PER-STORY | 2026-11-29 | Every Companion gets his own goal-dialogue lines, written by the story pipeline and stored and published like other content; no Companion's line stays in code. Per story: the opening (as before), reactions for a specific, a vague and a big Goal, and splitting lines. Per Companion: his line after Not sure, his split question and his plan introduction. They are imported as drafts (`import-drafts.mjs --goal-lines`, dry run, check, undo) and published in the admin; the dialogue shows published lines only. A missing story line shows nothing (no reaction, no splitting slip; the neutral question when the opening is missing, never "Not written yet"); a missing Companion line shows neutral app text that names no world. Every Companion uses the same rule, the default one included. | Built in #550 (`docs/decisions/0045`): migration `20261215000000_goal_lines.sql` (a Human step, before or after the deploy). Replaces the chapter-8 lines in code and the returning-opening pool (GD1-R). The default Companion on his first story no longer sees another story's canyon lines. Refines COMPANION-PREVIEW: the reaction and the splitting line now have a per-story source. FIXED-LINES still holds: they are fixed lines, not stored text under NO-BACKUP. |

## 2. Superseded rules (do not implement)

| Rule | Replaced by |
|---|---|
| Landing page after each step (screens L1, L2) and a "Next step" button | X3 |
| Home state "Next: Step 3" (HOME-4) | X3 |
| Third-pause warning (R-WARN) and timer reset | F1 |
| Timed return of the character on the rest page (screen R2) | The character stays stuck until the user taps Back |
| "Start with…" field | X4 |
| Reply limit of three in the rest conversation | No limit (R2), then the end at round 10 (REST-ROUND-10) |
| No message limit in the rest conversation (R2) | REST-ROUND-10 |
| A long-term chat with a Companion, unlocked only when all of his Stories are finished (END-LINE-PENDING) | FREE-CHAT (opens after one finished Goal) |
| Designated entry story (chapter 8) for new users | M1 |
| Several cards shown at step start | X2, X6 |
| Words Mission and Task for the user's work | X1 |
| Fixed card cadence of 10 or 15 minutes | T1 |
| Maximum of 5 or 6 steps per goal | T2 |
| Step count tied to the number of story slices | T3 |
| Start over keeps the character's night | T5 |
| Home keeps an unfinished task after 24 hours and Continue starts it | T6 |
| Success measures and north star in the PRD | N1 |
| Sign-up after the first finished step | ACC |
| Comment once on repeated pauses (A2, C7) | F1 refined |
| The character asks the user not to pause again (third pause) | PAUSE-3 |
| Stored or pre-written text shown when generation fails or is slow (T3 safety net, D5, A6 and H2 fallback) | NO-BACKUP and FAIL-SCREEN |
| Closing line mood that depends on the number of stuck events | END-TONE |
| Dates, ages and approximate-date flags shown for a story | PERIODS |
| A Pause or return line limited to exact fixed phrases | TIME-WORDS |
| Story cards written live for each user (the "decided" part of T3) | SHARED-STORY |
| An AI distributes the story across the user's steps (T3) | CARDS-PER-PART |
| The first card of the next step is generated during the previous step (NO-BACKUP) | SHARED-STORY |
| A later Step opens with a card about what he just finished (T9); the last card of a Step says he is still at it at 00:00 (T8); 1 to 5 cards per Step, extra cards ignored (T7) | CARDS-SPREAD |
| A key slice ends a Step (C2) | LEAK-BY-PART |
| "No connection. You can still go back to your Step." (R-OFF) | OFFLINE-RESUME |
| The summary lists the merged key moments, one first-person line each (C2, US-MAP-9 AC4) | NO-MERGED-MOMENTS |
| During a Step all cards presuppose only what he could know where the Step starts (FR-STORY-9) | LEAK-BY-PART-ONLY |
| No retry on the rest page without network (R-OFF) | REST-OFFLINE |
| "The clock does not start" when the closing line fails to load (FAIL-PREMADE, on the summary) | CLOSING-FAIL |
| His last message before Back is never a question | CHAT-QUESTION-END |
| A person reads made-ahead content before it is published, and content that nobody has read is not treated as approved (SHARED-STORY, READ-STATUS, CLOSING-AHEAD) | PUBLISH-FIRST |
| The three stored lines of a Story (present-tense line, past-tense memory line, carry line) as fixed fields loaded from the draft path-lines file (US-CON-1) | STORY-LINES-LATER |
| A scene per entry state with one-way scales of rain, wind and sky, or of weather and light (C5 proposal, FR-CONTENT-6, US-CON-4) | SCENE-PER-STORY |
| A label for the user's message (scope) returned with each rest reply, and the checks tied to it (AI_04 sections A2 to A4) | CHAT-NO-LABEL |
| A later word fails a rest reply even when the user typed it | CHAT-USER-WORD |
| A small model call classifies the Goal's shape (FR-START-5, AI_01 call 1a) | GOAL-SHAPE-LOCAL |
| The placeholder planning prompt and its rules: 1 to `n.max` steps, minutes in multiples of 15 from 15 to 120, a 15-minute first step, 60-character step names (AI_01 section 4, `plan_split` version 1) | PLAN-PROMPT |
| An output guard with a denylist of method and instruction words owned by compliance (FR-SAFETY-12, AI_05 section 3) | NO-DENYLIST |
| The help-line region taken from the device locale, the network address (IP) or the browser language, or a default region (US-SAF-5, PRD 7.6, AI_05 section 7 item 2) | SAFETY-REGION |
| The admin's fonts named but not loaded (ADMIN-DESKTOP) | ADMIN-FONTS |
| The admin page with no margin (0 px) | ADMIN-MARGIN |
| Exactly 7 AI feature pages, no eighth (AI-PAGES-7) | AI-REGISTRY |

## 3. Open

| Id | Topic |
|---|---|
| A7b | Provider data retention terms |
| M5, M6 | Original test data (issues B15 and B17, "low preference" definition); may be skipped |
| TIME-LIMIT | The length of the waiting time limit for live generation and the wording of the failure message (FAIL-SCREEN); set by testing |
| CLOCK-NUMBERS | Whether the return pop-up may use exact clock numbers (TIME-WORDS) |
| KEY-REVIEW | The review of the machine-derived key moments (KEY-MOMENTS-DRAFT) |
| RESEARCH-EXPORT | Whether the data export may show the condition: today it lists no condition, but its sessions carry `story_off_at`, from which a participant can infer it; and whether the participant is told after the study (#114) |
| RESEARCH-SURFACES | In the study condition, Home and Goals still name the Companion, the goal dialogue is still in his voice and the Companions tab and Life Path still open; whether the study hides them (#114) |
| PERIOD-NAMES | The named periods of each character's Life Path (PERIODS), drafted for Yue to approve |
| MORIARTY-READ | Yue's reading of the 31 cards of Moriarty story 1 (MORIARTY-6) |
| AI-SPEND-WARNING | The read-only "today's spend" line is not a cap; whether a soft warning at a chosen amount is added later, without blocking (AI-RUN-PERMISSION) |
| AI-EXAMPLE-RECHECK | Whether confirmed examples need a second look when a prompt is published again (AI-EXAMPLE-CONFIRM) |
| AI-SEED-HISTORY | Whether the seed writes a status-history row for the 12 new rows, which start with the status given in the seed (AI-SEED-STATUS) |

## 4. Later

- Chat rules for rest chat and free chat: see #337 (waits until version 1 is done). The end at round 10 is decided (REST-ROUND-10); the free chat is decided (FREE-CHAT).
- Adding a Companion from a novel through staged, reusable prompts, then in batch: see #339 (waits until version 1 is done).
- Pending: his one line after the final Story. It must exist; its prompt is designed later (END-LINE-PENDING, #52).
- ~~Pending: a long-term chat with a Companion, unlocked when the user has finished all of that Companion's Stories (END-LINE-PENDING).~~ Decided as the free chat, open after one finished Goal (FREE-CHAT, #519).
