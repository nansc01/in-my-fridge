-- Monthly limits for the two AI features that cost real money: fridge photo scans and price checks.
-- Run once in Supabase: SQL Editor, New query, paste all of this, Run. Running it again is safe.
-- To change a limit later: update settings set photos_per_month = 15, prices_per_month = 8;

alter table public.settings add column if not exists photos_per_month int not null default 15;
alter table public.settings add column if not exists prices_per_month int not null default 8;

create table if not exists public.ai_month (
  user_id uuid not null references auth.users on delete cascade,
  month date not null,
  photos int not null default 0,
  prices int not null default 0,
  primary key (user_id, month)
);
alter table public.ai_month enable row level security;
revoke all on public.ai_month from anon, authenticated;

-- Counts one AI request, or refuses it when a daily or monthly limit is reached. Kind is text, photo or price.
drop function if exists public.use_ai(int);
create or replace function public.use_ai(cost int default 1, kind text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s public.settings; d date; m date; mine int; everyone int; u public.ai_month;
begin
  if me is null then raise exception 'Sign in first'; end if;
  cost := greatest(1, least(coalesce(cost, 1), 3));
  if kind is null or kind not in ('text', 'photo', 'price') then kind := case when cost = 3 then 'price' else 'text' end; end if;
  select * into s from public.settings;
  d := (now() at time zone s.timezone)::date; m := date_trunc('month', d)::date;
  insert into public.ai_total values (d, 0) on conflict do nothing;
  select n into everyone from public.ai_total where day = d for update;
  insert into public.ai_usage values (me, d, 0) on conflict do nothing;
  select n into mine from public.ai_usage where user_id = me and day = d for update;
  insert into public.ai_month (user_id, month) values (me, m) on conflict do nothing;
  select * into u from public.ai_month where user_id = me and month = m for update;
  if kind = 'photo' and u.photos >= s.photos_per_month then return json_build_object('ok', false, 'why', 'photos', 'left', greatest(0, s.ai_per_person - mine), 'limit', s.photos_per_month, 'again', (m + interval '1 month')::date); end if;
  if kind = 'price' and u.prices >= s.prices_per_month then return json_build_object('ok', false, 'why', 'prices', 'left', greatest(0, s.ai_per_person - mine), 'limit', s.prices_per_month, 'again', (m + interval '1 month')::date); end if;
  if mine + cost > s.ai_per_person then return json_build_object('ok', false, 'why', 'person', 'left', greatest(0, s.ai_per_person - mine)); end if;
  if everyone + cost > s.ai_everyone then return json_build_object('ok', false, 'why', 'everyone', 'left', 0); end if;
  update public.ai_usage set n = n + cost where user_id = me and day = d;
  update public.ai_total set n = n + cost where day = d;
  update public.ai_month set photos = photos + (kind = 'photo')::int, prices = prices + (kind = 'price')::int where user_id = me and month = m;
  return json_build_object('ok', true, 'left', s.ai_per_person - mine - cost, 'who', me, 'day', d);
end $$;

-- Gives a request back when the AI service fails. Only the server can call it, never the app.
create or replace function public.give_back_ai(who uuid, on_day date, cost int, kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_usage set n = greatest(0, n - cost) where user_id = who and day = on_day;
  update public.ai_total set n = greatest(0, n - cost) where day = on_day;
  update public.ai_month set photos = greatest(0, photos - (kind = 'photo')::int), prices = greatest(0, prices - (kind = 'price')::int)
    where user_id = who and month = date_trunc('month', on_day)::date;
end $$;

create or replace function public.ai_left() returns json
language sql stable security definer set search_path = '' as $$
  with x as (select s.*, (now() at time zone s.timezone)::date as d from public.settings s)
  select json_build_object('per_day', x.ai_per_person, 'left', greatest(0, least(
      x.ai_per_person - coalesce((select n from public.ai_usage where user_id = auth.uid() and day = x.d), 0),
      x.ai_everyone - coalesce((select n from public.ai_total where day = x.d), 0))),
    'photos', x.photos_per_month, 'photos_left', greatest(0, x.photos_per_month - coalesce(u.photos, 0)),
    'prices', x.prices_per_month, 'prices_left', greatest(0, x.prices_per_month - coalesce(u.prices, 0)))
  from x left join public.ai_month u on u.user_id = auth.uid() and u.month = date_trunc('month', x.d)::date
$$;

revoke execute on function public.use_ai(int, text), public.ai_left(), public.give_back_ai(uuid, date, int, text) from public, anon, authenticated;
grant execute on function public.use_ai(int, text), public.ai_left() to authenticated;
grant execute on function public.give_back_ai(uuid, date, int, text) to service_role;
notify pgrst, 'reload schema';

select photos_per_month, prices_per_month from public.settings;
