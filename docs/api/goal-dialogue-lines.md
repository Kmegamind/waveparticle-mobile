# src/lib/goal-dialogue/lines.ts

`src/lib/goal-dialogue/lines.ts`: `dialogueSource(content, storyId, companionId)`, `dialogueStories(content, companionId?)` and `companionGoalLines(content, companionId)` read the goal dialogue's published lines from the story content (#550, GOAL-LINES-PER-STORY). Pure; no story id is named in it.

- `dialogueSource(content, storyId, companionId): DialogueSource`: the story's published opening and pools (`story.goalLines`, parsed from `get_story_content`'s `goal_specific`, `goal_vague`, `goal_big` and `goal_splitting`, one line per text line) and the Companion's published lines (`companion.goalLines`, from `goal_not_sure`, `goal_split_question`, `goal_plan_intro`). A story of another Companion, or no story, gives no story lines. `/goal` passes it for the session's Companion on the story a new session plays (`storyForNewSession`), for the default Companion too.
- `dialogueStories(content, companionId = DEFAULT_COMPANION_ID)`: `{ id, opening, goalLines }` of each of his stories in order, for `/try/goal`, which picks the guest's chosen or start story (`pickStory`).
- `companionGoalLines(content, companionId)`: his published lines or null.

Before migration `20261215000000_goal_lines.sql` the columns are not returned and every story and Companion reads as having none (`src/lib/content/parse.ts`).
