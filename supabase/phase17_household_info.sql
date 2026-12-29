-- =====================================================================
-- Phase 17：家庭重要資訊（家電保固、常用聯絡人、重要日期）
-- 家庭共同：兩個人都看得到、都可以改；別人家看不到。
-- 不放證件號碼、密碼這類敏感資料。
-- 需要先執行 phase1.sql。可重複執行。
-- =====================================================================

create table if not exists public.household_info (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind         text not null check (kind in ('appliance','contact','date')),
  title        text not null check (char_length(btrim(title)) between 1 and 80),
  model        text check (model is null or char_length(model) <= 80),
  store        text check (store is null or char_length(store) <= 80),
  phone        text check (phone is null or char_length(phone) <= 40),
  start_date   date,
  end_date     date,
  notes        text check (notes is null or char_length(notes) <= 500),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint household_info_dates check (start_date is null or end_date is null or end_date >= start_date),
  constraint household_info_date_needed check (kind <> 'date' or end_date is not null)
);
create index if not exists household_info_household_idx on public.household_info (household_id, kind, end_date);

create or replace function public.guard_household_info()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id
       or new.household_id is distinct from old.household_id
       or new.kind is distinct from old.kind
       or new.created_at is distinct from old.created_at then
      raise exception 'owner_id, household_id, kind and created_at cannot be changed';
    end if;
    new.updated_at := now();
  end if;
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke execute on function public.guard_household_info() from public, anon, authenticated;

drop trigger if exists household_info_guard on public.household_info;
create trigger household_info_guard before insert or update on public.household_info
  for each row execute function public.guard_household_info();

alter table public.household_info enable row level security;

drop policy if exists household_info_select on public.household_info;
create policy household_info_select on public.household_info for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists household_info_insert on public.household_info;
create policy household_info_insert on public.household_info for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists household_info_update on public.household_info;
create policy household_info_update on public.household_info for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));
drop policy if exists household_info_delete on public.household_info;
create policy household_info_delete on public.household_info for delete to authenticated
  using (public.is_household_member(household_id));

revoke all on public.household_info from public, anon, authenticated;
grant select, delete on public.household_info to authenticated;
grant insert (household_id, kind, title, model, store, phone, start_date, end_date, notes) on public.household_info to authenticated;
grant update (title, model, store, phone, start_date, end_date, notes) on public.household_info to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.household_info;
exception when duplicate_object then null; when undefined_object then null; end $$;

notify pgrst, 'reload schema';
