-- ============================================================
-- merged: message-count archive + stats function (update_7)
--          + hidden admin role + one-click "clear all chats" (update_8)
-- Paste this whole thing into Supabase -> SQL Editor -> Run (once).
--
-- Note: this runs the one-time "archive the counts, then delete every
-- current message" step as part of setup (same as update_7 did on its
-- own) — so any messages that exist right now get wiped the moment you
-- run this (counts are preserved first). If you already ran
-- update_7_keep_counts.sql separately, you only need the "admin" half
-- below (update_8_admin.sql) — running this again is still safe, it
-- just re-archives nothing new and re-deletes an already-empty table.
-- ============================================================

-- ---------- archive table + stats RPC (update_7) ----------
create table if not exists public.chat_stats_archive (
  sender_id   uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  total       int not null default 0,
  photos      int not null default 0,
  videos      int not null default 0,
  voice       int not null default 0,
  stickers    int not null default 0,
  first_at    timestamptz,
  days        date[] not null default '{}',
  primary key (sender_id, receiver_id)
);
alter table public.chat_stats_archive enable row level security;
drop policy if exists "read own archive" on public.chat_stats_archive;
create policy "read own archive" on public.chat_stats_archive
  for select to authenticated using (auth.uid() in (sender_id, receiver_id));

create or replace function public.chat_stats(friend uuid)
returns json language sql stable security invoker set search_path = public as $$
  with live as (
    select * from public.messages
    where ((sender_id = auth.uid() and receiver_id = friend) or (sender_id = friend and receiver_id = auth.uid()))
      and coalesce(media_type, '') <> 'system'
      and not deleted_for_everyone
      and not (auth.uid() = any(deleted_for))
  ),
  arch as (
    select * from public.chat_stats_archive
    where (sender_id = auth.uid() and receiver_id = friend) or (sender_id = friend and receiver_id = auth.uid())
  ),
  talked as (
    select (created_at at time zone 'Asia/Kolkata')::date as day from live
    union
    select unnest(days) from arch
  )
  select json_build_object(
    'total',    (select count(*) from live) + (select coalesce(sum(total), 0) from arch),
    'mine',     (select count(*) from live where sender_id = auth.uid()) + (select coalesce(sum(total), 0) from arch where sender_id = auth.uid()),
    'theirs',   (select count(*) from live where sender_id = friend) + (select coalesce(sum(total), 0) from arch where sender_id = friend),
    'photos',   (select count(*) from live where media_type = 'image') + (select coalesce(sum(photos), 0) from arch),
    'videos',   (select count(*) from live where media_type = 'video') + (select coalesce(sum(videos), 0) from arch),
    'voice',    (select count(*) from live where media_type = 'audio') + (select coalesce(sum(voice), 0) from arch),
    'stickers', (select count(*) from live where media_type = 'sticker') + (select coalesce(sum(stickers), 0) from arch),
    'first_at', least((select min(created_at) from live), (select min(first_at) from arch)),
    'days',     (select count(*) from talked)
  );
$$;
grant execute on function public.chat_stats(uuid) to authenticated;

-- one-time: fold current messages into the archive, then wipe them
begin;

insert into public.chat_stats_archive as a
  (sender_id, receiver_id, total, photos, videos, voice, stickers, first_at, days)
select
  sender_id, receiver_id,
  count(*),
  count(*) filter (where media_type = 'image'),
  count(*) filter (where media_type = 'video'),
  count(*) filter (where media_type = 'audio'),
  count(*) filter (where media_type = 'sticker'),
  min(created_at),
  array_agg(distinct (created_at at time zone 'Asia/Kolkata')::date)
from public.messages
where coalesce(media_type, '') <> 'system' and not deleted_for_everyone
group by sender_id, receiver_id
on conflict (sender_id, receiver_id) do update set
  total    = a.total + excluded.total,
  photos   = a.photos + excluded.photos,
  videos   = a.videos + excluded.videos,
  voice    = a.voice + excluded.voice,
  stickers = a.stickers + excluded.stickers,
  first_at = least(a.first_at, excluded.first_at),
  days     = array(select distinct d from unnest(a.days || excluded.days) as d order by d);

delete from public.messages;

commit;

-- ---------- hidden admin role + clear-chats button (update_8) ----------
create table if not exists public.admins (
  id uuid primary key references public.profiles(id) on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "see only self" on public.admins;
create policy "see only self" on public.admins
  for select to authenticated using (id = auth.uid());
revoke insert, update, delete on public.admins from authenticated, anon;

insert into public.admins (id)
select id from public.profiles where name = 'Axon'
on conflict (id) do nothing;

create or replace function public.admin_clear_chats()
returns table (messages_left bigint, sender text, receiver text, total int)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.admins a where a.id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  insert into public.chat_stats_archive as a
    (sender_id, receiver_id, total, photos, videos, voice, stickers, first_at, days)
  select
    m.sender_id, m.receiver_id,
    count(*),
    count(*) filter (where m.media_type = 'image'),
    count(*) filter (where m.media_type = 'video'),
    count(*) filter (where m.media_type = 'audio'),
    count(*) filter (where m.media_type = 'sticker'),
    min(m.created_at),
    array_agg(distinct (m.created_at at time zone 'Asia/Kolkata')::date)
  from public.messages m
  where coalesce(m.media_type, '') <> 'system' and not m.deleted_for_everyone
  group by m.sender_id, m.receiver_id
  on conflict (sender_id, receiver_id) do update set
    total    = a.total + excluded.total,
    photos   = a.photos + excluded.photos,
    videos   = a.videos + excluded.videos,
    voice    = a.voice + excluded.voice,
    stickers = a.stickers + excluded.stickers,
    first_at = least(a.first_at, excluded.first_at),
    days     = array(select distinct d from unnest(a.days || excluded.days) as d order by d);

  delete from public.messages;

  return query
    select (select count(*) from public.messages),
           p1.name, p2.name, arc.total
    from public.chat_stats_archive arc
    join public.profiles p1 on p1.id = arc.sender_id
    join public.profiles p2 on p2.id = arc.receiver_id;
end $$;
grant execute on function public.admin_clear_chats() to authenticated;

-- final check
select (select count(*) from public.messages) as messages_left,
       p1.name as sender, p2.name as receiver, a.total
from public.chat_stats_archive a
join public.profiles p1 on p1.id = a.sender_id
join public.profiles p2 on p2.id = a.receiver_id;
