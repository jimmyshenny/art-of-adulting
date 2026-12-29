-- =====================================================================
-- Phase 16：營養
-- 1) recipes.food_groups：這道菜有沒有蛋白質、蔬菜、澱粉
--    null＝由 App 從食材自動判斷；有值＝自己在「編輯食譜」改過的
-- 2) nutrition_targets：每個人一天的營養標準（家庭共同，兩個人都看得到、都可以改）
-- 需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================

-- 1) 食譜的營養分類 ------------------------------------------------------
alter table public.recipes add column if not exists food_groups text[];

alter table public.recipes drop constraint if exists recipes_food_groups_check;
alter table public.recipes add constraint recipes_food_groups_check check (
  food_groups is null
  or (food_groups <@ array['protein','veg','starch']::text[] and cardinality(food_groups) <= 3)
);

grant insert (food_groups) on public.recipes to authenticated;
grant update (food_groups) on public.recipes to authenticated;

-- 2) 每個人的營養標準 ----------------------------------------------------
create table if not exists public.nutrition_targets (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  sex          text not null check (sex in ('female','male')),
  age_group    text not null check (age_group in ('19-30','31-50','51-70','71+')),
  activity     text not null check (activity in ('low','light','moderate','high')),
  -- 自己改的數字；null＝用官方建議。熱量下限和官方指南最低的 1200 大卡一致
  kcal         integer check (kcal is null or kcal between 1200 and 5000),
  protein_g    integer check (protein_g is null or protein_g between 30 and 300),
  updated_at   timestamptz not null default now(),
  primary key (household_id, user_id)
);

drop trigger if exists nutrition_targets_updated on public.nutrition_targets;
create trigger nutrition_targets_updated before update on public.nutrition_targets
  for each row execute function public.set_updated_at();

alter table public.nutrition_targets enable row level security;

drop policy if exists nutrition_targets_select on public.nutrition_targets;
create policy nutrition_targets_select on public.nutrition_targets for select to authenticated
  using (public.is_household_member(household_id));

-- 只能替同一個家的成員設定
drop policy if exists nutrition_targets_insert on public.nutrition_targets;
create policy nutrition_targets_insert on public.nutrition_targets for insert to authenticated
  with check (public.is_household_member(household_id) and public.is_user_in_household(household_id, user_id));

drop policy if exists nutrition_targets_update on public.nutrition_targets;
create policy nutrition_targets_update on public.nutrition_targets for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

revoke all on public.nutrition_targets from public, anon, authenticated;
grant select on public.nutrition_targets to authenticated;
grant insert (household_id, user_id, sex, age_group, activity, kcal, protein_g) on public.nutrition_targets to authenticated;
grant update (sex, age_group, activity, kcal, protein_g) on public.nutrition_targets to authenticated;

notify pgrst, 'reload schema';
