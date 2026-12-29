-- Admin tab: lets the owner see who signed up and what they did.
-- Run once in Supabase, after upgrade-friends.sql: SQL Editor, New query, paste all of this, Run. Running it again is safe.

-- Pins the owner to one account. Before this, the owner was whoever had the oldest account,
-- so deleting that account would have handed the role to the next person.
alter table public.settings add column if not exists owner uuid references auth.users on delete set null;
update public.settings set owner = (select id from auth.users order by created_at, id limit 1) where owner is null;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.uid() = (select owner from public.settings), false)
$$;

create or replace function public.admin_users() returns table
  (id uuid, name text, email text, avatar text, joined timestamptz, last_seen timestamptz, saved bigint, loved bigint, cooked bigint, shared bigint, friends bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return query
    select u.id, coalesce(p.name, '')::text, u.email::text, p.avatar, u.created_at, greatest(u.last_sign_in_at, a.latest),
      (select count(*) from public.private_docs d where d.user_id = u.id and d.kind = 'saved'),
      coalesce(a.loved, 0), coalesce(a.cooked, 0), coalesce(a.shared, 0),
      (select count(*) from public.friendships f where f.state = 'friends' and u.id in (f.a, f.b))
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join (select x.user_id, max(x.at) as latest, count(*) filter (where x.kind = 'loved') as loved, count(*) filter (where x.kind = 'cooked') as cooked, count(*) filter (where x.kind = 'shared') as shared
      from public.activity x group by x.user_id) a on a.user_id = u.id
    order by u.created_at desc limit 500;
end $$;

create or replace function public.admin_activity(who uuid default null) returns table (user_id uuid, name text, kind text, title text, ref text, at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return query
    select a.user_id, coalesce(p.name, u.email, '')::text, a.kind, a.title, a.ref, a.at
    from public.activity a join auth.users u on u.id = a.user_id left join public.profiles p on p.user_id = a.user_id
    where who is null or a.user_id = who order by a.id desc limit 60;
end $$;

revoke execute on function public.admin_users(), public.admin_activity(uuid) from public, anon;
grant execute on function public.admin_users(), public.admin_activity(uuid) to authenticated;
notify pgrst, 'reload schema';

-- Check that this shows your own email. If it does not, see the note in SETUP.md.
select u.email as admin_account from public.settings s join auth.users u on u.id = s.owner;
