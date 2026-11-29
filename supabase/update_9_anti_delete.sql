-- ============================================================
-- update 9: "sns.pop" — transparent anti-delete mode
-- Paste this whole file into Supabase -> SQL Editor -> Run.
-- Safe to run again.
--
-- What this does:
--  - Adds one shared on/off switch (`app_settings`), readable by
--    BOTH of you — nothing hidden here. When it's ON, a message
--    that either of you "deletes for everyone" is NOT wiped out:
--    it stays exactly as it was, for both accounts equally, with
--    a small "deleted by <name>" label on it. When it's OFF,
--    delete-for-everyone works exactly like WhatsApp (blanked out
--    for both).
--  - Only the admin account can flip the switch (checked on the
--    server, via the existing `admins` table from update_8).
--    Flipping it is visible to both of you the instant it changes
--    — it's a shared mode, not a secret one.
-- ============================================================

create table if not exists public.app_settings (
  key   text primary key,
  value boolean not null default false
);

alter table public.app_settings enable row level security;

-- both of you can read every setting — this is a shared, visible switch
drop policy if exists "read settings" on public.app_settings;
create policy "read settings" on public.app_settings
  for select to authenticated using (true);

-- nobody writes this table directly from the app; only the
-- set_anti_delete() function below, which checks admin status first
revoke insert, update, delete on public.app_settings from authenticated, anon;

insert into public.app_settings (key, value)
values ('anti_delete_shadow', false)
on conflict (key) do nothing;

-- enable realtime so both accounts see a flip the instant it happens
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_settings'
  ) then
    alter publication supabase_realtime add table public.app_settings;
  end if;
end $$;

create or replace function public.set_anti_delete(on_ boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.admins a where a.id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  insert into public.app_settings (key, value) values ('anti_delete_shadow', on_)
  on conflict (key) do update set value = excluded.value;

  return on_;
end $$;

grant execute on function public.set_anti_delete(boolean) to authenticated;
