-- Contact tab: people send ideas and problems, and the owner reads and answers them in the Admin tab.
-- Run once in Supabase, after upgrade-friends.sql: SQL Editor, New query, paste all of this, Run. Running it again is safe.

create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('idea', 'problem', 'other')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  at timestamptz not null default now(),
  reply text check (char_length(reply) <= 2000),
  replied_at timestamptz,
  done boolean not null default false
);
create index if not exists feedback_user on public.feedback (user_id, id desc);
alter table public.feedback enable row level security;

-- People can write a message and read their own. Nobody else's, and they cannot fill in the reply.
revoke all on public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;
grant insert (kind, body) on public.feedback to authenticated;
drop policy if exists read_own on public.feedback;
create policy read_own on public.feedback for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists send_own on public.feedback;
create policy send_own on public.feedback for insert to authenticated with check (user_id = (select auth.uid()));

-- Ten messages a day per person keeps the inbox usable.
create or replace function public.feedback_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if (select count(*) from public.feedback f where f.user_id = new.user_id and f.at > now() - interval '1 day') >= 10 then
    raise exception 'Too many messages today' using errcode = 'P0429';
  end if;
  return new;
end $$;
drop trigger if exists feedback_limit on public.feedback;
create trigger feedback_limit before insert on public.feedback for each row execute function public.feedback_limit();

create or replace function public.admin_feedback() returns table
  (id bigint, user_id uuid, name text, email text, kind text, body text, at timestamptz, reply text, replied_at timestamptz, done boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can see this' using errcode = '42501'; end if;
  return query
    select f.id, f.user_id, coalesce(p.name, '')::text, u.email::text, f.kind, f.body, f.at, f.reply, f.replied_at, f.done
    from public.feedback f join auth.users u on u.id = f.user_id left join public.profiles p on p.user_id = f.user_id
    order by f.done, f.id desc limit 200;
end $$;

create or replace function public.answer_feedback(msg bigint, answer text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can do this' using errcode = '42501'; end if;
  update public.feedback f set done = true,
    reply = coalesce(nullif(btrim(answer), ''), f.reply),
    replied_at = case when nullif(btrim(answer), '') is null then f.replied_at else now() end
  where f.id = msg;
end $$;

revoke execute on function public.feedback_limit(), public.admin_feedback(), public.answer_feedback(bigint, text) from public, anon, authenticated;
grant execute on function public.admin_feedback(), public.answer_feedback(bigint, text) to authenticated;
notify pgrst, 'reload schema';

select 'Contact is switched on' as result;
