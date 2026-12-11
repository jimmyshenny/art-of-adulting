-- =====================================================================
-- THE ART OF ADULTING · Phase 2b Home & Life
-- 內容：家庭任務的分類與重複、共同採買清單、筆記
-- 前提：已經執行過 phase1.sql、phase2a_finances.sql
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. household_tasks：加上分類與重複
-- ---------------------------------------------------------------------
do $$ begin
  create type public.task_repeat as enum ('none', 'weekly', 'biweekly', 'monthly', 'custom');
exception when duplicate_object then null; end $$;

alter table public.household_tasks
  add column if not exists category text
    check (category is null or category in ('cleaning','laundry','shopping','bills','repairs','administration','other')),
  add column if not exists repeat public.task_repeat not null default 'none',
  add column if not exists repeat_days integer
    check (repeat_days is null or repeat_days between 1 and 365),
  -- 這一筆是否已經產生過下一次（避免反覆勾選時重複產生）
  add column if not exists next_spawned boolean not null default false;

-- 重複任務完成時，自動建立下一次（保留原本的建立者、負責人與可見範圍）
create or replace function public.spawn_next_recurring_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base date;
  v_next date;
begin
  if new.is_done and not old.is_done and new.repeat <> 'none' and not new.next_spawned then
    v_base := coalesce(new.due_date, public.taipei_today());
    v_next := case new.repeat
      when 'weekly'   then v_base + 7
      when 'biweekly' then v_base + 14
      when 'monthly'  then (v_base + interval '1 month')::date
      else v_base + coalesce(new.repeat_days, 7)
    end;
    -- 如果已經拖很久，下一次從今天往後算
    if v_next < public.taipei_today() then
      v_next := public.taipei_today() + case new.repeat
        when 'weekly' then 7 when 'biweekly' then 14 when 'monthly' then 30
        else coalesce(new.repeat_days, 7) end;
    end if;

    insert into public.household_tasks
      (household_id, owner_id, visibility, title, notes, assignee_id, due_date,
       remind_on, priority, category, repeat, repeat_days, updated_by)
    values
      (new.household_id, new.owner_id, new.visibility, new.title, new.notes, new.assignee_id, v_next,
       case when new.remind_on is not null and new.due_date is not null
            then v_next - (new.due_date - new.remind_on) end,
       new.priority, new.category, new.repeat, new.repeat_days, auth.uid());

    update public.household_tasks set next_spawned = true where id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists household_tasks_spawn_next on public.household_tasks;
create trigger household_tasks_spawn_next
  after update of is_done on public.household_tasks
  for each row execute function public.spawn_next_recurring_task();

grant update (category, repeat, repeat_days) on public.household_tasks to authenticated;
-- 收回整張表的 insert，改成只開放上面的欄位（owner_id 由資料庫帶入）
revoke insert on public.household_tasks from authenticated;
grant insert (household_id, visibility, title, notes, assignee_id, due_date, remind_on, priority, is_done, category, repeat, repeat_days)
  on public.household_tasks to authenticated;

-- ---------------------------------------------------------------------
-- 2. shopping_items：共同採買清單（同一個家的成員都看得到）
-- ---------------------------------------------------------------------
create table if not exists public.shopping_items (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  category     text not null default 'groceries'
               check (category in ('groceries','household_supplies','personal_care','other')),
  quantity     text check (quantity is null or char_length(quantity) <= 20),
  notes        text check (notes is null or char_length(notes) <= 200),
  is_bought    boolean not null default false,
  bought_by    uuid references auth.users(id) on delete set null,
  bought_at    timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists shopping_items_household_idx
  on public.shopping_items (household_id, is_bought, created_at desc);

create or replace function public.guard_shopping_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id
       or new.household_id is distinct from old.household_id
       or new.created_at is distinct from old.created_at then
      raise exception 'owner_id, household_id and created_at cannot be changed';
    end if;
    new.updated_at := now();
  end if;
  if new.is_bought and (tg_op = 'INSERT' or not old.is_bought) then
    new.bought_by := auth.uid();
    new.bought_at := now();
  elsif not new.is_bought then
    new.bought_by := null;
    new.bought_at := null;
  else
    new.bought_by := old.bought_by;
    new.bought_at := old.bought_at;
  end if;
  return new;
end;
$$;

drop trigger if exists shopping_items_guard on public.shopping_items;
create trigger shopping_items_guard
  before insert or update on public.shopping_items
  for each row execute function public.guard_shopping_item();

alter table public.shopping_items enable row level security;

drop policy if exists shopping_items_select on public.shopping_items;
create policy shopping_items_select on public.shopping_items
  for select to authenticated using (public.is_household_member(household_id));

drop policy if exists shopping_items_insert on public.shopping_items;
create policy shopping_items_insert on public.shopping_items
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));

drop policy if exists shopping_items_update on public.shopping_items;
create policy shopping_items_update on public.shopping_items
  for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists shopping_items_delete on public.shopping_items;
create policy shopping_items_delete on public.shopping_items
  for delete to authenticated using (public.is_household_member(household_id));

-- ---------------------------------------------------------------------
-- 3. household_notes：個人筆記與共同筆記
-- ---------------------------------------------------------------------
create table if not exists public.household_notes (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  title        text not null check (char_length(title) between 1 and 80),
  body         text not null default '' check (char_length(body) <= 5000),
  category     text not null default 'other'
               check (category in ('discussion','plans','together','ideas','decisions','other')),
  pinned       boolean not null default false,
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists household_notes_household_idx
  on public.household_notes (household_id, pinned desc, updated_at desc);

drop trigger if exists household_notes_guard on public.household_notes;
create trigger household_notes_guard
  before insert or update on public.household_notes
  for each row execute function public.guard_owned_row();

alter table public.household_notes enable row level security;

drop policy if exists household_notes_select on public.household_notes;
create policy household_notes_select on public.household_notes
  for select to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists household_notes_insert on public.household_notes;
create policy household_notes_insert on public.household_notes
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));

drop policy if exists household_notes_update on public.household_notes;
create policy household_notes_update on public.household_notes
  for update to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id)
              and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists household_notes_delete on public.household_notes;
create policy household_notes_delete on public.household_notes
  for delete to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

-- ---------------------------------------------------------------------
-- 授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.shopping_items, public.household_notes from anon, authenticated;

grant select, delete on public.shopping_items to authenticated;
grant insert (household_id, name, category, quantity, notes, is_bought) on public.shopping_items to authenticated;
grant update (name, category, quantity, notes, is_bought) on public.shopping_items to authenticated;

grant select, delete on public.household_notes to authenticated;
grant insert (household_id, visibility, title, body, category, pinned) on public.household_notes to authenticated;
grant update (visibility, title, body, category, pinned) on public.household_notes to authenticated;

revoke execute on function public.spawn_next_recurring_task(), public.guard_shopping_item()
  from public, anon, authenticated;

-- Realtime
do $$ begin
  alter publication supabase_realtime add table public.shopping_items;
exception when duplicate_object then null; when undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.household_notes;
exception when duplicate_object then null; when undefined_object then null; end $$;
