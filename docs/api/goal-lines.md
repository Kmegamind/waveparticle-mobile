# src/lib/prototype/goal-lines.ts

`src/lib/prototype/goal-lines.ts`: `goalLinesFor(source)` gives the goal dialogue's lines from the published story and Companion lines (#550, GOAL-LINES-PER-STORY), plus `classifyGoalShape(goal)`, `timeQuestionSlip(reaction)`, the neutral app lines and the split-failed text.

No Companion's line lives here (#550). The chapter-8 lines and the returning-opening pool were removed; so was `src/lib/prototype/opening-memory.ts`.

- `goalLinesFor(source: DialogueSource | null): GoalLines`. `DialogueSource` is `{ opening, story?, companion? }`: the story's published opening (`""` when none), its published pools (`StoryGoalLines`: `reactions` for `specific`, `vague` and `big`, and `splitting`, only published non-empty lines), and the Companion's published lines (`CompanionGoalLines`: `notSure`, `splitQuestion`, `planIntro`, each only when published). It returns:
  - `opening`: the story's opening, or `NEUTRAL_OPENING` ("What are you working on?") when it has none. Never "Not written yet".
  - `reaction(shape, random?)` and `splittingLine(random?)`: one line of the story's pool at random, `""` when the pool is empty. The dialogue then shows the time question alone (`timeQuestionSlip("")`) and no splitting slip.
  - `notSure`, `splitQuestion`, `planIntro`: the Companion's line, or `NEUTRAL_LINES` ("Then thirty minutes.", "Do you want it split fine, or kept in a few broad pieces?", "Here is a plan. Change anything before you start."), which name no world.
- `GOAL_SHAPES`, `TIME_QUESTION`, `SPLIT_FAILED_TITLE`, `splitFailedLine(goal)`: app text in code, as before.
- `classifyGoalShape(goal)`: the local shape rule (GOAL-SHAPE-LOCAL), unchanged.

Where the source comes from: `src/lib/goal-dialogue/lines.ts` (`docs/api/goal-dialogue-lines.md`).
