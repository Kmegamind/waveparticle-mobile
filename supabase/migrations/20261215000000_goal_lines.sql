-- Per-story goal-dialogue lines for every Companion (#550, GOAL-LINES-PER-STORY 2026-11-29,
-- docs/decisions/0045). Run after 20261214000000_story_carry_line_on_end.sql.
--
-- 1. stories.goal_specific, goal_vague, goal_big and goal_splitting: the published reactions to a
--    specific, a vague and a big Goal, and the splitting lines, of each story. Each holds one line
--    per text line (separated by a line break); empty until an admin publishes one.
-- 2. companions.goal_not_sure, goal_split_question and goal_plan_intro: the Companion's own line
--    after Not sure, his split question and his plan introduction; empty until published.
-- 3. content_fields takes the four story fields (<code>.<story>.specific | vague | big |
--    splitting) and the three Companion fields (chr.<code>.not_sure | split_question |
--    plan_intro), with the same Save draft, Publish, Roll back and Publish history as the other
--    fields (20261124000000). Publish copies the text into the column above. Every earlier field
--    works as before.
-- 4. get_story_content also returns the seven columns, so the goal dialogue shows the published
--    lines. export_story_content is unchanged: no line reaches the repository's files.
-- The draft import (scripts/content/import-drafts.mjs --goal-lines) stores the story pipeline's
-- lines as drafts only.
-- It can be applied before or after the app's deploy. Until it is, the dialogue shows the story's
-- published opening, no reaction (the time question alone), no splitting line and the neutral app
-- lines after Not sure, for the split question and over the plan; the admin leaves the seven
-- fields out (the server logs goal_lines_read_failed); and the goal-lines import stops before any
-- write. Editing, importing and showing the lines need it.
--
-- Dry run (before applying, in the SQL editor; expected: one row, f, f, 0):
--   select
--     exists (select 1 from information_schema.columns
--       where table_schema = 'public' and table_name = 'stories' and column_name = 'goal_splitting') as story_columns,
--     exists (select 1 from information_schema.columns
--       where table_schema = 'public' and table_name = 'companions' and column_name = 'goal_plan_intro') as companion_columns,
--     (select count(*) from public.content_fields
--       where field in ('specific', 'vague', 'big', 'splitting', 'not_sure', 'split_question', 'plan_intro')) as rows_of_the_new_fields;
--
-- Check (after applying; expected: t, t, then 0 until lines are published, then t, then t):
--   select exists (select 1 from information_schema.columns
--     where table_schema = 'public' and table_name = 'stories' and column_name = 'goal_splitting');
--   select exists (select 1 from information_schema.columns
--     where table_schema = 'public' and table_name = 'companions' and column_name = 'goal_plan_intro');
--   select (select count(*) from public.stories
--       where goal_specific <> '' or goal_vague <> '' or goal_big <> '' or goal_splitting <> '')
--     + (select count(*) from public.companions
--       where goal_not_sure <> '' or goal_split_question <> '' or goal_plan_intro <> '');
--   select pg_get_functiondef('public.get_story_content(text)'::regprocedure) like '%''goal_splitting'', s.goal_splitting%';
--   select has_function_privilege('anon', 'public.get_story_content(text)', 'execute');
--
-- Undo (in the SQL editor; the dialogue then shows no reaction, no splitting line and the neutral
-- lines again; the seven fields' versions and their Publish history rows are removed). The
-- functions go back first, BEFORE the columns go: they name the columns, so a dropped column
-- would make every story read and every field save fail.
--   begin;
--   delete from public.publish_history
--     where kind in ('story_field', 'companion_field')
--       and item_key ~ '\.(specific|vague|big|splitting|not_sure|split_question|plan_intro)$';
--   delete from public.content_fields
--     where field in ('specific', 'vague', 'big', 'splitting', 'not_sure', 'split_question', 'plan_intro');
--   -- get_story_content as in 20261214000000:
--   create or replace function public.get_story_content(reader_key text)
--   returns json
--   language sql
--   stable
--   security definer
--   set search_path = ''
--   as $$
--     select json_build_object(
--       'companions', coalesce((
--         select json_agg(json_build_object(
--           'id', c.id, 'position', c.position, 'name', c.name, 'short_name', c.short_name,
--           'tags', c.tags, 'line', c.line, 'portrait', c.portrait, 'enter_href', c.enter_href
--         ) order by c.position)
--         from public.companions c
--       ), '[]'::json),
--       'stories', coalesce((
--         select json_agg(json_build_object(
--           'id', s.id, 'companion_id', s.companion_id, 'sequence', s.sequence, 'title', s.title,
--           'period', s.period, 'goal_short', s.goal_short, 'who', s.who, 'opening', s.opening,
--           'closing_line', s.closing_line, 'carry_line', s.carry_line,
--           'inputs', json_build_object(
--             'goal', i.goal, 'facts', i.facts, 'forbidden_terms', i.forbidden_terms,
--             'key_moments', i.key_moments, 'stage_zero', i.stage_zero
--           )
--         ) order by c.position, s.sequence)
--         from public.stories s
--         join public.companions c on c.id = s.companion_id
--         -- A story without its inputs row yet is left out, so the other stories still load.
--         join public.story_inputs i on i.story_id = s.id
--       ), '[]'::json)
--     )
--     where exists (
--       select 1
--       from private.content_reader r
--       where r.token_sha256 = encode(sha256(convert_to(reader_key, 'UTF8')), 'hex')
--     );
--   $$;
--
--   revoke all on function public.get_story_content(text) from public;
--   grant execute on function public.get_story_content(text) to anon, authenticated;
--   -- private.resolve_content_field and private.apply_content_field as in 20261212000000:
--   create or replace function private.resolve_content_field(
--     field_key text,
--     out companion text,
--     out story text,
--     out field_name text,
--     out period_number integer,
--     out current_body text
--   )
--   language plpgsql
--   stable
--   set search_path = ''
--   as $$
--   declare
--     parts text[];
--   begin
--     parts := regexp_match(field_key, '^chr\.([a-z]{2,8})\.(name|tags|who|period)(\.([1-9][0-9]{0,2}))?$');
--     if parts is not null then
--       if (parts[2] = 'period') <> (parts[4] is not null) then
--         raise exception 'no content field %', field_key using errcode = 'P0002';
--       end if;
--       select c.id into companion from public.companions c where c.key_code = parts[1];
--       if companion is null then
--         raise exception 'no content field %', field_key using errcode = 'P0002';
--       end if;
--       field_name := parts[2];
--       if field_name = 'period' then
--         period_number := parts[4]::integer;
--         select p.period into current_body
--         from private.story_periods(companion) p
--         where p.period_number = resolve_content_field.period_number
--         limit 1;
--         if current_body is null then
--           raise exception 'no content field %', field_key using errcode = 'P0002';
--         end if;
--       else
--         select case field_name when 'name' then c.name when 'tags' then c.tags else c.who end
--         into current_body
--         from public.companions c
--         where c.id = companion;
--       end if;
--       return;
--     end if;
--
--     parts := regexp_match(field_key, '^([a-z]{2,8})\.([a-z0-9][a-z0-9-]*)\.(title|period|goal|who|opening|path|closing|carry)$');
--     if parts is null then
--       raise exception 'no content field %', field_key using errcode = 'P0002';
--     end if;
--     field_name := parts[3];
--     select s.companion_id, s.id,
--       case field_name
--         when 'title' then s.title
--         when 'period' then s.period
--         when 'goal' then s.goal_short
--         when 'who' then s.who
--         when 'opening' then s.opening
--         when 'closing' then s.closing_line
--         when 'carry' then s.carry_line
--         else s.path
--       end
--     into companion, story, current_body
--     from public.stories s
--     join public.companions c on c.id = s.companion_id
--     where c.key_code = parts[1] and s.id = parts[2];
--     if story is null then
--       raise exception 'no content field %', field_key using errcode = 'P0002';
--     end if;
--   end;
--   $$;
--
--   revoke all on function private.resolve_content_field(text) from public, anon, authenticated;
--
--   create or replace function private.apply_content_field(
--     companion text,
--     story text,
--     field_name text,
--     period_number integer,
--     field_body text
--   )
--   returns void
--   language plpgsql
--   set search_path = ''
--   as $$
--   begin
--     if story is null then
--       if field_name = 'name' then
--         update public.companions set name = field_body, updated_at = now() where id = companion;
--       elsif field_name = 'tags' then
--         update public.companions set tags = field_body, updated_at = now() where id = companion;
--       elsif field_name = 'who' then
--         update public.companions set who = field_body, updated_at = now() where id = companion;
--       elsif field_name = 'period' then
--         -- A period name renames every story of that period.
--         update public.stories set period = field_body, updated_at = now()
--         where id in (
--           select p.story_id from private.story_periods(companion) p
--           where p.period_number = apply_content_field.period_number
--         );
--       end if;
--       return;
--     end if;
--     if field_name = 'title' then
--       update public.stories set title = field_body, updated_at = now() where id = story;
--     elsif field_name = 'period' then
--       update public.stories set period = field_body, updated_at = now() where id = story;
--     elsif field_name = 'goal' then
--       update public.stories set goal_short = field_body, updated_at = now() where id = story;
--     elsif field_name = 'who' then
--       update public.stories set who = field_body, updated_at = now() where id = story;
--     elsif field_name = 'opening' then
--       update public.stories set opening = field_body, updated_at = now() where id = story;
--     elsif field_name = 'path' then
--       update public.stories set path = field_body, updated_at = now() where id = story;
--     elsif field_name = 'closing' then
--       update public.stories set closing_line = field_body, updated_at = now() where id = story;
--     elsif field_name = 'carry' then
--       update public.stories set carry_line = field_body, updated_at = now() where id = story;
--     end if;
--   end;
--   $$;
--
--   revoke all on function private.apply_content_field(text, text, text, integer, text) from public, anon, authenticated;
--   alter table public.content_fields
--     drop constraint content_fields_key_check,
--     add constraint content_fields_key_check check (
--       key ~ '^(chr\.[a-z]{2,8}\.(name|tags|who|period\.[1-9][0-9]{0,2})|[a-z]{2,8}\.[a-z0-9][a-z0-9-]*\.(title|period|goal|who|opening|path|closing|carry))$'),
--     drop constraint content_fields_field_check,
--     add constraint content_fields_field_check check (
--       field in ('name', 'tags', 'who', 'period', 'title', 'goal', 'opening', 'path', 'closing', 'carry'));
--   alter table public.stories
--     drop column goal_specific, drop column goal_vague, drop column goal_big, drop column goal_splitting;
--   alter table public.companions
--     drop column goal_not_sure, drop column goal_split_question, drop column goal_plan_intro;
--   commit;

alter table public.stories
  add column goal_specific text not null default '',
  add column goal_vague text not null default '',
  add column goal_big text not null default '',
  add column goal_splitting text not null default '';

alter table public.companions
  add column goal_not_sure text not null default '',
  add column goal_split_question text not null default '',
  add column goal_plan_intro text not null default '';

alter table public.content_fields
  drop constraint content_fields_key_check,
  add constraint content_fields_key_check check (
    key ~ '^(chr\.[a-z]{2,8}\.(name|tags|who|not_sure|split_question|plan_intro|period\.[1-9][0-9]{0,2})|[a-z]{2,8}\.[a-z0-9][a-z0-9-]*\.(title|period|goal|who|opening|path|closing|carry|specific|vague|big|splitting))$'
  ),
  drop constraint content_fields_field_check,
  add constraint content_fields_field_check check (
    field in ('name', 'tags', 'who', 'period', 'title', 'goal', 'opening', 'path', 'closing', 'carry',
      'specific', 'vague', 'big', 'splitting', 'not_sure', 'split_question', 'plan_intro')
  );

-- As in 20261212000000, plus the three Companion fields and the four story fields.
create or replace function private.resolve_content_field(
  field_key text,
  out companion text,
  out story text,
  out field_name text,
  out period_number integer,
  out current_body text
)
language plpgsql
stable
set search_path = ''
as $$
declare
  parts text[];
begin
  parts := regexp_match(field_key, '^chr\.([a-z]{2,8})\.(name|tags|who|not_sure|split_question|plan_intro|period)(\.([1-9][0-9]{0,2}))?$');
  if parts is not null then
    if (parts[2] = 'period') <> (parts[4] is not null) then
      raise exception 'no content field %', field_key using errcode = 'P0002';
    end if;
    select c.id into companion from public.companions c where c.key_code = parts[1];
    if companion is null then
      raise exception 'no content field %', field_key using errcode = 'P0002';
    end if;
    field_name := parts[2];
    if field_name = 'period' then
      period_number := parts[4]::integer;
      select p.period into current_body
      from private.story_periods(companion) p
      where p.period_number = resolve_content_field.period_number
      limit 1;
      if current_body is null then
        raise exception 'no content field %', field_key using errcode = 'P0002';
      end if;
    else
      select
        case field_name
          when 'name' then c.name
          when 'tags' then c.tags
          when 'not_sure' then c.goal_not_sure
          when 'split_question' then c.goal_split_question
          when 'plan_intro' then c.goal_plan_intro
          else c.who
        end
      into current_body
      from public.companions c
      where c.id = companion;
    end if;
    return;
  end if;

  parts := regexp_match(field_key, '^([a-z]{2,8})\.([a-z0-9][a-z0-9-]*)\.(title|period|goal|who|opening|path|closing|carry|specific|vague|big|splitting)$');
  if parts is null then
    raise exception 'no content field %', field_key using errcode = 'P0002';
  end if;
  field_name := parts[3];
  select s.companion_id, s.id,
    case field_name
      when 'title' then s.title
      when 'period' then s.period
      when 'goal' then s.goal_short
      when 'who' then s.who
      when 'opening' then s.opening
      when 'closing' then s.closing_line
      when 'carry' then s.carry_line
      when 'specific' then s.goal_specific
      when 'vague' then s.goal_vague
      when 'big' then s.goal_big
      when 'splitting' then s.goal_splitting
      else s.path
    end
  into companion, story, current_body
  from public.stories s
  join public.companions c on c.id = s.companion_id
  where c.key_code = parts[1] and s.id = parts[2];
  if story is null then
    raise exception 'no content field %', field_key using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function private.resolve_content_field(text) from public, anon, authenticated;

-- As in 20261212000000, plus the three Companion fields and the four story fields.
create or replace function private.apply_content_field(
  companion text,
  story text,
  field_name text,
  period_number integer,
  field_body text
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if story is null then
    if field_name = 'name' then
      update public.companions set name = field_body, updated_at = now() where id = companion;
    elsif field_name = 'tags' then
      update public.companions set tags = field_body, updated_at = now() where id = companion;
    elsif field_name = 'who' then
      update public.companions set who = field_body, updated_at = now() where id = companion;
    elsif field_name = 'not_sure' then
      update public.companions set goal_not_sure = field_body, updated_at = now() where id = companion;
    elsif field_name = 'split_question' then
      update public.companions set goal_split_question = field_body, updated_at = now() where id = companion;
    elsif field_name = 'plan_intro' then
      update public.companions set goal_plan_intro = field_body, updated_at = now() where id = companion;
    elsif field_name = 'period' then
      -- A period name renames every story of that period.
      update public.stories set period = field_body, updated_at = now()
      where id in (
        select p.story_id from private.story_periods(companion) p
        where p.period_number = apply_content_field.period_number
      );
    end if;
    return;
  end if;
  if field_name = 'title' then
    update public.stories set title = field_body, updated_at = now() where id = story;
  elsif field_name = 'period' then
    update public.stories set period = field_body, updated_at = now() where id = story;
  elsif field_name = 'goal' then
    update public.stories set goal_short = field_body, updated_at = now() where id = story;
  elsif field_name = 'who' then
    update public.stories set who = field_body, updated_at = now() where id = story;
  elsif field_name = 'opening' then
    update public.stories set opening = field_body, updated_at = now() where id = story;
  elsif field_name = 'path' then
    update public.stories set path = field_body, updated_at = now() where id = story;
  elsif field_name = 'closing' then
    update public.stories set closing_line = field_body, updated_at = now() where id = story;
  elsif field_name = 'carry' then
    update public.stories set carry_line = field_body, updated_at = now() where id = story;
  elsif field_name = 'specific' then
    update public.stories set goal_specific = field_body, updated_at = now() where id = story;
  elsif field_name = 'vague' then
    update public.stories set goal_vague = field_body, updated_at = now() where id = story;
  elsif field_name = 'big' then
    update public.stories set goal_big = field_body, updated_at = now() where id = story;
  elsif field_name = 'splitting' then
    update public.stories set goal_splitting = field_body, updated_at = now() where id = story;
  end if;
end;
$$;

revoke all on function private.apply_content_field(text, text, text, integer, text) from public, anon, authenticated;

-- As in 20261214000000, plus each Companion's three published goal-dialogue lines and each
-- story's four published pools ('' when none is published; a pool holds one line per text line).
create or replace function public.get_story_content(reader_key text)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'companions', coalesce((
      select json_agg(json_build_object(
        'id', c.id, 'position', c.position, 'name', c.name, 'short_name', c.short_name,
        'tags', c.tags, 'line', c.line, 'portrait', c.portrait, 'enter_href', c.enter_href,
        'goal_not_sure', c.goal_not_sure, 'goal_split_question', c.goal_split_question,
        'goal_plan_intro', c.goal_plan_intro
      ) order by c.position)
      from public.companions c
    ), '[]'::json),
    'stories', coalesce((
      select json_agg(json_build_object(
        'id', s.id, 'companion_id', s.companion_id, 'sequence', s.sequence, 'title', s.title,
        'period', s.period, 'goal_short', s.goal_short, 'who', s.who, 'opening', s.opening,
        'closing_line', s.closing_line, 'carry_line', s.carry_line,
        'goal_specific', s.goal_specific, 'goal_vague', s.goal_vague, 'goal_big', s.goal_big,
        'goal_splitting', s.goal_splitting,
        'inputs', json_build_object(
          'goal', i.goal, 'facts', i.facts, 'forbidden_terms', i.forbidden_terms,
          'key_moments', i.key_moments, 'stage_zero', i.stage_zero
        )
      ) order by c.position, s.sequence)
      from public.stories s
      join public.companions c on c.id = s.companion_id
      -- A story without its inputs row yet is left out, so the other stories still load.
      join public.story_inputs i on i.story_id = s.id
    ), '[]'::json)
  )
  where exists (
    select 1
    from private.content_reader r
    where r.token_sha256 = encode(sha256(convert_to(reader_key, 'UTF8')), 'hex')
  );
$$;

revoke all on function public.get_story_content(text) from public;
grant execute on function public.get_story_content(text) to anon, authenticated;
