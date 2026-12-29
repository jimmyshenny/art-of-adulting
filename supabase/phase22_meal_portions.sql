-- =====================================================================
-- Phase 22：自己打字加的一餐（外食…）可以自己調份量；null＝App 自動估
-- 內容像 {"protein":3,"veg":1.5,"starch":1.5}。需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================
alter table public.meal_plan_items add column if not exists custom_portions jsonb
  check (custom_portions is null or (jsonb_typeof(custom_portions) = 'object' and pg_column_size(custom_portions) <= 400));
grant insert (custom_portions), update (custom_portions) on public.meal_plan_items to authenticated;
notify pgrst, 'reload schema';
