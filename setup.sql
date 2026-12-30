-- Run once in Supabase: SQL Editor, New query, paste all of this, Run.
-- Running it again is safe and keeps everyone's data.

create table if not exists public.settings (
  one boolean primary key default true check (one),
  ai_per_person int not null default 10,
  ai_everyone int not null default 100,
  timezone text not null default 'America/New_York'
);
insert into public.settings default values on conflict do nothing;

-- Each person's fridge, plan and saved recipes. Only they can read or change them in the app.
create table if not exists public.private_docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('saved', 'kitchen')),
  id text not null check (length(id) <= 120),
  data jsonb not null check (octet_length(data::text) <= 200000),
  primary key (user_id, kind, id)
);

-- Shared recipes: one row per person, readable by everyone who is signed in.
create table if not exists public.community (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null check (octet_length(data::text) <= 600000)
);

-- How many AI requests each person has used per day.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (user_id, day)
);
-- Kept apart from accounts, so deleting an account does not reset the total for everyone.
create table if not exists public.ai_total (day date primary key, n int not null default 0);

alter table public.settings enable row level security;
alter table public.private_docs enable row level security;
alter table public.community enable row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_total enable row level security;

revoke all on public.settings, public.private_docs, public.community, public.ai_usage, public.ai_total from anon, authenticated;
grant select, insert, update, delete on public.private_docs, public.community to authenticated;

-- The first account ever created is the owner and can remove any shared recipe.
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.uid() = (select id from auth.users order by created_at, id limit 1), false)
$$;

drop policy if exists own_docs on public.private_docs;
create policy own_docs on public.private_docs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists read_all on public.community;
drop policy if exists add_own on public.community;
drop policy if exists change_own on public.community;
drop policy if exists remove_own on public.community;
create policy read_all on public.community for select to authenticated using (true);
create policy add_own on public.community for insert to authenticated with check (user_id = (select auth.uid()));
create policy change_own on public.community for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_owner()))
  with check (user_id = (select auth.uid()) or (select public.is_owner()));
create policy remove_own on public.community for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_owner()));

-- Counts one AI request, or refuses it when a daily limit is reached.
create or replace function public.use_ai(cost int default 1) returns json
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s public.settings; d date; mine int; everyone int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  cost := greatest(1, least(coalesce(cost, 1), 3));
  select * into s from public.settings;
  d := (now() at time zone s.timezone)::date;
  insert into public.ai_total values (d, 0) on conflict do nothing;
  select n into everyone from public.ai_total where day = d for update;
  insert into public.ai_usage values (me, d, 0) on conflict do nothing;
  select n into mine from public.ai_usage where user_id = me and day = d for update;
  if mine + cost > s.ai_per_person then return json_build_object('ok', false, 'why', 'person', 'left', greatest(0, s.ai_per_person - mine)); end if;
  if everyone + cost > s.ai_everyone then return json_build_object('ok', false, 'why', 'everyone', 'left', 0); end if;
  update public.ai_usage set n = n + cost where user_id = me and day = d;
  update public.ai_total set n = n + cost where day = d;
  return json_build_object('ok', true, 'left', s.ai_per_person - mine - cost);
end $$;

create or replace function public.ai_left() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('per_day', s.ai_per_person, 'left', greatest(0, least(
    s.ai_per_person - coalesce((select n from public.ai_usage where user_id = auth.uid() and day = (now() at time zone s.timezone)::date), 0),
    s.ai_everyone - coalesce((select n from public.ai_total where day = (now() at time zone s.timezone)::date), 0))))
  from public.settings s
$$;

-- Lets a person delete their own account and everything stored under it.
create or replace function public.delete_me() returns void
language sql security definer set search_path = '' as $$ delete from auth.users where id = auth.uid() $$;

revoke execute on function public.is_owner(), public.use_ai(int), public.ai_left(), public.delete_me() from public, anon;
grant execute on function public.is_owner(), public.use_ai(int), public.ai_left(), public.delete_me() to authenticated;

-- After this, run upgrade-friends.sql the same way for pictures, activity and friends.
-- Then run upgrade-admin.sql, upgrade-feedback.sql, upgrade-community.sql and upgrade-ai-limits.sql.
