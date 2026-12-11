-- =====================================================================
-- 鳴日之心 家庭小窩 · Phase 5 上線前加強
-- 1. Security Advisor：Supabase「自動啟用 RLS」的系統函式不需要讓 API 呼叫
--    （收回後自動啟用 RLS 仍然照常運作，已在本機測試確認）
-- 2. 讓測試帳號可以順利刪除：邀請紀錄裡的使用者被刪除時，不再擋住刪除
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- =====================================================================

-- 1. rls_auto_enable：只收回執行權限，不改動函式本身
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rls_auto_enable'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- 2. household_invitations：刪除帳號時，邀請紀錄跟著處理
alter table public.household_invitations
  drop constraint if exists household_invitations_used_by_fkey,
  add constraint household_invitations_used_by_fkey
    foreign key (used_by) references auth.users(id) on delete set null;

alter table public.household_invitations
  drop constraint if exists household_invitations_invited_by_fkey,
  add constraint household_invitations_invited_by_fkey
    foreign key (invited_by) references auth.users(id) on delete cascade;
