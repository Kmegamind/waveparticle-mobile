# 0045: The goal dialogue's lines are story and Companion fields
- Status: proposed
- Date: 2026-11-29
- Issue: #550 (GOAL-LINES-PER-STORY 2026-11-29; refines COMPANION-PREVIEW and #543)

## Context
The goal dialogue's lines lived in `src/lib/prototype/goal-lines.ts`, written for Oppenheimer's chapter 8 (a canyon at Jemez Springs): the first opening, a returning-opening pool, the reactions to a specific, vague or big Goal, the splitting lines, the line after Not sure, the split question and the plan introduction. The default Companion always got them, so a user on his first story (bohr-difficulties) saw another story's canyon. Another Companion got his story's opening and no reaction and no splitting line (#543). The owner decided (2026-11-29): every Companion gets his own lines, written by the story pipeline (`characters/<id>/export/app/goal_lines.json`), stored and published like other content; no character line stays in code.

## Options
| Option | For | Against |
|---|---|---|
| A new table of lines with its own draft and publish functions | One row per line | A second copy of the draft, publish, roll back and history machinery of `content_fields` |
| **Seven more fields in `content_fields`: four story pools (`specific`, `vague`, `big`, `splitting`, one line per row) and three Companion lines (`not_sure`, `split_question`, `plan_intro`), published into new `stories` and `companions` columns** | Save draft, Publish, Roll back, Publish history, the admin's field editors and the import rules of the closing lines (#527) all exist; Publish already clears the server's content copy | A pool is one text with line breaks, so one line cannot be published alone; the lines get the screen-text checks (no year, date or age) |
| App text keys for the Companion lines | The admin's app text page exists | App text is the app's voice, the same for every Companion; these are his |

## Decision
- Migration `20261215000000_goal_lines.sql` (a Human step): `stories.goal_specific`, `goal_vague`, `goal_big`, `goal_splitting` and `companions.goal_not_sure`, `goal_split_question`, `goal_plan_intro` (empty until published); the `content_fields` key and field checks, `private.resolve_content_field` and `private.apply_content_field` take the seven fields; `get_story_content` returns the seven columns. `export_story_content` is unchanged.
- `scripts/content/import-drafts.mjs <export folder> --goal-lines [--dry-run | --check | --undo [--dry-run]]` reads `app/companion.json` and `app/goal_lines.json` and prints the SQL that stores the lines as drafts, by the rules of `--closing-lines` (the two now share one builder; the closing-lines SQL is unchanged byte for byte). Every field of the file is required, each pool a non-empty list of non-empty one-line strings (at most 400 characters joined), a reaction is never a question, each Companion line one line of at most 200 characters; an unknown key is a problem.
- The admin story page lists "Reaction: specific goal", "Reaction: vague goal", "Reaction: big goal" and "Splitting lines" (one line per row; no empty row); the Companion page's Profile tab lists his three lines. Before the migration they are left out, with a note, and the server logs `goal_lines_read_failed`.
- The dialogue (`goalLinesFor`, `src/lib/goal-dialogue/lines.ts`): for every Companion, the default one included, the current story's published opening and pools and his own published lines. `/goal` resolves the story for the default Companion too (`storyForNewSession`); `/try/goal` uses the guest's chosen or start story and the default Companion's lines.
- Missing lines: no opening → "What are you working on?"; no reaction → the time question alone; no splitting line → no splitting slip; no Companion line → the neutral app text "Then thirty minutes.", "Do you want it split fine, or kept in a few broad pieces?" and "Here is a plan. Change anything before you start." They are in code next to the time question and the split-failed text (the dialogue reads no app text keys yet).
- The returning-opening pool and `src/lib/prototype/opening-memory.ts` are removed: a returning user sees his story's opening.

## Consequences
- The migration can be applied before or after the deploy. Until it is, the dialogue shows the story's opening, no reaction, no splitting line and the neutral Companion lines; the admin leaves the seven fields out; the import stops before any write.
- Until the owner publishes lines, every Companion's dialogue has no reaction and no splitting slip, and the neutral Companion lines. That is the intended state, not an error.
- `/goal` for the default Companion now reads the story content and the account's progress; when that read fails the dialogue still opens with the neutral lines.
- The neutral lines are not editable in the admin. If the owner wants that, they can become app text keys (`ui.GD2.not_sure`, `ui.GD3.split_question`, `ui.GD4.plan_intro`) in a later change.
