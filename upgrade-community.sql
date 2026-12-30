-- Community: cooking photos, likes, comments and reports.
-- Run once in Supabase, after upgrade-friends.sql and upgrade-admin.sql: SQL Editor, New query, paste all of this, Run. Running it again is safe.

create table if not exists public.dishes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null default '' check (char_length(body) <= 600),
  ref text not null default '' check (char_length(ref) <= 120),
  at timestamptz not null default now()
);
create index if not exists dishes_user on public.dishes (user_id, id desc);
-- Kept apart so the list of posts loads without the pictures.
create table if not exists public.dish_photos (
  dish bigint primary key references public.dishes on delete cascade,
  data text not null check (length(data) <= 420000 and data ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')
);
-- A target is one post (p:12) or one shared recipe (r:person:recipe). owner is whose post it is.
create table if not exists public.likes (
  user_id uuid not null references auth.users on delete cascade,
  target text not null,
  owner uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (target, user_id)
);
create index if not exists likes_owner on public.likes (owner, at desc);
create index if not exists likes_user on public.likes (user_id);
create table if not exists public.comments (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  target text not null,
  owner uuid not null references auth.users on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  at timestamptz not null default now()
);
create index if not exists comments_target on public.comments (target, id);
create index if not exists comments_owner on public.comments (owner, at desc);
create index if not exists comments_user on public.comments (user_id, at desc);
create table if not exists public.reports (
  user_id uuid not null references auth.users on delete cascade,
  target text not null,
  at timestamptz not null default now(),
  primary key (target, user_id)
);

-- No direct access at all. The functions below are the only way in.
alter table public.dishes enable row level security;
alter table public.dish_photos enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;
revoke all on public.dishes, public.dish_photos, public.likes, public.comments, public.reports from anon, authenticated;

-- Whose post or recipe this is, or nothing if it is gone.
create or replace function public.target_owner(t text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare u uuid;
begin
  if t ~ '^p:[0-9]{1,15}$' then select d.user_id into u from public.dishes d where d.id = substr(t, 3)::bigint; return u; end if;
  if t ~ '^r:[0-9a-f-]{36}:.{1,60}$' then
    u := substr(t, 3, 36)::uuid;
    if exists (select 1 from public.community c, jsonb_array_elements((c.data->>'json')::jsonb) e where c.user_id = u and e->>'cid' = substr(t, 40)) then return u; end if;
  end if;
  return null;
exception when others then return null;
end $$;

create or replace function public.post_dish(title text, body text, ref text, photo text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n bigint;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('dish' || me::text));
  if (select count(*) from public.dishes d where d.user_id = me and d.at > now() - interval '1 day') >= 10 then raise exception 'Too many posts today' using errcode = 'P0429'; end if;
  insert into public.dishes (user_id, title, body, ref) values (me, btrim(post_dish.title), btrim(coalesce(post_dish.body, '')), coalesce(post_dish.ref, '')) returning id into n;
  insert into public.dish_photos values (n, photo);
  return n;
end $$;

create or replace function public.dish_feed(before bigint default null, who uuid default null, one bigint default null) returns table
  (id bigint, user_id uuid, name text, title text, body text, ref text, at timestamptz, likes bigint, liked boolean, comments bigint)
language sql stable security definer set search_path = '' as $$
  select d.id, d.user_id, coalesce(p.name, 'A home cook'), d.title, d.body, d.ref, d.at,
    (select count(*) from public.likes l where l.target = 'p:' || d.id),
    exists (select 1 from public.likes l where l.target = 'p:' || d.id and l.user_id = auth.uid()),
    (select count(*) from public.comments c where c.target = 'p:' || d.id)
  from public.dishes d left join public.profiles p on p.user_id = d.user_id
  where (before is null or d.id < before) and (who is null or d.user_id = who) and (one is null or d.id = one)
  order by d.id desc limit 10
$$;

create or replace function public.dish_photo(dish bigint) returns text
language sql stable security definer set search_path = '' as $$ select p.data from public.dish_photos p where p.dish = dish_photo.dish $$;

-- Counts for shared recipes.
create or replace function public.tallies(targets text[]) returns table (target text, likes bigint, liked boolean, comments bigint)
language sql stable security definer set search_path = '' as $$
  select t, (select count(*) from public.likes l where l.target = t), exists (select 1 from public.likes l where l.target = t and l.user_id = auth.uid()),
    (select count(*) from public.comments c where c.target = t)
  from (select distinct unnest(targets[1:500]) t) x
$$;

create or replace function public.set_like(target text, liked boolean) returns bigint
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); o uuid := public.target_owner(target);
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if o is null then raise exception 'This post is gone' using errcode = 'P0404'; end if;
  if liked then insert into public.likes (user_id, target, owner) values (me, set_like.target, o) on conflict do nothing;
  else delete from public.likes l where l.user_id = me and l.target = set_like.target; end if;
  return (select count(*) from public.likes l where l.target = set_like.target);
end $$;

create or replace function public.dish_comments(target text) returns table (id bigint, user_id uuid, name text, body text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from (select c.id, c.user_id, coalesce(p.name, 'A home cook'), c.body, c.at
    from public.comments c left join public.profiles p on p.user_id = c.user_id
    where c.target = dish_comments.target order by c.id desc limit 200) x order by 1
$$;

create or replace function public.add_comment(target text, body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); o uuid := public.target_owner(target); n bigint;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if o is null then raise exception 'This post is gone' using errcode = 'P0404'; end if;
  perform pg_advisory_xact_lock(hashtext('talk' || me::text));
  if (select count(*) from public.comments c where c.user_id = me and c.at > now() - interval '1 day') >= 60 then raise exception 'Too many comments today' using errcode = 'P0429'; end if;
  insert into public.comments (user_id, target, owner, body) values (me, add_comment.target, o, btrim(add_comment.body)) returning id into n;
  return n;
end $$;

-- People delete their own posts and comments, and comments on their own posts. The admin can delete anything.
create or replace function public.delete_dish(dish bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.dishes d where d.id = dish and (d.user_id = auth.uid() or public.is_owner());
  if not found then return false; end if;
  delete from public.reports r where r.target = 'p:' || dish or r.target in (select 'c:' || c.id from public.comments c where c.target = 'p:' || dish);
  delete from public.likes l where l.target = 'p:' || dish;
  delete from public.comments c where c.target = 'p:' || dish;
  return true;
end $$;
create or replace function public.delete_comment(comment bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.comments c where c.id = comment and (auth.uid() in (c.user_id, c.owner) or public.is_owner());
  if not found then return false; end if;
  delete from public.reports r where r.target = 'c:' || comment; return true;
end $$;

-- What other people did on my posts, and new comments where I commented, since I last looked.
create or replace function public.community_news(since timestamptz) returns table (kind text, target text, title text, name text, body text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.kind, x.target, coalesce(d.title, ''), coalesce(p.name, 'A home cook'), x.body, x.at from (
    select 'like' as kind, l.target, l.user_id, '' as body, l.at from public.likes l where l.owner = auth.uid() and l.user_id <> auth.uid() and l.at > since
    union all select 'comment', c.target, c.user_id, c.body, c.at from public.comments c where c.owner = auth.uid() and c.user_id <> auth.uid() and c.at > since
    union all select 'reply', c.target, c.user_id, c.body, c.at from public.comments c where c.owner <> auth.uid() and c.user_id <> auth.uid() and c.at > since
      and exists (select 1 from public.comments m where m.target = c.target and m.user_id = auth.uid() and m.id < c.id)
  ) x left join public.profiles p on p.user_id = x.user_id left join public.dishes d on x.target = 'p:' || d.id
  order by x.at desc limit 30
$$;

create or replace function public.report_post(target text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not (public.target_owner(target) is not null or target ~ '^c:[0-9]{1,15}$' and exists (select 1 from public.comments c where c.id = substr(report_post.target, 3)::bigint)) then return; end if;
  if (select count(*) from public.reports r where r.user_id = auth.uid() and r.at > now() - interval '1 day') >= 30 then raise exception 'Too many reports today' using errcode = 'P0429'; end if;
  insert into public.reports (user_id, target) values (auth.uid(), report_post.target) on conflict do nothing;
end $$;
create or replace function public.admin_reports() returns table (target text, times bigint, name text, body text, parent text, at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return query
    select r.target, count(*), max(coalesce(p.name, 'A home cook')), max(case when d.id is not null then d.title || case when d.body = '' then '' else ': ' || d.body end else c.body end), max(coalesce(c.target, r.target)), max(r.at)
    from public.reports r left join public.dishes d on r.target = 'p:' || d.id left join public.comments c on r.target = 'c:' || c.id
    left join public.profiles p on p.user_id = coalesce(d.user_id, c.user_id, public.target_owner(r.target))
    where d.id is not null or c.id is not null or public.target_owner(r.target) is not null
    group by r.target order by max(r.at) desc limit 100;
end $$;
create or replace function public.clear_report(target text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can do this' using errcode = '42501'; end if;
  delete from public.reports r where r.target = clear_report.target;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('target_owner', 'post_dish', 'dish_feed', 'dish_photo', 'tallies', 'set_like', 'dish_comments', 'add_comment', 'delete_dish', 'delete_comment', 'community_news', 'report_post', 'admin_reports', 'clear_report') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text not like '%target_owner%' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';

select 'Community is switched on' as result;
