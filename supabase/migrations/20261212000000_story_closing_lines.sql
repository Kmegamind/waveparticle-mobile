-- A made-ahead closing line and carry line per story (#527, CLOSING-AHEAD, PUBLISH-FIRST,
-- docs/decisions/0043). Run after 20261211000000_story_switch_stage_zero.sql.
--
-- 1. stories.closing_line and stories.carry_line: the published text of each line, empty until an
--    admin publishes one. The draft import (scripts/content/import-drafts.mjs --closing-lines)
--    stores the story pipeline's lines as drafts only.
-- 2. content_fields takes two more story fields, <code>.<story>.closing and <code>.<story>.carry,
--    with the same Save draft, Publish, Roll back and Publish history as the other story fields
--    (20261124000000). Publish copies the text into the column above.
-- 3. get_story_content also returns closing_line, so END shows the published closing line instead
--    of writing one live. The carry line is not returned: where it is shown is not decided yet
--    (STORY-LINES-LATER). The export (export_story_content) returns neither, so no line reaches
--    the repository's files.
-- It can be applied before or after the app's deploy. Until it is, END writes the line live as
-- before, the admin reads the stories without the two columns (the story page says the two lines
-- are not available; the server logs closing_lines_read_failed), and the closing-lines import
-- stops before any write. Editing and importing the lines need it.
--
-- Dry run (before applying, in the SQL editor; expected: one row, f, f, 0):
--   select
--     exists (select 1 from information_schema.columns
--       where table_schema = 'public' and table_name = 'stories' and column_name = 'closing_line') as closing_column,
--     exists (select 1 from information_schema.columns
--       where table_schema = 'public' and table_name = 'stories' and column_name = 'carry_line') as carry_column,
--     (select count(*) from public.content_fields where field in ('closing', 'carry')) as rows_of_the_new_fields;
--
-- Check (after applying; expected: t, t, then 0, then t):
--   select exists (select 1 from information_schema.columns
--     where table_schema = 'public' and table_name = 'stories' and column_name = 'closing_line');
--   select exists (select 1 from information_schema.columns
--     where table_schema = 'public' and table_name = 'stories' and column_name = 'carry_line');
--   select count(*) from public.stories where closing_line <> '' or carry_line <> '';
--   select pg_get_functiondef('public.get_story_content(text)'::regprocedure) like '%closing_line%';
--
-- Undo (in the SQL editor; END then writes every closing line live again, and the two fields'
-- versions and their Publish history rows are removed):
--   begin;
--   delete from public.publish_history where kind = 'story_field' and item_key ~ '\.(closing|carry)$';
--   delete from public.content_fields where field in ('closing', 'carry');
--   -- get_story_content as in 20261119000000, BEFORE the column goes (it is plain SQL, so a
--   -- dropped column would only fail later, at every story read):
--   create or replace function public.get_story_content(reader_key text)
--   returns json language sql stable security definer set search_path = '' as $$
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
--           'inputs', json_build_object(
--             'goal', i.goal, 'facts', i.facts, 'forbidden_terms', i.forbidden_terms,
--             'key_moments', i.key_moments, 'stage_zero', i.stage_zero
--           )
--         ) order by c.position, s.sequence)
--         from public.stories s
--         join public.companions c on c.id = s.companion_id
--         join public.story_inputs i on i.story_id = s.id
--       ), '[]'::json)
--     )
--     where exists (
--       select 1 from private.content_reader r
--       where r.token_sha256 = encode(sha256(convert_to(reader_key, 'UTF8')), 'hex')
--     );
--   $$;
--   -- private.resolve_content_field and private.apply_content_field as in 20261124000000, also
--   -- before the column goes (they name it, so every story field save would fail):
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
--     parts := regexp_match(field_key, '^([a-z]{2,8})\.([a-z0-9][a-z0-9-]*)\.(title|period|goal|who|opening|path)$');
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
--     end if;
--   end;
--   $$;
--
--   revoke all on function private.apply_content_field(text, text, text, integer, text) from public, anon, authenticated;
--   alter table public.content_fields
--     drop constraint content_fields_key_check,
--     add constraint content_fields_key_check check (
--       key ~ '^(chr\.[a-z]{2,8}\.(name|tags|who|period\.[1-9][0-9]{0,2})|[a-z]{2,8}\.[a-z0-9][a-z0-9-]*\.(title|period|goal|who|opening|path))$'),
--     drop constraint content_fields_field_check,
--     add constraint content_fields_field_check check (
--       field in ('name', 'tags', 'who', 'period', 'title', 'goal', 'opening', 'path'));
--   alter table public.stories drop column closing_line, drop column carry_line;
--   commit;

alter table public.stories
  add column closing_line text not null default '',
  add column carry_line text not null default '';

alter table public.content_fields
  drop constraint content_fields_key_check,
  add constraint content_fields_key_check check (
    key ~ '^(chr\.[a-z]{2,8}\.(name|tags|who|period\.[1-9][0-9]{0,2})|[a-z]{2,8}\.[a-z0-9][a-z0-9-]*\.(title|period|goal|who|opening|path|closing|carry))$'
  ),
  drop constraint content_fields_field_check,
  add constraint content_fields_field_check check (
    field in ('name', 'tags', 'who', 'period', 'title', 'goal', 'opening', 'path', 'closing', 'carry')
  );

-- As in 20261124000000, plus the two new story fields.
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
  parts := regexp_match(field_key, '^chr\.([a-z]{2,8})\.(name|tags|who|period)(\.([1-9][0-9]{0,2}))?$');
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
      select case field_name when 'name' then c.name when 'tags' then c.tags else c.who end
      into current_body
      from public.companions c
      where c.id = companion;
    end if;
    return;
  end if;

  parts := regexp_match(field_key, '^([a-z]{2,8})\.([a-z0-9][a-z0-9-]*)\.(title|period|goal|who|opening|path|closing|carry)$');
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

-- As in 20261124000000, plus the two new story fields.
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
  end if;
end;
$$;

revoke all on function private.apply_content_field(text, text, text, integer, text) from public, anon, authenticated;

-- As in 20261119000000, plus each story's published closing line ('' when none is published).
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
        'tags', c.tags, 'line', c.line, 'portrait', c.portrait, 'enter_href', c.enter_href
      ) order by c.position)
      from public.companions c
    ), '[]'::json),
    'stories', coalesce((
      select json_agg(json_build_object(
        'id', s.id, 'companion_id', s.companion_id, 'sequence', s.sequence, 'title', s.title,
        'period', s.period, 'goal_short', s.goal_short, 'who', s.who, 'opening', s.opening,
        'closing_line', s.closing_line,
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
