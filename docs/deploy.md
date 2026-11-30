# Deploy

Status: Vercel setup and deployment require a human with repository and Vercel
access. Agents do not run Vercel commands or deploy.

## Build runtime

Vercel is set to Node.js 24.x, the same line as `.nvmrc` and the repository's Node
constraint (`>=24.0.0 <25`). Vercel also offers Node 26 in its version list (checked
on 2026-11-05), but a build on Node 26 has not been tried, so Node 26 is not
verified. Moving to Node 26 is a later, separate change (`docs/decisions/0003`).

| Environment | Where | Trigger |
|---|---|---|
| Preview | Vercel preview deployment | Each pull request |
| Production | Vercel production environment over HTTPS | Push to `main` after review |

## Human setup checklist

1. Link the GitHub repository to the Vercel project.
2. Configure preview deployments for pull requests and production deployment
   from `main`.
3. Add environment variables in Vercel's project environment settings or CI
   secrets. Never commit `.env` or copy secret values into this repository.
4. After the first production deployment, replace the pending URL in
   `README.md` with the HTTPS URL.

## Environment variables
Every setting the deployed app reads. A pull request that adds or changes one names it here, in
`.env.example` (name only, no value) and in its "Human steps" with the Vercel scopes (#189; how to
add one: `docs/HUMAN_STEPS.md`, Add or change an environment variable). Only a name with the
`NEXT_PUBLIC_` prefix reaches the browser; "Public" says whether the name may carry it. Real values
never go in the repository.

| Name | Vercel scopes | Public (`NEXT_PUBLIC_`) | What it is for |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Production, Preview | yes | The Supabase project address |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production, Preview | yes | The Supabase public (anon) key |
| `PROMPTS_READ_TOKEN` | Production, Preview | no | Reads the prompts table, and guards the safety alarm days and the prompt lab run log (Secrets, below) |
| `CONTENT_READ_KEY` | Production, Preview | no | Reads the story content (Secrets, below) |
| `GOAL_DIALOGUE_SECRET` | Production, Preview | no | Signs the goal dialogue's turns (Secrets, below) |
| `MODEL_API_KEY` | Production, Preview | no | The model gateway's key |
| `MODEL_API_URL` | Production, Preview | no | The model gateway's address |
| `MODEL_NAME` | Production, Preview | no | The model the gateway asks |
| `SAFETY_MODEL_API_KEY` | Production, Preview (optional) | no | The safety classifier's own key |
| `SAFETY_MODEL_API_URL` | Production, Preview (optional) | no | The safety classifier's own address |
| `SAFETY_MODEL_NAME` | Production, Preview (optional) | no | The safety classifier's own model |
| `SAFETY_ALARM_WEBHOOK_URL` | Production, Preview | no | The same-day safety alarm (Secrets, below) |
| `MODEL_CALL_LIMIT_ENABLED` | Production (`0` in the test stage), Preview | no | Switches the per-browser daily limit off (Test path flag, below) |
| `AI_RUN_PRICES` | Production, Preview | no | The prompt lab's price per million tokens for each model, in US dollars (`docs/api/ai-runs.md`); unset: costs are "price not set" |
| `LAB_MODEL_2_API_KEY` | Production, Preview (optional) | no | The comparison lab's second model: its key (`docs/api/ai-runs.md`, #478) |
| `LAB_MODEL_2_API_URL` | Production, Preview (optional) | no | The comparison lab's second model: its address |
| `LAB_MODEL_2_NAME` | Production, Preview (optional) | no | The comparison lab's second model: its name; offered only when all three are set |
| `PROTOTYPE_ENABLED` | Preview only, never Production | no | Turns on the test path `/try` (Test path flag, below) |

Not Vercel settings: `SUPABASE_DB_URL` (psql connection, your own shell), and
`SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN`, `E2E_BASE_URL` and the optional
`VERCEL_AUTOMATION_BYPASS_SECRET` (for a protected Preview) for `npm run check:deploy`
(your own shell; After each deploy, below).

## Database migrations
Each file in `supabase/migrations/` is applied by a human, to dev first and then to prod, with
`supabase db push` (`docs/HUMAN_STEPS.md`, Apply migrations, which also covers the one-time
`supabase migration repair` for the migrations pasted by hand so far). A pull request that adds a
migration lists it in "Human steps" as "Apply to dev, then prod". Agents never run the prod
command. CI does not apply migrations (#189, out of scope: prod stays a human decision).

## Test path flag
`PROTOTYPE_ENABLED=1` turns on the sign-in-free test path `/try` (`docs/decisions/0011`). Only `/try`
depends on it: the signed-in session pages (`/goal`, `/focus`, `/rest`, `/end`) and every link to them
exist in every environment for signed-in users (`docs/DECISIONS.md`, SESSION-PAGES-OPEN). Set it in
Vercel for **Preview only** (Project → Settings → Environment Variables, scope Preview), never for
Production. It is server-only: never give it the `NEXT_PUBLIC_` prefix. Keep Vercel Deployment
Protection on for previews, because the test path can call the paid model. Production also calls the
paid model for signed-in sessions, with no per-account cap (#256 is in "Later"); the owner monitors
usage in the model provider's dashboard.
The per-browser daily limit of 20 real model calls (cookie `wp_try_model_calls`, `src/lib/prototype/cost-cap.ts`) is
counted separately for `/try` and `/goal`: the cookie is scoped to each path, so a browser gets 20 on each
page, not 20 shared between them.
The limit can be switched off with the server-only setting `MODEL_CALL_LIMIT_ENABLED` (TEST-NO-CAP in `docs/DECISIONS.md`, #256).
Set `MODEL_CALL_LIMIT_ENABLED` to the value `0`, no quotes, to turn the limit off, which is the test-stage setting. Unset or `1` keeps it on.
Any other value keeps it on and logs one warning (`limit_switch_invalid`). Never give it the `NEXT_PUBLIC_` prefix. Changing it needs a redeploy.
During the test stage there is no daily cap on model calls; revisit before public release.

## Secrets
`PROMPTS_READ_TOKEN` (server only, Production and Preview) lets the server read the prompts table; see `docs/ai/prompts/README.md` (#282). It also guards the safety alarm days (#117) and the prompt lab's run log (#476, `docs/api/ai-runs.md`): only a server that holds it can start and end a run. To rotate it, add the new token's hash row to `private.prompt_reader` first, switch the server setting and redeploy, then delete the old row; while the server's token has no row, the lab answers `not-recorded` and never calls the model.
`CONTENT_READ_KEY` (server only, Production and Preview) lets the server read the story content (#284, `docs/decisions/0019`). Make one with `node scripts/content/token.mjs`: it prints the key for Vercel and one SQL line that stores only its SHA-256 in `private.content_reader`. Then load the content with `node scripts/content/import.mjs` (prints SQL for the SQL editor) and redeploy. Without the migration, the key and the import, the pages that show story content fail.
Before the next content import after #302, run `supabase/migrations/20261122000000_companion_mode.sql` (each Companion's `mode` and `key_code`, `docs/decisions/0022`). The import loads every Companion in `src/content/companions.json`; `node scripts/content/import.mjs --companion <id>` loads only that Companion's stories. A story whose screen lines are missing stops the import and is listed.
`GOAL_DIALOGUE_SECRET` (server only, Production and Preview, at least 32 characters) signs the goal dialogue's turns (#31, `docs/decisions/0026`). Make one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Without it, every goal dialogue in that environment shows the failure screen (GD-F) and the log has `secret_missing`. Changing it ends only the dialogues open at that moment.
Safety classifier (#117, US-SAF-4). The classifier uses the gateway's `MODEL_API_KEY`, `MODEL_API_URL` and `MODEL_NAME` (owner decision of 2026-11-22, SAFETY-PROVIDER). Optional, server only: `SAFETY_MODEL_API_KEY`, `SAFETY_MODEL_API_URL` and `SAFETY_MODEL_NAME` each replace the gateway's setting of the same kind for the classifier only, for example a smaller, faster model. Without any model setting the keyword layer decides alone and no alarm is raised.
`SAFETY_ALARM_WEBHOOK_URL` (server only, Production and Preview) is the same-day alarm (SAFETY-ALARM): when the classifier fails or takes longer than 1.5 seconds, the server posts `{"text": ..., "content": ...}` to this address at most once a day (UTC): on the day's first failure, with its date, time and reason, never any text a person wrote. Later failures that day are not posted; they are in the server log and counted in `private.safety_alarm_days` (`select * from private.safety_alarm_days order by day desc` in the SQL editor). A Slack or Discord incoming-webhook address works. Without it, the server only logs `safety_classifier_failed` (level error, feature `safety`). The once-a-day rule is shared by every server instance through `supabase/migrations/20261127000000_safety_alarm_days.sql`, which uses the existing `PROMPTS_READ_TOKEN`; run it before deploying #117. Without the migration each server instance sends its own one alarm a day. Then load the new prompt `safety_classifier` with the prompt import (`docs/ai/prompts/README.md`); until it is loaded every classifier call fails as `prompt`, the keyword layer decides alone, and the alarm fires.
Real values live in the platform's environment settings or CI secrets. `.env.example` lists the names.

## Admin roles
The content admin at `/admin` (#287, `docs/decisions/0016`) opens only for an account with the
`admin` or `writer` role; everyone else gets the normal 404. The account must already exist (signed
up once). To give it a role, run one command in the Supabase SQL editor (use `'admin'` for an admin):

```sql
insert into public.content_roles (user_id, role)
select id, 'writer' from auth.users where email = 'person@example.com'
on conflict (user_id) do update set role = excluded.role;
```

The same command changes a role. To remove one:

```sql
delete from public.content_roles
where user_id = (select id from auth.users where email = 'person@example.com');
```

The migration `supabase/migrations/20261116000000_content_roles.sql` must run first. No key with full
database rights is needed: the app asks `public.content_role()` with the signed-in user's session.

## Research flag
The study condition of US-MAP-11 (#114, `docs/decisions/0031`, decision M4: no switch in the app)
turns the Companion and the Story off for one participant: the focus page is a plain timer. The
account must already exist (signed up once). To put it in the study condition, run one command in
the Supabase SQL editor:

```sql
insert into public.research_conditions (user_id, condition)
select id, 'no_story' from auth.users where email = 'person@example.com'
on conflict (user_id) do update set condition = excluded.condition, assigned_at = now();
```

To take it out again:

```sql
delete from public.research_conditions
where user_id = (select id from auth.users where email = 'person@example.com');
```

To list who is in it: `select u.email, r.condition, r.assigned_at from public.research_conditions r
join auth.users u on u.id = r.user_id;`. Assign a participant before their first session. The flag
takes effect the next time the participant opens the focus page: an open Story session keeps its
Companion, story and done Steps and gets `sessions.story_off_at` (the time the Story went off; a
Step whose `done_at` is earlier was done with the Story on). A focus page already open when the flag
is set keeps asking for cards and gets the failure screen, and its Pause says there is no Step to rest
from, until the page is opened again. Taking the flag out leaves an open Story-off session as it is;
the next session plays the Story again from where it was frozen. For analysis:
`select * from public.sessions where story_off_at is not null`.

Order of the steps:

1. Run `supabase/migrations/20261129000000_research_conditions.sql` (dev, then prod). Until it runs,
   the app reads every account as not in the study and logs one warning per server process
   (`research_function_missing`, feature `research`).
2. Before the first participant is assigned, set the server-only setting `RESEARCH_STUDY_ACTIVE=1`
   in Vercel (Production, and Preview if participants use a preview) and redeploy. With it, a
   missing `research_condition()` (a dropped function or a stale schema cache) is a failed read: the
   focus page does not open (it says "Could not open this Goal. Try again.") and the server logs
   `research_read_failed` at level error. Any other failure to read the flag does the same with or
   without the setting, so a participant never falls back to the Story. Never give it the
   `NEXT_PUBLIC_` prefix.
3. Assign participants with the command above.

## App text
The app's own words (#288, `docs/decisions/0017`) live in `public.app_text`. Run the migration
`supabase/migrations/20261117000000_app_text.sql` (after the content roles migration), then load the
code defaults as version 1, published:

```sh
node scripts/app-text/import.mjs > app-text-import.sql   # paste into the Supabase SQL editor
node scripts/app-text/import.mjs | psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1
```

The seed only adds keys that have no rows yet, so running it again, or after a writer published an
edit, changes nothing; run it after every change that adds keys to `src/content/app-text.json`.
Without the migration or the seed the app shows the code defaults, so the screens look the same. No
new setting is needed: published rows are read with the public key.

## Publish history
Every publish and roll back writes a row to `public.publish_history` (#289,
`docs/decisions/0018`), shown at `/admin/publish-history`. Run the migration
`supabase/migrations/20261118000000_publish_history.sql` after the app text migration. It also
replaces `private.set_published_app_text` (the history insert, and roll back to any version
published before). Until it runs, publish and roll back work without history rows and the page says
the history could not be read; publishes made before it have no rows. No new setting is needed.

## Story cards
The pre-written story cards (#293, `docs/decisions/0020`) live in `public.story_cards` and
`public.story_parts`, shown at `/admin/stories`. Run the migration
`supabase/migrations/20261120000000_story_cards.sql` after the story content migration and its
import (#284), then load the cards as version 1, published:

```sh
node scripts/story-cards/import.mjs > story-cards-import.sql   # paste into the Supabase SQL editor
```

A card that already has a row is left alone, so running it again changes nothing. No new setting
is needed.

The signed-in focus page reads the published cards (#300, `docs/decisions/0021`): run
`supabase/migrations/20261121000000_premade_cards.sql` before deploying that change, or the focus
page shows the failure screen. It uses the existing `CONTENT_READ_KEY`.

Editing and publishing cards in the admin (#304, `docs/decisions/0023`): run
`supabase/migrations/20261123000000_story_card_editing.sql` after the story cards, pre-made cards
and publish history migrations. It adds the functions behind Save draft, Save title, Publish and
Roll back (Publish and Roll back for the `admin` role only) and lets the publish history list
story cards. It changes no card and no phone read. Until it runs, the Stories page still shows
the cards, but saving says the change could not be saved. No new setting is needed.

Since #377 (`docs/decisions/0028`) Save draft and Publish also check a card against the other
published cards of its story (a repeat, the same first three words as one of the four cards
before it, a near repeat). Roll back runs the same checks on the version it would make live and,
when that version has problems, shows a warning to confirm; it is never refused. This needs no
migration and no setting.

### Fixing the published cards that fail the checks (#377)
Version 1 of every card was loaded as published without the card checks. An earlier change
(pull request #375) corrected the 25 cards that fail the checks in the seed file
`src/content/oppenheimer/story-decks.json`, but the import leaves cards that already exist alone,
so phones still show the old text of those cards. The script
`scripts/story-cards/fix-published.mjs` prints SQL (the database query language) that publishes
the seed text in their place. It connects to nothing; you run the SQL. Words used below: the
**SQL editor** is the page in the Supabase dashboard where you paste and run SQL (Supabase
dashboard, your project, **SQL Editor**); **psql** is the PostgreSQL command-line program;
`SUPABASE_DB_URL` is your database connection string (Supabase dashboard, **Connect**), kept in
your own shell and never written into a file in this repository.

**What it changes.** For every card of the seed file, in one transaction (all or nothing):

- its published text is already the seed text: nothing changes. So running it a second time
  changes nothing;
- it has only version 1, published, with other text: the seed text is added as version 2 and
  published through the same database function as the admin's **Publish** button, as the admin
  account you name. Publish history gets a "Published" row for it, and version 1 stays as an
  earlier version you can roll back to;
- it was edited in the admin after the import (it has more than one version), it has no published
  version, or it is not in the database: it is left alone and listed as "skipped".

Nothing else changes: no part title, no other table, no phone setting.

**Steps**

1. Check the prerequisites. Every migration (the database change files in
   `supabase/migrations/`) up to and including `20261123000000_story_card_editing.sql` must
   already have run, and the cards must already be imported. If that
   migration is missing, the SQL stops with "Run
   supabase/migrations/20261123000000_story_card_editing.sql first" and changes nothing. Your
   account must have the `admin` role. To give it that role, run this in the SQL editor with your
   own email address (the account must have signed in to the app once):

   ```sql
   insert into public.content_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'you@example.com'
   on conflict (user_id) do update set role = excluded.role;
   ```

2. The pull request that adds this script (pull request #394) is merged and deployed
   (2026-11-23), so the Stories page already counts repeated cards as failing and you can check
   the result in step 7.
3. Rehearse with a dry run. In a terminal, in the repository on an up-to-date `main`
   (`git fetch origin && git checkout main && git pull`), print it with the email address of your
   admin account.

   ```sh
   node scripts/story-cards/fix-published.mjs --by you@example.com --dry-run > story-cards-dry-run.sql
   ```

   Run it, either way:
   - SQL editor: paste all of `story-cards-dry-run.sql` and press **Run**. If the editor warns
     about a "destructive operation", that is the `drop table if exists` of the two temporary
     tables the script makes for itself; confirm.
   - Terminal: `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f story-cards-dry-run.sql`

   It does all the work, then stops on purpose with an error that starts **"Dry run: nothing was
   changed."**, followed by one line per card: "published: the seed text (v2)" means the real
   run will publish that card; "skipped: ..." means the real run will leave it alone. Every change
   is undone, so the database is exactly as before. Read the list: expect 25 cards to publish
   (the cards that were corrected in the seed file) and no skipped card. If you see an error other than
   "Dry run: nothing was changed.", nothing was changed either; read it (a missing migration, or
   "No admin account with the email ...": give that account the admin role or use the right
   email) and stop here.
4. Optional, read only: `node scripts/story-cards/fix-published.mjs --check > story-cards-check.sql`
   and run it the same way. It lists every card with its outcome ("to publish", "done" or
   "skipped") and its published text now, so you can see the text each card loses.
5. Run the fix for real:

   ```sh
   node scripts/story-cards/fix-published.mjs --by you@example.com > story-cards-fix.sql
   ```

   Run `story-cards-fix.sql` the same way as in step 3. The last result is the report: one row per
   card it published ("published: the seed text", with the new version) and one per card it
   skipped. It should match the dry run. If an error appears instead, nothing was changed.
6. Run the check of step 4 again. Every card should now say "done: the seed text is published",
   except the cards that were skipped. Running the fix a second time prints an empty or skipped-only
   report and changes nothing.
7. Check in the admin, on the live site:
   - `/admin/stories`: no story shows "Failing". If one does, open it: the problems name the card
     and the rule.
   - `/admin/publish-history`: one "Published" row per fixed card, by your account, at the time
     you ran it, each marked as published now.
   - Optional SQL check of the history:

     ```sql
     select item_key, version, action, acted_at
     from public.publish_history
     where kind = 'story_card' and acted_at > now() - interval '1 hour'
     order by item_key;
     ```

8. If the dry run or the report lists skipped cards:
   - "skipped: edited in the admin": someone saved or published a new version of that card after
     the import. Open `/admin/stories/<story>` (the story is the middle part of the key, for
     example `cross-examination` in `crd.opp.cross-examination.p4.c2`), find the card by its key,
     and compare its text with the seed text (search the key in `story-cards-fix.sql` or in the
     seed file). Keep the edited text if it passes every check, or paste the seed text, press
     **Save draft**, then **Publish**.
   - "skipped: no published version": publish the version you want on the story page.
   - "skipped: not in the database": run the card import
     (`node scripts/story-cards/import.mjs > story-cards-import.sql`, then run that file the same
     way as in step 3) and then this fix again, starting with the dry run.
9. To undo the fix for one card: open `/admin/stories/<story>`, open the card's **Versions**, and
   press **Roll back to v1**. (`/admin/publish-history` has no row for version 1, because the import
   loaded it without one; its **Roll back** works on versions published in the admin and warns in
   the same way.) A warning appears first: version 1 fails the checks the fix was for, so the page lists its
   problems and asks you to confirm. Press **Roll back anyway** to roll back (or **Cancel**). Roll
   back is never refused, so version 1 comes back with that problem and the card shows as failing
   again. There is no undo for all cards at once: one roll back per card.

## Companion and story fields
Editing a Companion's and a story's fields in the admin (#309, `docs/decisions/0024`): run
`supabase/migrations/20261124000000_content_fields.sql` after the story card editing migration. It
adds `companions.who` and `stories.path`, the versions table and the functions behind Save draft,
Publish and Roll back (Publish and Roll back for the `admin` role only), and lets the publish
history list these fields. It changes no text the app shows and no phone read. Until it runs, the
Companions pages say the Companion could not be read. No new setting is needed.

After this change the content import (`scripts/content/import.mjs`) no longer overwrites a
Companion's name and tags or a story's title, period, goal sentence, "Who I am" and opening on rows
that exist: the text published in the admin stays.

### Goal-dialogue lines per story (#550)
Every Companion's goal-dialogue lines are stored content (GOAL-LINES-PER-STORY,
`docs/decisions/0045`): per story the reactions and splitting lines, per Companion his line after
Not sure, his split question and his plan introduction. Run on dev first, then on prod. The
migration can be applied **before or after the deploy**: until it runs, the dialogue shows the
story's opening, no reaction (the time question alone), no splitting line and the neutral lines
("Then thirty minutes.", "Do you want it split fine, or kept in a few broad pieces?", "Here is a
plan. Change anything before you start."); the admin leaves the seven fields out (log
`goal_lines_read_failed`); the import stops before any write. After the deploy and before any line
is published, every Companion's dialogue looks like that too; nothing is broken.

1. **Dry run of the migration.** Paste the "Dry run" query from the header of
   `supabase/migrations/20261215000000_goal_lines.sql` into the SQL editor and **Run**: one row,
   `f`, `f`, `0`. (`supabase db push --dry-run` lists only this file.)
2. **Apply.** `supabase db push` (`docs/HUMAN_STEPS.md`, Apply migrations), or paste the file and
   **Run**.
3. **Check.** Run the header's "Check" queries: `t`, `t`, then `0` (no line published yet), then
   `t`, then `t`.
4. **Import the lines as drafts**, once per Companion folder that has `app/goal_lines.json`:

   ```sh
   node scripts/content/import-drafts.mjs <export folder> --goal-lines --dry-run > goal-lines-dry-run.sql
   node scripts/content/import-drafts.mjs <export folder> --goal-lines > goal-lines.sql
   node scripts/content/import-drafts.mjs <export folder> --goal-lines --check > goal-lines-check.sql
   ```

   Run the dry run first: it stops with an error that starts "Dry run: nothing was changed." and
   lists the counts (expect "published rows changed: 0" and "lines phones read, changed: 0"). Then
   run the import, then the check: every row should start with `ok`. The files hold story text:
   paste them straight into the SQL editor and never save them in the repository.
5. **Publish** each line in the admin: the story page (`/admin/companions/<id>/stories/<story>`)
   for the reactions and splitting lines, the Companion page's Profile tab for his three lines. The
   dialogue shows a line within a minute of its publish.

Undo of the import (only its own unpublished drafts; a published line is rolled back in the
admin): `node scripts/content/import-drafts.mjs <export folder> --goal-lines --undo --dry-run`
(reports `drafts removed`), then the same without `--dry-run`. Undo of the migration: the "Undo"
block in the migration's header, in the SQL editor; it restores the functions and the checks
**before** it drops the columns, and removes the seven fields' versions and their Publish history
rows (with the CLI, then `supabase migration repair --status reverted 20261215000000`).

## Prompt editing
Editing the prompts in the admin (#308, `docs/decisions/0025`): run
`supabase/migrations/20261125000000_prompt_editing.sql` after the prompts migration and its import
(#282), the story card editing migration (#304) and the Companion and story fields migration
`20261124000000_content_fields.sql` (#310). It widens the same Publish history kind check and list,
keeping every earlier kind and adding `prompt`. It adds who and when columns to
`public.prompts` and the functions behind ADM-08 (list, Save draft, and admin-only Publish and Roll
back with a `prompt` row in Publish history). It changes no prompt and not the server's read.
Until it runs, the Prompts page says the prompts could not be read; the app keeps using the
active prompts. No new setting is needed.

Then run `supabase/migrations/20261126000000_prompt_activated_at.sql` (#317). It adds a trigger
that fills `prompts.activated_at` when the import or the table editor makes a version active
(never changing a value already set), and fills it for the version active now. Without it, such a
version shows as "Draft" once replaced and cannot be rolled back to. It only reads Publish history.

## Help lines by region
The country on Me and the hotline list (#118, `docs/decisions/0029`): run
`supabase/migrations/20261128000000_hotlines.sql` in the SQL editor **before** deploying, after
`20261125000000_prompt_editing.sql` (it widens the same Publish history kind check and replaces the
same list). It adds `profiles.help_country`, the `public.hotlines` table with the admin-only
functions behind ADM-14 and ADM-15, the `hotline` history kind, and the seed: the United States
entry "call or text 988" (`src/content/hotlines.json`), version 1, published. There is no separate
seed step. Running it a second time stops with an error and changes nothing. No new setting is
needed. Until it runs, Me still shows but choosing a country fails, ADM-14 says the list could not
be read, and S1 shows the directory and the labelled US line (S1-0).

## AI feature pages
The tables behind the per-feature admin pages (#436, part of #430, `docs/decisions/0032`). No
page reads them yet and no setting is needed. In order, on dev first, then on prod; each step
has a dry run and an undo.

1. **Migration.** Run `supabase/migrations/20261130000000_ai_features.sql` (`docs/HUMAN_STEPS.md`,
   Apply migrations; `supabase db push --dry-run` lists it first). Without the CLI, a dry run in
   the SQL editor is the file between `begin;` and `rollback;`. Check:
   `select tablename, rowsecurity from pg_tables where tablename like 'ai_feature%';` lists three
   tables, each `true`. Running it a second time stops with an error and changes nothing.
2. **Seed.** `node scripts/ai-features/seed.mjs --dry-run`, paste the output into the SQL editor and
   **Run**: it lists the 7 features it would insert and ends in `ROLLBACK`. Then
   `node scripts/ai-features/seed.mjs`, paste and **Run**. Check:
   `select slug, status from public.ai_features order by position;` returns 7 rows, all
   `exploring`. It inserts only features that are missing, so running it again (or after the owner
   edited a feature in the admin) changes nothing.
3. **Test runs (optional).** After an offline run (`docs/architecture/offline-runs.md`):
   `node scripts/ai-features/import-runs.mjs --dry-run offline-runs/<name>` (paste and **Run**: it
   lists the rows and ends in `ROLLBACK`), then the same without `--dry-run`. A stub run is stored
   as `fake_model`. Importing the same run again updates its rows.

Undo, in the SQL editor (the newest step first):

```sql
-- Test runs of one run (step 3):
delete from public.ai_feature_test_runs where run_at = '<the run''s startedAt>';
-- The seed (step 2): removes the features, their status history and their test runs.
delete from public.ai_features;
-- The migration (step 1): removes everything it created.
drop function if exists public.set_ai_feature_status(text, text, text);
drop function if exists public.save_ai_feature_sections(text, jsonb, jsonb, jsonb);
drop table if exists public.ai_feature_test_runs;
drop table if exists public.ai_feature_status_history;
drop table if exists public.ai_features;
drop function if exists private.ai_feature_keys_valid(text[]);
drop function if exists private.ai_feature_items_valid(jsonb);
```

After undoing the migration with the CLI in use, also run
`supabase migration repair --status reverted 20261130000000` so `db push` applies it again later.

### Who changed a feature (#453)
The editors of the AI feature pages show who changed a status and who last saved (a) to (c) by
email, through one read function. On dev first, then on prod, after `20261130000000_ai_features.sql`:

1. **Dry run.** `supabase db push --dry-run` lists `20261201000000_ai_feature_people.sql` (and no
   other file). Without the CLI: in the SQL editor, run `begin;`, the file, then
   `select proname from pg_proc where proname = 'list_ai_feature_people';` (one row), then
   `rollback;`.
2. **Apply.** `supabase db push` (`docs/HUMAN_STEPS.md`, Apply migrations), or paste the file into
   the SQL editor and **Run**. Check: the select above returns one row. It changes no table or row;
   running it a second time stops with an error and changes nothing.

Until it runs, the pages still work: the history and the last save show "Account" and the start
of the account id instead of the email. Undo, in the SQL editor:
`drop function if exists public.list_ai_feature_people(text);` (with the CLI, then
`supabase migration repair --status reverted 20261201000000`).

## Server logs
The server writes log lines only through `logEvent` in `src/lib/logging/server-log.ts` (#135). Each
line is one JSON object: `level`, `feature` (`app_text`, `prompts`, `story-content`, `story-cards`,
`model-gateway`, `goal-dialogue`, `safety`, `research`), `event`, `requestId`, and for model calls `durationMs`, `call`, `reason`,
`attempts` and `rejectedRules`. Lines are written for failed reads, failed model calls, and model
calls that take 5 seconds or longer. They never hold a Goal, a Step, a chat message, a card or any
other text: user-text field names are refused and every value must be a short identifier. A unit
test fails if code passes user text, or logs with `console` anywhere else in `src/`.

Where to look: in Vercel, open the project, then **Logs** (Runtime Logs). Filter by the level
(Warning, Error) or search for a feature, for example `"feature":"model-gateway"`, or for a
`requestId`. Vercel keeps runtime logs for **1 hour on Hobby** and **1 day on Pro**; Observability
Plus on Pro keeps them for 30 days (Vercel documentation, checked on 2026-11-20). For longer
retention, set up a Vercel log drain; none is configured.

### Safety log
The safety lines (#119, US-SAF-6) are `"feature":"safety"` lines in the same server log:
`safety_crisis` (S1 was shown), `safety_classifier_failed` (the keyword layer decided alone) and
`safety_next_action` (what the person tapped on S1). The first two hold exactly `at`, `position`,
`tier`, `lang`, `keywordListVersion`, `classifierPromptVersion`, `layer` and `latencyMs` (the
failure also `reason`); the third `at`, `action`, `screen` and `lang`. None holds the text, a part
of it, its length or a hash of it. No database table holds safety events.
No id in the JSON lines joins a `safety_next_action` line to its `safety_crisis` line. But Vercel
records each request's address, time, IP address and browser with the line, so the lines can be
matched by time and IP address, and the crisis line's request address can hold a Goal or session
id. Treat the safety log as personal data. The next-action request is sent with no referrer and no
cookie, and the site sends `Referrer-Policy: strict-origin-when-cross-origin` (`next.config.ts`).
`POST /safety/next-action` refuses a body not sent as `application/json`, other sites (the
`Sec-Fetch-Site` header, or `Origin` when that is missing) and bodies over 200 bytes, but has no
rate limit: add a Vercel firewall rule or a per-IP limit before a public launch.

Retention and readers are **pending the legal review** (#121); the proposal
(`docs/ai/AI_05_safety.md` section 6) is set in `src/lib/safety/log-policy.ts`:
`SAFETY_LOG_RETENTION_DAYS` = 90, readers = the named members of the Vercel project. Owner step:
with no log drain, Vercel deletes runtime logs after at most 30 days, so the 90-day ceiling holds
and nothing needs deleting. Keep the Vercel project's member list to named staff (Vercel → Team →
Members). If a log drain is ever added, set its retention for `"feature":"safety"` lines to no more
than `SAFETY_LOG_RETENTION_DAYS` days and limit who can read it in the same way. When legal
decides, change the values in `log-policy.ts`, set `SAFETY_LOG_POLICY_PENDING_LEGAL` to false, and
update this section and the privacy notice.

## After each deploy
- Post-deploy check (#189): `E2E_BASE_URL=https://<the address> SUPABASE_PROJECT_REF=<ref>
  SUPABASE_ACCESS_TOKEN=<your token> npm run check:deploy`. It fails with one plain sentence per
  problem when the site answers 5xx, a signed-out home page does not redirect to sign-in, or the
  database is missing a table or its row-level security compared with the migration files. See
  `docs/HUMAN_STEPS.md`, Run the post-deploy check.
- Smoke test: open the deployed home page and confirm the product name is
  visible. To run the end-to-end test against a deployed address instead of a local
  build: `E2E_BASE_URL=https://<the address> npm run test:e2e`.
- Logs / monitoring: inspect the Vercel deployment logs and the runtime logs
  (see "Server logs" above) for the deployment.
- Rollback: use Vercel's deployment history to promote the last known-good
  deployment; do not rewrite `main`.

Agents never deploy on their own; the hook asks a human for any command in
`deploy_patterns` (`.claude/guardrails.json`).
