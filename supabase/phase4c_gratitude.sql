-- =====================================================================
-- 鳴日之心 家庭小窩 · Phase 4c 感謝紀錄
-- 內容：感謝耶和華／感謝對方的事情
-- 前提：已經執行過 phase4_grow.sql
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- 原則：本人可以選「只有我」或「分享給對方」；分享後另一半只能看、不能改
-- =====================================================================

create table if not exists public.gratitude_entries (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  kind         text not null check (kind in ('jehovah','partner')),
  body         text not null check (char_length(body) between 1 and 500),
  entry_date   date not null,
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists gratitude_entries_household_idx on public.gratitude_entries (household_id, entry_date desc);

drop trigger if exists gratitude_entries_guard on public.gratitude_entries;
create trigger gratitude_entries_guard before insert or update on public.gratitude_entries
  for each row execute function public.guard_owned_row();

alter table public.gratitude_entries enable row level security;

drop policy if exists gratitude_entries_select on public.gratitude_entries;
create policy gratitude_entries_select on public.gratitude_entries for select to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists gratitude_entries_insert on public.gratitude_entries;
create policy gratitude_entries_insert on public.gratitude_entries for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists gratitude_entries_update on public.gratitude_entries;
create policy gratitude_entries_update on public.gratitude_entries for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists gratitude_entries_delete on public.gratitude_entries;
create policy gratitude_entries_delete on public.gratitude_entries for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.gratitude_entries from anon, authenticated;
grant select, delete on public.gratitude_entries to authenticated;
grant insert (household_id, visibility, kind, body, entry_date) on public.gratitude_entries to authenticated;
grant update (visibility, kind, body, entry_date) on public.gratitude_entries to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.gratitude_entries;
exception when duplicate_object then null; when undefined_object then null; end $$;
