-- =====================================================================
-- Phase 27：紀念日可以勾「不提醒」
-- - remind＝false 的紀念日不會出現在首頁的倒數，紀念日清單裡還在
-- - 原本的紀念日都維持要提醒；誰看得到、誰能改沿用 phase7 的規則
-- 需要先執行 phase7。可重複執行。
-- =====================================================================

alter table public.anniversaries add column if not exists remind boolean not null default true;
grant insert (remind) on public.anniversaries to authenticated;
grant update (remind) on public.anniversaries to authenticated;

notify pgrst, 'reload schema';
