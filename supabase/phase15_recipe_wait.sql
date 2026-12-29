-- =====================================================================
-- Phase 15：食譜的「另外要等」（醃、冷藏、冰一晚…）
-- 不算在準備和烹調時間裡，另外寫出來，才知道要不要提早做。
-- 權限沿用 recipes 原本的 RLS。需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================

alter table public.recipes add column if not exists wait_note text;

alter table public.recipes drop constraint if exists recipes_wait_note_check;
alter table public.recipes add constraint recipes_wait_note_check check (
  wait_note is null or char_length(btrim(wait_note)) between 1 and 30
);

grant insert (wait_note) on public.recipes to authenticated;
grant update (wait_note) on public.recipes to authenticated;

notify pgrst, 'reload schema';
