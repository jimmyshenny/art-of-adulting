-- =====================================================================
-- Phase 13：食譜的「使用器具」（平底鍋、氣炸鍋…）
-- 權限沿用 recipes 原本的 RLS，只多開放這一個欄位。
-- 需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================

alter table public.recipes add column if not exists tools text[] not null default '{}';

alter table public.recipes drop constraint if exists recipes_tools_check;
alter table public.recipes add constraint recipes_tools_check check (
  cardinality(tools) <= 12
  and array_position(tools, null) is null
  and char_length(array_to_string(tools, '')) <= 200
);

grant insert (tools) on public.recipes to authenticated;
grant update (tools) on public.recipes to authenticated;

notify pgrst, 'reload schema';
