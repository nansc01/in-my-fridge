-- Profile pictures, favourites, activity and friends.
-- Run once in Supabase: SQL Editor, New query, paste all of this, Run. Running it again is safe and keeps everyone's data.

-- Name and picture. Every signed-in member can see these.
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  name text not null default 'A home cook' check (length(name) between 1 and 40),
  avatar text check (avatar is null or (length(avatar) <= 90000 and avatar ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
  share_saved boolean not null default true
);

-- One row per pair. a is always the smaller id. asker is who sent the request.
create table if not exists public.friendships (
  a uuid not null references auth.users on delete cascade,
  b uuid not null references auth.users on delete cascade,
  asker uuid not null,
  state text not null default 'asked' check (state in ('asked', 'friends', 'declined')),
  hidden boolean not null default false,
  at timestamptz not null default now(),
  primary key (a, b), check (a < b)
);
create index if not exists friendships_b on public.friendships (b);

-- The secret part of each person's invite link.
create table if not exists public.invites (
  user_id uuid primary key references auth.users on delete cascade,
  code text not null unique
);

create table if not exists public.activity (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('shared', 'saved', 'loved', 'cooked', 'friend')),
  title text not null check (length(title) between 1 and 90),
  ref text not null default '' check (length(ref) <= 120),
  at timestamptz not null default now()
);
create index if not exists activity_user on public.activity (user_id, id desc);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.invites enable row level security;
alter table public.activity enable row level security;
revoke all on public.profiles, public.friendships, public.invites, public.activity from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, delete on public.activity to authenticated;
grant insert (kind, title, ref) on public.activity to authenticated;
-- Friendships and invites have no direct access at all. The functions below are the only way in.

-- True when this person accepted me as a friend and has sharing switched on.
create or replace function public.can_see(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f join public.profiles p on p.user_id = who
    where f.a = least(auth.uid(), who) and f.b = greatest(auth.uid(), who) and f.state = 'friends' and p.share_saved)
$$;

drop policy if exists see_profiles on public.profiles;
drop policy if exists add_profile on public.profiles;
drop policy if exists change_profile on public.profiles;
create policy see_profiles on public.profiles for select to authenticated using (true);
create policy add_profile on public.profiles for insert to authenticated with check (user_id = (select auth.uid()));
create policy change_profile on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists see_activity on public.activity;
drop policy if exists add_activity on public.activity;
drop policy if exists remove_activity on public.activity;
create policy see_activity on public.activity for select to authenticated using (user_id = (select auth.uid()) or (kind <> 'friend' and public.can_see(user_id)));
create policy add_activity on public.activity for insert to authenticated with check (user_id = (select auth.uid()));
create policy remove_activity on public.activity for delete to authenticated using (user_id = (select auth.uid()));

-- Friends can read saved recipes only. The fridge, diet, allergies and plans stay private.
drop policy if exists friends_read_saved on public.private_docs;
create policy friends_read_saved on public.private_docs for select to authenticated using (kind = 'saved' and public.can_see(user_id));

-- Keeps the last 200 things per person.
create or replace function public.trim_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.activity where user_id = new.user_id and id <= (select id from public.activity where user_id = new.user_id order by id desc offset 200 limit 1);
  return null;
end $$;
drop trigger if exists trim_activity on public.activity;
create trigger trim_activity after insert on public.activity for each row execute function public.trim_activity();

create or replace function public.my_invite(fresh boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if fresh then delete from public.invites where user_id = me; end if;
  insert into public.invites values (me, substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) on conflict (user_id) do nothing;
  select code into c from public.invites where user_id = me; return c;
end $$;

create or replace function public.who_invited(invite text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('id', p.user_id, 'name', p.name, 'avatar', p.avatar) from public.invites i join public.profiles p using (user_id)
  where i.code = invite and auth.uid() is not null
$$;

-- Sends a request, or accepts if the other person already asked me.
create or replace function public.ask_friend(who uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); f public.friendships;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if who is null or who = me or not exists (select 1 from public.profiles where user_id = who) then return 'none'; end if;
  select * into f from public.friendships where a = least(me, who) and b = greatest(me, who) for update;
  if found then
    if f.state = 'friends' then return 'friends'; end if;
    if f.asker = me then update public.friendships set hidden = false where a = f.a and b = f.b; return 'asked'; end if;
    update public.friendships set state = 'friends', hidden = false, at = now() where a = f.a and b = f.b; return 'friends';
  end if;
  if (select count(*) from public.friendships where asker = me and state <> 'friends') >= 50 then return 'limit'; end if;
  insert into public.friendships (a, b, asker) values (least(me, who), greatest(me, who), me) on conflict do nothing;
  return 'asked';
end $$;

-- Accepting needs a request that the other person sent. Declining is quiet: they are not told.
create or replace function public.answer_friend(who uuid, yes boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.friendships set state = case when yes then 'friends' else 'declined' end, at = now()
    where a = least(auth.uid(), who) and b = greatest(auth.uid(), who) and asker = who and state = 'asked';
  return found;
end $$;

-- Ends a friendship or cancels my request. A declined request is only hidden, so it cannot be sent over and over.
create or replace function public.remove_friend(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.friendships set hidden = true where a = least(auth.uid(), who) and b = greatest(auth.uid(), who) and asker = auth.uid() and state = 'declined';
  delete from public.friendships where a = least(auth.uid(), who) and b = greatest(auth.uid(), who) and (state = 'friends' or state = 'asked' and asker = auth.uid());
end $$;

create or replace function public.my_friends() returns table (id uuid, name text, avatar text, state text, shares boolean, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.name, p.avatar, case when f.state = 'friends' then 'friend' when f.asker = auth.uid() then 'sent' else 'asks' end, f.state = 'friends' and p.share_saved, f.at
  from public.friendships f join public.profiles p on p.user_id = case when f.a = auth.uid() then f.b else f.a end
  where auth.uid() in (f.a, f.b) and not (f.state = 'declined' and (f.asker <> auth.uid() or f.hidden)) order by f.at desc
$$;

revoke execute on function public.can_see(uuid), public.trim_activity(), public.my_invite(boolean), public.who_invited(text), public.ask_friend(uuid), public.answer_friend(uuid, boolean), public.remove_friend(uuid), public.my_friends() from public, anon;
grant execute on function public.can_see(uuid), public.my_invite(boolean), public.who_invited(text), public.ask_friend(uuid), public.answer_friend(uuid, boolean), public.remove_friend(uuid), public.my_friends() to authenticated;
notify pgrst, 'reload schema';
