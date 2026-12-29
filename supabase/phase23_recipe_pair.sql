-- =====================================================================
-- Phase 23：食譜可以自己選配飯還是配麵
--   rice 配飯、noodle 配麵、both 都可以、bread 飯／義大利麵／麵包、none 不用配
-- null＝由 App 自動判斷；有值＝自己在「編輯食譜」選的
-- 需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================
alter table public.recipes add column if not exists pair_with text;
alter table public.recipes drop constraint if exists recipes_pair_with_check;
alter table public.recipes add constraint recipes_pair_with_check check (pair_with is null or pair_with in ('rice', 'noodle', 'both', 'bread', 'none'));
grant insert (pair_with), update (pair_with) on public.recipes to authenticated;
notify pgrst, 'reload schema';
