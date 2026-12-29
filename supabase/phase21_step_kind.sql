-- =====================================================================
-- Phase 21：食譜步驟可以標「備料」或「開始煮」；null＝App 自動判斷
-- 需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================
alter table public.recipe_steps add column if not exists kind text
  check (kind is null or kind in ('prep', 'cook'));
grant insert (kind), update (kind) on public.recipe_steps to authenticated;
notify pgrst, 'reload schema';
