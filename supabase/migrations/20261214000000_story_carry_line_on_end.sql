-- The published carry line on the end screen (#544, CARRY-ON-END 2026-11-29, which replaces
-- "stored only" of STORY-LINES-LATER). Run after 20261212000000_story_closing_lines.sql.
--
-- get_story_content also returns carry_line, each story's published carry line ('' when none is
-- published), so END shows it under the published closing line. Nothing else changes: no table,
-- no column, no other function. export_story_content still returns neither line.
-- It can be applied before or after the app's deploy. Until it is, the app reads no carry line:
-- END shows the published closing line alone, as before, with no error and no model call.
--
-- Dry run (before applying, in the SQL editor; expected: one row, t, f):
--   select
--     pg_get_functiondef('public.get_story_content(text)'::regprocedure) like '%closing_line%' as closing_returned,
--     pg_get_functiondef('public.get_story_content(text)'::regprocedure) like '%carry_line%' as carry_returned;
--
-- Check (after applying; expected: t, then the number of stories with a published carry line,
-- then t):
--   select pg_get_functiondef('public.get_story_content(text)'::regprocedure) like '%''carry_line'', s.carry_line%';
--   select count(*) from public.stories where carry_line <> '';
--   select has_function_privilege('anon', 'public.get_story_content(text)', 'execute');
--
-- Undo (in the SQL editor; END then shows the published closing line alone again; get_story_content
-- as in 20261212000000):
--   begin;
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
--           'closing_line', s.closing_line,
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
--   revoke all on function public.get_story_content(text) from public;
--   grant execute on function public.get_story_content(text) to anon, authenticated;
--   commit;

-- As in 20261212000000, plus each story's published carry line ('' when none is published).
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
        'closing_line', s.closing_line, 'carry_line', s.carry_line,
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
