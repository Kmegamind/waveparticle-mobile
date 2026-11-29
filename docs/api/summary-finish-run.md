# src/lib/summary/finish-run.ts

`src/lib/summary/finish-run.ts` (server):
  - `summaryOf(progress, sessionId)` gives `{ sessionId, storyTitle, goalTitle, steps, planMinutes, finished }` for the account's own Oppenheimer session, or `null`.
  - `finishAccountRun({ sessionId }, { userId, store, writer, gateway, nowIso })` returns `{ status: "ok", shown: { closingLine, carryLine, next } }` or `{ status: "signed-out" | "invalid" | "not-finished" | "failed" }`. The session must be `completed`.
  - When the session already has its closing line, that line comes back with no call.
  - #527 (CLOSING-AHEAD): when the story has a published made-ahead closing line (`Story.closingLine`, from `stories.closing_line` through `get_story_content`), that line is stored on the session (`claimClosingLine`) and returned with `carryLine: ""`, with no model call and no gateway needed. No carried line row is written: where the made-ahead carry line is shown is not decided yet (STORY-LINES-LATER). A second tab returns the stored line without waiting for a carried line.
  - #544 (CARRY-ON-END): when the story also has a published carry line (`Story.carryLine`, from `stories.carry_line` through `get_story_content`, migration `20261214000000`), it is stored as the session's carried line (`insertClosingLine`, kind `closing`, source `authored`, the same fixed row id as a live one) and returned as `carryLine`, still with no model call. Without one, `carryLine` is `""` and no carried line row is written. A second tab then waits for the carried line as after a live call. Before the migration the content has no `carry_line`, so END shows the closing line alone.
  - Otherwise the model gets `closingInputFor(storyId, minutes, earlierLines)`: the story's inputs, the facts of the run and his shown cards in order, never Goal or Step text.
  - `nextStoryAfter` gives the next story only on a story's first completion.
