-- =====================================================================
-- Phase 6：自訂分類
-- - category_settings：每個家庭共用的分類設定
--     builtin 有值 → 內建分類的改名／隱藏
--     builtin 空白 → 自己新增的分類，資料裡存成 'c:<id>'
-- - 各資料表的分類欄位改成「內建值 或 c:<uuid>」，並用 trigger 確認
--   自訂分類屬於同一個家庭、同一種類。
-- - 刪除自訂分類時，用到它的資料會改回「其他」（預算直接刪除那一筆）。
-- 可重複執行。
-- =====================================================================

create table if not exists public.category_settings (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  kind         text not null check (kind in ('expense','task','shopping','note','recipe')),
  builtin      text check (builtin is null or builtin ~ '^[a-z_]{1,30}$'),
  label        text not null check (char_length(btrim(label)) between 1 and 12),
  hidden       boolean not null default false,
  position     integer not null default 0 check (position between 0 and 1000),
  created_by   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create unique index if not exists category_settings_builtin_once
  on public.category_settings (household_id, kind, builtin) where builtin is not null;
create index if not exists category_settings_household_idx
  on public.category_settings (household_id, kind, position);

create or replace function public.guard_category_setting()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed text[];
begin
  if tg_op = 'UPDATE' then
    if new.household_id is distinct from old.household_id
       or new.kind is distinct from old.kind
       or new.builtin is distinct from old.builtin
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at then
      raise exception 'household_id, kind, builtin, created_by and created_at cannot be changed';
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- 內建分類只能是清單裡的值
  if new.builtin is not null then
    allowed := case new.kind
      when 'expense'  then array['food','dining','transport','household','shopping','entertainment','medical','insurance','bills','gifts','travel','other']
      when 'task'     then array['cleaning','laundry','shopping','bills','repairs','administration','other']
      when 'shopping' then array['groceries','household_supplies','personal_care','other']
      when 'note'     then array['discussion','plans','together','ideas','decisions','other']
      when 'recipe'   then array['breakfast','lunch','dinner','soup','side','dessert','meal_prep','other']
    end;
    if not (new.builtin = any(allowed)) then
      raise exception '不認得的內建分類' using errcode = '23514';
    end if;
  elsif (select count(*) from public.category_settings c
          where c.household_id = new.household_id and c.kind = new.kind and c.builtin is null) >= 30 then
    raise exception '每一種最多 30 個自訂分類' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists category_settings_guard on public.category_settings;
create trigger category_settings_guard
  before insert or update on public.category_settings
  for each row execute function public.guard_category_setting();

alter table public.category_settings enable row level security;

drop policy if exists category_settings_select on public.category_settings;
create policy category_settings_select on public.category_settings
  for select to authenticated using (public.is_household_member(household_id));

drop policy if exists category_settings_insert on public.category_settings;
create policy category_settings_insert on public.category_settings
  for insert to authenticated
  with check (public.is_household_member(household_id) and created_by = (select auth.uid()));

drop policy if exists category_settings_update on public.category_settings;
create policy category_settings_update on public.category_settings
  for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

drop policy if exists category_settings_delete on public.category_settings;
create policy category_settings_delete on public.category_settings
  for delete to authenticated using (public.is_household_member(household_id));

revoke all on public.category_settings from anon, authenticated;
grant select, delete on public.category_settings to authenticated;
grant insert (household_id, kind, builtin, label, hidden, position) on public.category_settings to authenticated;
grant update (label, hidden, position) on public.category_settings to authenticated;

-- ---------------------------------------------------------------------
-- 各資料表的分類欄位：內建值 或 c:<uuid>
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.expenses'::regclass, 'public.fixed_expenses'::regclass, 'public.budgets'::regclass,
                       'public.household_tasks'::regclass, 'public.shopping_items'::regclass,
                       'public.household_notes'::regclass, 'public.recipes'::regclass)
      and pg_get_constraintdef(oid) ilike '%category%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end;
$$;

alter table public.expenses add constraint expenses_category_check check (
  category in ('food','dining','transport','household','shopping','entertainment','medical','insurance','bills','gifts','travel','other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table public.fixed_expenses add constraint fixed_expenses_category_check check (
  category in ('food','dining','transport','household','shopping','entertainment','medical','insurance','bills','gifts','travel','other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table public.budgets add constraint budgets_category_check check (
  category is null
  or category in ('food','dining','transport','household','shopping','entertainment','medical','insurance','bills','gifts','travel','other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table public.household_tasks add constraint household_tasks_category_check check (
  category is null
  or category in ('cleaning','laundry','shopping','bills','repairs','administration','other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table public.shopping_items add constraint shopping_items_category_check check (
  category in ('groceries','household_supplies','personal_care','other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table public.household_notes add constraint household_notes_category_check check (
  category in ('discussion','plans','together','ideas','decisions','other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
alter table public.recipes add constraint recipes_category_check check (
  category in ('breakfast','lunch','dinner','soup','side','dessert','meal_prep','other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

-- 自訂分類必須屬於同一個家庭、同一種類
create or replace function public.guard_custom_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category is null or new.category not like 'c:%' then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.category is not distinct from old.category then
    return new;
  end if;
  if not exists (
    select 1 from public.category_settings c
    where c.id::text = substr(new.category, 3)
      and c.household_id = new.household_id
      and c.kind = tg_argv[0]
      and c.builtin is null
  ) then
    raise exception '找不到這個分類' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists expenses_custom_category on public.expenses;
create trigger expenses_custom_category before insert or update of category on public.expenses
  for each row execute function public.guard_custom_category('expense');
drop trigger if exists fixed_expenses_custom_category on public.fixed_expenses;
create trigger fixed_expenses_custom_category before insert or update of category on public.fixed_expenses
  for each row execute function public.guard_custom_category('expense');
drop trigger if exists budgets_custom_category on public.budgets;
create trigger budgets_custom_category before insert or update of category on public.budgets
  for each row execute function public.guard_custom_category('expense');
drop trigger if exists household_tasks_custom_category on public.household_tasks;
create trigger household_tasks_custom_category before insert or update of category on public.household_tasks
  for each row execute function public.guard_custom_category('task');
drop trigger if exists shopping_items_custom_category on public.shopping_items;
create trigger shopping_items_custom_category before insert or update of category on public.shopping_items
  for each row execute function public.guard_custom_category('shopping');
drop trigger if exists household_notes_custom_category on public.household_notes;
create trigger household_notes_custom_category before insert or update of category on public.household_notes
  for each row execute function public.guard_custom_category('note');
drop trigger if exists recipes_custom_category on public.recipes;
create trigger recipes_custom_category before insert or update of category on public.recipes
  for each row execute function public.guard_custom_category('recipe');

-- 刪除自訂分類：用到它的資料改回「其他」
create or replace function public.release_custom_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := 'c:' || old.id::text;
begin
  if old.builtin is not null then
    return old;
  end if;
  case old.kind
    when 'expense' then
      update public.expenses set category = 'other' where household_id = old.household_id and category = v;
      update public.fixed_expenses set category = 'other' where household_id = old.household_id and category = v;
      delete from public.budgets where household_id = old.household_id and category = v;
    when 'task' then
      update public.household_tasks set category = null where household_id = old.household_id and category = v;
    when 'shopping' then
      update public.shopping_items set category = 'other' where household_id = old.household_id and category = v;
    when 'note' then
      update public.household_notes set category = 'other' where household_id = old.household_id and category = v;
    when 'recipe' then
      update public.recipes set category = 'other' where household_id = old.household_id and category = v;
  end case;
  return old;
end;
$$;

drop trigger if exists category_settings_release on public.category_settings;
create trigger category_settings_release
  after delete on public.category_settings
  for each row execute function public.release_custom_category();

revoke execute on function public.guard_category_setting(), public.guard_custom_category(), public.release_custom_category()
  from public, anon, authenticated;

-- Realtime（另一半改分類時同步）
do $$ begin
  alter publication supabase_realtime add table public.category_settings;
exception when duplicate_object or undefined_object then null;
end $$;
