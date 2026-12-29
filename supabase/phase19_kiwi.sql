-- =====================================================================
-- Phase 19：貓咪 Kiwi（一個家一隻，兩個人一起養）
-- - 完成待辦、買好採買、照食譜煮菜、寫感謝或回憶，各得一個小魚餅乾（由 trigger 自動發）
-- - 點心和吃了多少只能由資料庫的函式改；使用者只能改名字
-- - 發點心失敗時不影響原本的動作
-- 需要先執行 phase1、2b、3a、4c、7。可重複執行。
-- =====================================================================

create table if not exists public.household_pet (
  household_id   uuid primary key references public.households(id) on delete cascade,
  name           text not null default 'Kiwi' check (char_length(btrim(name)) between 1 and 12),
  -- 總共得到、總共吃掉；剩下的點心＝earned − eaten
  earned         integer not null default 0 check (earned >= 0),
  eaten          integer not null default 0 check (eaten >= 0 and eaten <= earned),
  last_earned_by uuid references auth.users(id) on delete set null,
  last_fed_by    uuid references auth.users(id) on delete set null,
  last_fed_at    timestamptz,
  updated_at     timestamptz not null default now()
);

-- 每件事一天只發一次（取消再勾不會重複得到）。只給函式用，App 讀不到
create table if not exists public.pet_rewards (
  household_id uuid not null references public.households(id) on delete cascade,
  source       text not null check (source in ('task','shopping','cooking','gratitude','memory')),
  row_id       uuid not null,
  rewarded_on  date not null,
  primary key (household_id, source, row_id, rewarded_on)
);

alter table public.household_pet enable row level security;
alter table public.pet_rewards enable row level security;

drop policy if exists household_pet_select on public.household_pet;
create policy household_pet_select on public.household_pet for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists household_pet_update on public.household_pet;
create policy household_pet_update on public.household_pet for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

revoke all on public.household_pet from public, anon, authenticated;
revoke all on public.pet_rewards from public, anon, authenticated;
grant select on public.household_pet to authenticated;
grant update (name) on public.household_pet to authenticated;

-- 每個家一隻：現有的家補上，新的家自動建立 ----------------------------------
insert into public.household_pet (household_id) select id from public.households on conflict do nothing;

create or replace function public.create_household_pet()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.household_pet (household_id) values (new.id) on conflict do nothing;
  return null;
end;
$$;
revoke execute on function public.create_household_pet() from public, anon, authenticated;
drop trigger if exists households_create_pet on public.households;
create trigger households_create_pet after insert on public.households
  for each row execute function public.create_household_pet();

-- 發點心 ----------------------------------------------------------------
create or replace function public.award_pet_snack()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r        jsonb := to_jsonb(new);
  o        jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  v_source text := tg_argv[0];
  v_user   uuid := auth.uid();
  v_day    date := (now() at time zone 'Asia/Taipei')::date;
  v_hid    uuid;
  v_row    uuid;
begin
  if v_user is null then return null; end if;
  -- 待辦、採買：從「還沒」變成「完成」才算
  if v_source = 'task' and not (coalesce((r->>'is_done')::boolean, false) and not coalesce((o->>'is_done')::boolean, false)) then return null; end if;
  if v_source = 'shopping' and not (coalesce((r->>'is_bought')::boolean, false) and not coalesce((o->>'is_bought')::boolean, false)) then return null; end if;

  if v_source = 'cooking' then
    v_row := (r->>'recipe_id')::uuid;
    select x.household_id into v_hid from public.recipes x where x.id = v_row;
  else
    v_row := (r->>'id')::uuid;
    v_hid := (r->>'household_id')::uuid;
  end if;
  if v_hid is null then return null; end if;

  delete from public.pet_rewards where household_id = v_hid and rewarded_on < v_day - 7;
  insert into public.pet_rewards values (v_hid, v_source, v_row, v_day) on conflict do nothing;
  if not found then return null; end if;

  insert into public.household_pet as p (household_id, earned, last_earned_by) values (v_hid, 1, v_user)
  on conflict (household_id) do update
    -- 最多存 99 個，吃了才會再增加
    set earned = case when p.earned - p.eaten < 99 then p.earned + 1 else p.earned end,
        last_earned_by = v_user,
        updated_at = now();
  return null;
exception when others then
  return null; -- 貓咪出問題，不能害待辦勾不起來
end;
$$;
revoke execute on function public.award_pet_snack() from public, anon, authenticated;

drop trigger if exists household_tasks_snack on public.household_tasks;
create trigger household_tasks_snack after update on public.household_tasks for each row execute function public.award_pet_snack('task');
drop trigger if exists shopping_items_snack on public.shopping_items;
create trigger shopping_items_snack after update on public.shopping_items for each row execute function public.award_pet_snack('shopping');
drop trigger if exists cooking_logs_snack on public.cooking_logs;
create trigger cooking_logs_snack after insert on public.cooking_logs for each row execute function public.award_pet_snack('cooking');
drop trigger if exists gratitude_entries_snack on public.gratitude_entries;
create trigger gratitude_entries_snack after insert on public.gratitude_entries for each row execute function public.award_pet_snack('gratitude');
drop trigger if exists memories_snack on public.memories;
create trigger memories_snack after insert on public.memories for each row execute function public.award_pet_snack('memory');

-- 餵一個；沒有點心時回傳空的 ---------------------------------------------------
create or replace function public.feed_pet(p_household uuid)
returns setof public.household_pet
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_household_member(p_household) then
    raise exception 'not a household member' using errcode = '42501';
  end if;
  return query
    update public.household_pet p
       set eaten = p.eaten + 1, last_fed_by = auth.uid(), last_fed_at = now(), updated_at = now()
     where p.household_id = p_household and p.eaten < p.earned
    returning p.*;
end;
$$;
revoke execute on function public.feed_pet(uuid) from public, anon;
grant execute on function public.feed_pet(uuid) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.household_pet;
exception when duplicate_object then null; when undefined_object then null; end $$;

notify pgrst, 'reload schema';
