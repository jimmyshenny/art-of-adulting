-- =====================================================================
-- Phase 20：自己打字加的一餐（外食…）可以填金額；null＝沒填
-- 需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================
alter table public.meal_plan_items add column if not exists custom_cost integer
  check (custom_cost is null or custom_cost between 0 and 100000);
grant insert (custom_cost), update (custom_cost) on public.meal_plan_items to authenticated;
notify pgrst, 'reload schema';
