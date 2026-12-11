-- =====================================================================
-- THE ART OF ADULTING · Phase 3a Cooking
-- 內容：食譜（食材、步驟）、評分、料理紀錄、每週菜單
-- 前提：已經執行過 phase1、phase2a、phase2b
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- =====================================================================

-- ---------------------------------------------------------------------
-- recipes：食譜（預設共同，也可以設成只有自己看得到）
-- ---------------------------------------------------------------------
create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility    public.visibility not null default 'shared',
  title         text not null check (char_length(title) between 1 and 80),
  category      text not null default 'dinner'
                check (category in ('breakfast','lunch','dinner','soup','side','dessert','meal_prep')),
  difficulty    text not null default 'medium' check (difficulty in ('easy','medium','hard')),
  prep_minutes  integer check (prep_minutes is null or prep_minutes between 0 and 1440),
  cook_minutes  integer check (cook_minutes is null or cook_minutes between 0 and 1440),
  servings      integer not null default 2 check (servings between 1 and 50),
  est_cost      integer check (est_cost is null or est_cost between 0 and 100000),
  tips          text check (tips is null or char_length(tips) <= 2000),
  notes         text check (notes is null or char_length(notes) <= 2000),
  source_url    text check (source_url is null or (char_length(source_url) <= 500 and source_url ~* '^https?://')),
  updated_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists recipes_household_idx on public.recipes (household_id, category, title);

drop trigger if exists recipes_guard on public.recipes;
create trigger recipes_guard before insert or update on public.recipes
  for each row execute function public.guard_owned_row();

-- 目前登入者能不能存取某個食譜（給子資料表的 RLS 用）
create or replace function public.can_access_recipe(rid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.recipes r
    join public.household_members m on m.household_id = r.household_id and m.user_id = auth.uid()
    where r.id = rid and (r.visibility = 'shared' or r.owner_id = auth.uid())
  );
$$;

-- ---------------------------------------------------------------------
-- recipe_ingredients / recipe_steps
-- ---------------------------------------------------------------------
create table if not exists public.recipe_ingredients (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  position   integer not null default 0 check (position between 0 and 200),
  name       text not null check (char_length(name) between 1 and 60),
  quantity   numeric(10,2) check (quantity is null or (quantity > 0 and quantity < 100000)),
  unit       text check (unit is null or char_length(unit) <= 10),
  note       text check (note is null or char_length(note) <= 60)
);
create index if not exists recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, position);

create table if not exists public.recipe_steps (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  position   integer not null default 0 check (position between 0 and 200),
  body       text not null check (char_length(body) between 1 and 600),
  minutes    integer check (minutes is null or minutes between 0 and 1440),
  heat       text check (heat is null or heat in ('low','medium','high')),
  tip        text check (tip is null or char_length(tip) <= 200)
);
create index if not exists recipe_steps_recipe_idx on public.recipe_steps (recipe_id, position);

-- ---------------------------------------------------------------------
-- recipe_ratings：每個人對每道菜一筆評分（Jimmy 的評價 / Shenny 的評價）
-- ---------------------------------------------------------------------
create table if not exists public.recipe_ratings (
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rating     integer not null check (rating between 1 and 5),
  comment    text check (comment is null or char_length(comment) <= 300),
  updated_at timestamptz not null default now(),
  primary key (recipe_id, user_id)
);

-- ---------------------------------------------------------------------
-- cooking_logs：哪天做了這道菜、下次要調整的地方
-- ---------------------------------------------------------------------
create table if not exists public.cooking_logs (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cooked_on  date not null,
  adjust     text check (adjust is null or char_length(adjust) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists cooking_logs_recipe_idx on public.cooking_logs (recipe_id, cooked_on desc);

-- ---------------------------------------------------------------------
-- meal_plan_items：每週菜單（家庭共同）
-- ---------------------------------------------------------------------
create table if not exists public.meal_plan_items (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_date    date not null,
  meal         text not null check (meal in ('breakfast','lunch','dinner')),
  recipe_id    uuid references public.recipes(id) on delete cascade,
  custom_title text check (custom_title is null or char_length(custom_title) <= 80),
  servings     integer not null default 2 check (servings between 1 and 50),
  notes        text check (notes is null or char_length(notes) <= 200),
  created_at   timestamptz not null default now(),
  constraint meal_plan_has_content check (recipe_id is not null or custom_title is not null)
);
create index if not exists meal_plan_items_household_idx on public.meal_plan_items (household_id, plan_date);

-- 菜單只能放自己看得到的食譜（避免把另一半的個人食譜放進共同菜單）
create or replace function public.guard_meal_plan_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.recipe_id is not null and not public.can_access_recipe(new.recipe_id) then
    raise exception 'recipe not found';
  end if;
  if new.recipe_id is not null and exists (
       select 1 from public.recipes r where r.id = new.recipe_id
       and (r.household_id <> new.household_id or r.visibility <> 'shared')) then
    raise exception 'only shared recipes can be added to the meal plan';
  end if;
  if tg_op = 'UPDATE' and (new.owner_id is distinct from old.owner_id or new.household_id is distinct from old.household_id) then
    raise exception 'owner_id and household_id cannot be changed';
  end if;
  return new;
end;
$$;

drop trigger if exists meal_plan_items_guard on public.meal_plan_items;
create trigger meal_plan_items_guard before insert or update on public.meal_plan_items
  for each row execute function public.guard_meal_plan_item();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.recipes            enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_steps       enable row level security;
alter table public.recipe_ratings     enable row level security;
alter table public.cooking_logs       enable row level security;
alter table public.meal_plan_items    enable row level security;

-- recipes
drop policy if exists recipes_select on public.recipes;
create policy recipes_select on public.recipes for select to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists recipes_insert on public.recipes;
create policy recipes_insert on public.recipes for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists recipes_update on public.recipes;
create policy recipes_update on public.recipes for update to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists recipes_delete on public.recipes;
create policy recipes_delete on public.recipes for delete to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));

-- 食材、步驟：跟著食譜的權限
drop policy if exists recipe_ingredients_all on public.recipe_ingredients;
create policy recipe_ingredients_all on public.recipe_ingredients for all to authenticated
  using (public.can_access_recipe(recipe_id)) with check (public.can_access_recipe(recipe_id));
drop policy if exists recipe_steps_all on public.recipe_steps;
create policy recipe_steps_all on public.recipe_steps for all to authenticated
  using (public.can_access_recipe(recipe_id)) with check (public.can_access_recipe(recipe_id));

-- 評分：看得到食譜就看得到評分；只能新增／修改／刪除自己的
drop policy if exists recipe_ratings_select on public.recipe_ratings;
create policy recipe_ratings_select on public.recipe_ratings for select to authenticated
  using (public.can_access_recipe(recipe_id));
drop policy if exists recipe_ratings_insert on public.recipe_ratings;
create policy recipe_ratings_insert on public.recipe_ratings for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_access_recipe(recipe_id));
drop policy if exists recipe_ratings_update on public.recipe_ratings;
create policy recipe_ratings_update on public.recipe_ratings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.can_access_recipe(recipe_id));
drop policy if exists recipe_ratings_delete on public.recipe_ratings;
create policy recipe_ratings_delete on public.recipe_ratings for delete to authenticated
  using (user_id = (select auth.uid()));

-- 料理紀錄：同上
drop policy if exists cooking_logs_select on public.cooking_logs;
create policy cooking_logs_select on public.cooking_logs for select to authenticated
  using (public.can_access_recipe(recipe_id));
drop policy if exists cooking_logs_insert on public.cooking_logs;
create policy cooking_logs_insert on public.cooking_logs for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_access_recipe(recipe_id));
drop policy if exists cooking_logs_delete on public.cooking_logs;
create policy cooking_logs_delete on public.cooking_logs for delete to authenticated
  using (user_id = (select auth.uid()));

-- 每週菜單：家庭成員共同編輯
drop policy if exists meal_plan_items_select on public.meal_plan_items;
create policy meal_plan_items_select on public.meal_plan_items for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists meal_plan_items_insert on public.meal_plan_items;
create policy meal_plan_items_insert on public.meal_plan_items for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists meal_plan_items_update on public.meal_plan_items;
create policy meal_plan_items_update on public.meal_plan_items for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists meal_plan_items_delete on public.meal_plan_items;
create policy meal_plan_items_delete on public.meal_plan_items for delete to authenticated
  using (public.is_household_member(household_id));

-- ---------------------------------------------------------------------
-- 授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.recipes, public.recipe_ingredients, public.recipe_steps,
              public.recipe_ratings, public.cooking_logs, public.meal_plan_items
  from anon, authenticated;

grant select, delete on public.recipes to authenticated;
grant insert (household_id, visibility, title, category, difficulty, prep_minutes, cook_minutes, servings, est_cost, tips, notes, source_url)
  on public.recipes to authenticated;
grant update (visibility, title, category, difficulty, prep_minutes, cook_minutes, servings, est_cost, tips, notes, source_url)
  on public.recipes to authenticated;

grant select, delete on public.recipe_ingredients, public.recipe_steps to authenticated;
grant insert (recipe_id, position, name, quantity, unit, note) on public.recipe_ingredients to authenticated;
grant update (position, name, quantity, unit, note) on public.recipe_ingredients to authenticated;
grant insert (recipe_id, position, body, minutes, heat, tip) on public.recipe_steps to authenticated;
grant update (position, body, minutes, heat, tip) on public.recipe_steps to authenticated;

grant select, delete on public.recipe_ratings to authenticated;
grant insert (recipe_id, rating, comment) on public.recipe_ratings to authenticated;
grant update (rating, comment, updated_at) on public.recipe_ratings to authenticated;

grant select, delete on public.cooking_logs to authenticated;
grant insert (recipe_id, cooked_on, adjust) on public.cooking_logs to authenticated;

grant select, delete on public.meal_plan_items to authenticated;
grant insert (household_id, plan_date, meal, recipe_id, custom_title, servings, notes) on public.meal_plan_items to authenticated;
grant update (plan_date, meal, recipe_id, custom_title, servings, notes) on public.meal_plan_items to authenticated;

revoke execute on function public.guard_meal_plan_item() from public, anon, authenticated;
revoke execute on function public.can_access_recipe(uuid) from public, anon;
grant execute on function public.can_access_recipe(uuid) to authenticated;

-- Realtime
do $$ begin
  alter publication supabase_realtime add table public.meal_plan_items;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.recipes;
exception when duplicate_object then null; when undefined_object then null; end $$;
