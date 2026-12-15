-- =====================================================================
-- Phase 11：首頁合照與經文
-- - household_home：每個家庭一筆，兩個人看到的一樣、都可以改
-- - 照片在手機上先縮小成 JPEG 再存（直接存在這筆資料裡，離線時也看得到）
-- 可重複執行。
-- =====================================================================

create table if not exists public.household_home (
  household_id uuid primary key references public.households(id) on delete cascade,
  photo        text check (photo is null or (photo like 'data:image/jpeg;base64,%' and char_length(photo) <= 450000)),
  photo_focus  text not null default 'center' check (photo_focus in ('top','center','bottom')),
  layout       text not null default 'split' check (layout in ('split','overlay')),
  verse_text   text not null default '愛是永恆的' check (char_length(btrim(verse_text)) between 1 and 120),
  verse_ref    text check (verse_ref is null or char_length(verse_ref) <= 40),
  updated_by   uuid references auth.users(id) on delete set null,
  updated_at   timestamptz not null default now()
);

create or replace function public.guard_household_home()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.household_id is distinct from old.household_id then
    raise exception 'household_id cannot be changed';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists household_home_guard on public.household_home;
create trigger household_home_guard before insert or update on public.household_home
  for each row execute function public.guard_household_home();

alter table public.household_home enable row level security;

drop policy if exists household_home_select on public.household_home;
create policy household_home_select on public.household_home for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists household_home_insert on public.household_home;
create policy household_home_insert on public.household_home for insert to authenticated
  with check (public.is_household_member(household_id));
drop policy if exists household_home_update on public.household_home;
create policy household_home_update on public.household_home for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

revoke all on public.household_home from anon, authenticated;
grant select on public.household_home to authenticated;
grant insert (household_id, photo, photo_focus, layout, verse_text, verse_ref) on public.household_home to authenticated;
grant update (photo, photo_focus, layout, verse_text, verse_ref) on public.household_home to authenticated;

revoke execute on function public.guard_household_home() from public, anon, authenticated;

-- 動態：對方換了照片或經文時，小鈴鐺和通知會提醒（有執行 phase9 才會掛上）
do $$
begin
  if to_regprocedure('public.log_activity()') is not null then
    drop trigger if exists household_home_activity on public.household_home;
    create trigger household_home_activity after insert or update on public.household_home
      for each row execute function public.log_activity('home');
  end if;
end;
$$;

do $$ begin
  alter publication supabase_realtime add table public.household_home;
exception when duplicate_object or undefined_object then null;
end $$;
