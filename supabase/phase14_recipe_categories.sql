-- =====================================================================
-- Phase 14：食譜分類合併「正餐」＋可以複選
-- - 午餐併入晚餐，畫面上叫「正餐」（資料值沿用 dinner，所以排菜單、統計都不用改）
-- - category 是第一個分類，extra_categories 是另外加選的分類
-- - 加選的分類一樣只能是內建分類，或自己家的自訂分類
-- - 刪除自訂分類時，會從加選的分類裡拿掉
-- 需要先執行 phase6_categories.sql。可重複執行。
-- =====================================================================

alter table public.recipes add column if not exists extra_categories text[] not null default '{}';

create or replace function public.guard_recipe_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c     text;
  clean text[] := '{}';
begin
  if new.category = 'lunch' then
    new.category := 'dinner';
  end if;
  foreach c in array coalesce(new.extra_categories, '{}') loop
    if c = 'lunch' then c := 'dinner'; end if;
    if c is null or c = new.category or c = any(clean) then
      continue;
    end if;
    if not (c = any(array['breakfast','dinner','soup','side','dessert','meal_prep','other'])
            or exists (select 1 from public.category_settings s
                       where 'c:' || s.id::text = c and s.household_id = new.household_id
                         and s.kind = 'recipe' and s.builtin is null)) then
      raise exception '找不到這個分類' using errcode = '23514';
    end if;
    clean := clean || c;
  end loop;
  if cardinality(clean) > 5 then
    raise exception '一道菜最多 6 個分類' using errcode = '23514';
  end if;
  new.extra_categories := clean;
  return new;
end;
$$;

drop trigger if exists recipes_categories_guard on public.recipes;
create trigger recipes_categories_guard before insert or update of category, extra_categories on public.recipes
  for each row execute function public.guard_recipe_categories();

-- 刪除自訂分類前：加選的拿掉；如果是第一個分類，就由下一個遞補
create or replace function public.release_recipe_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := 'c:' || old.id::text;
begin
  if old.kind = 'recipe' and old.builtin is null then
    update public.recipes set extra_categories = array_remove(extra_categories, v)
      where household_id = old.household_id and v = any(extra_categories);
    update public.recipes set category = extra_categories[1], extra_categories = extra_categories[2:]
      where household_id = old.household_id and category = v and cardinality(extra_categories) > 0;
  end if;
  return old;
end;
$$;

drop trigger if exists category_settings_release_recipe on public.category_settings;
create trigger category_settings_release_recipe before delete on public.category_settings
  for each row execute function public.release_recipe_category();

revoke execute on function public.guard_recipe_categories(), public.release_recipe_category() from public, anon, authenticated;

grant insert (extra_categories) on public.recipes to authenticated;
grant update (extra_categories) on public.recipes to authenticated;

-- 現有的午餐都改成正餐
update public.recipes set category = 'dinner' where category = 'lunch';
delete from public.category_settings where kind = 'recipe' and builtin = 'lunch';

notify pgrst, 'reload schema';
