# 0043: The made-ahead closing line and carry line are story fields
- Status: proposed
- Date: 2026-11-29
- Issue: #527 (CLOSING-AHEAD 2026-11-15, PUBLISH-FIRST, STORY-LINES-LATER 2026-11-21)

## Context
CLOSING-AHEAD and PUBLISH-FIRST say the closing line is made ahead with the story's cards and published with them. Until now END wrote it live at the end of each session (`writeClosingLine`) and stored the result on the session (`sessions.closing_line`); no per-story place existed. The story pipeline now exports a closing line and a carry line per story (`app/closing_lines.json`, outside the repository) for Snape and Oppenheimer. The owner decided (2026-11-29): import them as drafts with printed SQL, publish in the admin story page with Publish history, show the published closing line on END and otherwise keep the live call; the carry line is stored and edited only.

## Options
| Option | For | Against |
|---|---|---|
| A new per-story table with its own draft and publish functions | Separate from the screen texts | A second copy of the draft, publish, roll back and history machinery of `content_fields` |
| **Two more story fields in `content_fields` (`closing`, `carry`), published into two new `stories` columns** | Save draft, Publish, Roll back, Publish history, the admin's field editor and the field checks all exist; Publish already clears the server's content copy | The two lines get the screen-text checks (no year, date or age), and the columns are readable by signed-in accounts, as every story display column |
| Store the lines on `story_inputs` (closed to the API) | Not readable before the end of a story | `content_fields` publishes into `stories`; the apply function would need a second table for two fields only |

## Decision
- Migration `20261212000000_story_closing_lines.sql` (a Human step): `stories.closing_line` and `stories.carry_line` (empty until published); the `content_fields` key and field checks, `private.resolve_content_field` and `private.apply_content_field` take `closing` and `carry`; `get_story_content` also returns `closing_line`. The carry line is not returned (nothing shows it yet) and neither is in `export_story_content`, so no line reaches the repository's files.
- The admin story page lists "Closing line" (600 characters) and "Carry line" (300) after the other story fields, with the same checks as every story field.
- `scripts/content/import-drafts.mjs --closing-lines` prints the SQL that stores the lines as drafts, with dry run, md5 check and undo, by the same rules as `--keep-published` (an editor's draft is never buried; nothing published changes).
- END (`finishAccountRun`): a story with a published closing line stores that line on the session and shows it, with no model call and no carried line; a story without one calls `writeClosingLine` as before. The owner decides later whether the live call is removed.

## Consequences
- The migration can be applied before or after the deploy: without it END is live as before, and every admin reader reads the stories again without the two columns and logs `closing_lines_read_failed` (the story page says the two lines are not available). Editing and importing the lines need it.
- Home shows the carried line of the newest finished session only, so after a session that ended on a made-ahead closing line Home shows no carried line, never an earlier story's (#535 review).
  - Changed (2026-11-29, #544, CARRY-ON-END): when the story has a published carry line it is saved on the session with the closing line, so Home shows it. Without one, Home still shows no carried line.
- A published closing line is readable by any signed-in account that can read the story row (as its title or opening), also before the account finishes the story.
- With a made-ahead closing line END shows no carried line until the owner decides where the carry line goes (STORY-LINES-LATER). Changed 2026-11-29 by CARRY-ON-END (#544): END shows the story's published carry line under the published closing line (migration `20261214000000_story_carry_line_on_end.sql`).
- A line with a year, a date or an age is imported as a draft but cannot be published until it is edited (one of Oppenheimer's exported carry lines has a year).
