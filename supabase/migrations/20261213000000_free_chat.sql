-- The free chat with a Companion (#519, FREE-CHAT, docs/decisions/0044). Run after
-- 20261211000000_story_switch_stage_zero.sql (and after 20261212000000 when that number exists;
-- they touch different objects). It can be run again on a database that already has
-- it: the table and index are created only when missing, the policies are dropped and made again,
-- and the function is replaced with the same one.
--
-- 1. public.free_chat_messages: the saved free chat, one thread per account and Companion. A row
--    is one message: `sender` is 'you' (the person) or 'him' (the Companion), `body` its text.
--    `seq` gives the order (the person's message and his reply are written together, in one
--    insert, so they share created_at). Only a message that passed the safety layer and got his
--    checked reply is written, both rows together; a crisis message or a failed reply writes
--    nothing.
-- 2. Row level security: an account reads and adds only its own rows (user_id = auth.uid()). There
--    is no update or delete policy; anon has no access.
-- 3. public.delete_my_account() (20261114120000) also deletes the caller's free chat rows, before
--    the auth user, as it deletes every other table explicitly. The foreign key to auth.users
--    cascades too, so nothing depends on one of them alone.
--
-- Apply this before the owner publishes a `free_reply` version: until then the free chat is
-- hidden and nothing reads this table.
--
-- Dry run (before applying, in the SQL editor; expected: one row, f, t):
--   select
--     to_regclass('public.free_chat_messages') is not null as table_exists,
--     to_regprocedure('public.delete_my_account()') is not null as delete_exists;
--
-- Check (after applying; run one at a time; expected: t, then t, then 2, then t, then 0):
--   select to_regclass('public.free_chat_messages') is not null;
--   select relrowsecurity from pg_class where oid = 'public.free_chat_messages'::regclass;
--   select count(*) from pg_policies where schemaname = 'public' and tablename = 'free_chat_messages';
--   select prosrc like '%free_chat_messages%' from pg_proc where oid = 'public.delete_my_account()'::regprocedure;
--   select count(*) from public.free_chat_messages;
--
-- Undo (in the SQL editor, as one run; the free chat history is lost; first unpublish
-- free_reply so the entries are hidden again):
--   begin;
--   create or replace function public.delete_my_account()
--   returns void language plpgsql security definer set search_path = '' as $f$
--   declare uid uuid := auth.uid();
--   begin
--     if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
--     delete from public.session_lines where session_id in (select id from public.sessions where user_id = uid);
--     delete from public.session_steps where session_id in (select id from public.sessions where user_id = uid);
--     delete from public.sessions where user_id = uid;
--     delete from public.steps where goal_id in (select id from public.goals where user_id = uid);
--     delete from public.goals where user_id = uid;
--     delete from public.profiles where user_id = uid;
--     delete from auth.users where id = uid;
--   end; $f$;
--   drop table if exists public.free_chat_messages;
--   commit;

create table if not exists public.free_chat_messages (
  seq bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  companion_id text not null check (companion_id ~ '^[a-z][a-z0-9-]*$'),
  sender text not null check (sender in ('you', 'him')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists free_chat_messages_thread
  on public.free_chat_messages (user_id, companion_id, seq);

alter table public.free_chat_messages enable row level security;

revoke all on public.free_chat_messages from public, anon, authenticated;
grant select, insert on public.free_chat_messages to authenticated;

drop policy if exists free_chat_messages_read_own on public.free_chat_messages;
create policy free_chat_messages_read_own on public.free_chat_messages
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists free_chat_messages_add_own on public.free_chat_messages;
create policy free_chat_messages_add_own on public.free_chat_messages
  for insert to authenticated
  with check (user_id = auth.uid());

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- #519: the free chat history goes with the account.
  delete from public.free_chat_messages where user_id = uid;

  delete from public.session_lines
  where session_id in (select id from public.sessions where user_id = uid);

  delete from public.session_steps
  where session_id in (select id from public.sessions where user_id = uid);

  delete from public.sessions where user_id = uid;

  delete from public.steps
  where goal_id in (select id from public.goals where user_id = uid);

  delete from public.goals where user_id = uid;

  delete from public.profiles where user_id = uid;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
