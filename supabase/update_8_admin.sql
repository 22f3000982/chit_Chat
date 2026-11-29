-- ============================================================
-- update 8: hidden admin role + one-click "clear all chats"
-- Paste this whole file into Supabase -> SQL Editor -> Run.
-- Safe to run again.
--
-- What this does:
--  - Adds an `admins` table with exactly one row: Axon's user id.
--  - Row Level Security on it only lets a logged-in user see
--    THEIR OWN row. Axon's row simply doesn't exist for Bot's
--    account, so there is nothing for her client to ever read,
--    list, or notice — not even that the table has a row at all.
--  - Adds a Postgres function `admin_clear_chats()` that redoes
--    exactly what update_7_keep_counts.sql + delete_all_messages.sql
--    do by hand (archive the counts, then wipe every message),
--    but only for whoever is actually in the `admins` table.
--    Calling it as Bot raises an error and does nothing — the
--    check happens on the server, not just by hiding a button.
-- ============================================================

create table if not exists public.admins (
  id uuid primary key references public.profiles(id) on delete cascade
);

alter table public.admins enable row level security;

-- a user can only ever see their OWN row (or nothing, if they aren't one)
drop policy if exists "see only self" on public.admins;
create policy "see only self" on public.admins
  for select to authenticated using (id = auth.uid());

-- nobody can insert/update/delete this table from the app; only
-- you, from the SQL editor (or service role), can grant/revoke admin.
revoke insert, update, delete on public.admins from authenticated, anon;

-- make Axon the admin (safe to re-run)
insert into public.admins (id)
select id from public.profiles where name = 'Axon'
on conflict (id) do nothing;

-- ---------- one-click "clear all chats", admin-only ----------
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

  -- 1) fold the counts into the permanent archive (same as update_7 logic)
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

  -- 2) delete every message (stars on them go too)
  delete from public.messages;

  return query
    select (select count(*) from public.messages),
           p1.name, p2.name, arc.total
    from public.chat_stats_archive arc
    join public.profiles p1 on p1.id = arc.sender_id
    join public.profiles p2 on p2.id = arc.receiver_id;
end $$;

-- any logged-in user may CALL the function; the check inside it
-- (not the grant) is what actually stops non-admins.
grant execute on function public.admin_clear_chats() to authenticated;
