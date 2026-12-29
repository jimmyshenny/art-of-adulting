-- =====================================================================
-- Phase 18：食譜的料理風格和鹹淡
--   cuisine：中式、日式、西式、韓式、東南亞、都能搭
--   is_salty：偏鹹（醬油、滷、醬燒）
-- null＝由 App 從菜名和食材自動判斷；有值＝自己在「編輯食譜」改過的
-- 需要先執行 phase3a_cooking.sql。可重複執行。
-- =====================================================================
alter table public.recipes add column if not exists cuisine text;
alter table public.recipes add column if not exists is_salty boolean;

alter table public.recipes drop constraint if exists recipes_cuisine_check;
alter table public.recipes add constraint recipes_cuisine_check check (cuisine is null or cuisine in ('zh','jp','west','kr','sea','any'));

grant insert (cuisine, is_salty) on public.recipes to authenticated;
grant update (cuisine, is_salty) on public.recipes to authenticated;

notify pgrst, 'reload schema';
