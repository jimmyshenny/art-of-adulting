-- =====================================================================
-- Phase 12b：定期檢查的歷次紀錄
-- - 看診紀錄多一個欄位 checkup_id，記錄「這次是哪一項定期檢查」
-- - 只能連到自己、同一個家庭的定期檢查
-- - 定期檢查刪除時，紀錄保留（只是不再連到那一項）
-- 需要先執行 phase12_health.sql。可重複執行。
-- =====================================================================

alter table public.health_visits
  add column if not exists checkup_id uuid references public.health_checkups(id) on delete set null;
create index if not exists health_visits_checkup_idx on public.health_visits (checkup_id) where checkup_id is not null;

create or replace function public.guard_visit_checkup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.checkup_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.checkup_id is not distinct from old.checkup_id then
    return new;
  end if;
  if not exists (
    select 1 from public.health_checkups c
    where c.id = new.checkup_id and c.owner_id = new.owner_id and c.household_id = new.household_id
  ) then
    raise exception '找不到這項定期檢查' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists health_visits_checkup_guard on public.health_visits;
create trigger health_visits_checkup_guard before insert or update of checkup_id on public.health_visits
  for each row execute function public.guard_visit_checkup();

revoke execute on function public.guard_visit_checkup() from public, anon, authenticated;

grant insert (checkup_id) on public.health_visits to authenticated;
grant update (checkup_id) on public.health_visits to authenticated;
