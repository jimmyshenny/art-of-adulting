-- =====================================================================
-- Phase 25：固定收支先排在月曆上
--   1. 自動記帳改成「那天過完」才記，餘額也是那時候才變（月曆上先用「預定」顯示）
--   2. 日期還沒到的收支、轉帳，先不算進餘額
--   3. 每月 29～31 號的項目：遇到小月記在月底，下個月會回到原本的日期
--   4. 可以只刪某一次（skipped），或從某一次開始都不要（ends_before）
-- 需要先執行 phase24_accounts.sql。可重複執行。
-- =====================================================================
do $$ begin
  if to_regclass('public.fixed_incomes') is null then
    raise exception '請先執行 phase24_accounts.sql（或 assets_import.sql），再執行這一份';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 原本是幾號
-- ---------------------------------------------------------------------
alter table public.fixed_expenses add column if not exists due_day smallint check (due_day between 1 and 31);
alter table public.fixed_incomes  add column if not exists due_day smallint check (due_day between 1 and 31);

-- 只刪某一次：那天的跳過；從某一次開始都不要：這天（含）之後就沒有了
alter table public.fixed_expenses add column if not exists skipped date[] not null default '{}' check (cardinality(skipped) <= 60);
alter table public.fixed_incomes  add column if not exists skipped date[] not null default '{}' check (cardinality(skipped) <= 60);
alter table public.fixed_expenses add column if not exists ends_before date;
alter table public.fixed_incomes  add column if not exists ends_before date;

-- 下一期的日期：那個月沒有這一天，就用月底
create or replace function public.next_due_on(p_date date, p_cycle public.billing_cycle, p_day integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select (m.first + least(p_day, extract(day from (m.first + interval '1 month' - interval '1 day'))::int) - 1)::date
  from (select (date_trunc('month', p_date::timestamp) + public.cycle_interval(p_cycle))::date as first) m;
$$;

create or replace function public.keep_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day   integer;
  v_loops integer := 0;
begin
  if tg_op = 'INSERT' then
    new.due_day := extract(day from new.next_due)::int;
  elsif new.next_due is distinct from old.next_due then
    v_day := coalesce(old.due_day, extract(day from old.next_due)::int);
    -- 往後推一期（按了「已繳」「收到了」）
    if new.next_due = (old.next_due + public.cycle_interval(new.cycle))::date then
      new.next_due := public.next_due_on(old.next_due, new.cycle, v_day);
    end if;
    -- 還是原本那一天（或小月的月底）就記著原本的，不然就是自己改了日期
    if extract(day from new.next_due)::int
       = least(v_day, extract(day from (date_trunc('month', new.next_due::timestamp) + interval '1 month' - interval '1 day'))::int) then
      new.due_day := v_day;
    else
      new.due_day := extract(day from new.next_due)::int;
    end if;
  end if;
  -- 下一期剛好是刪掉的那一次：再往後推
  while new.next_due = any(new.skipped) and v_loops < 60 loop
    new.next_due := public.next_due_on(new.next_due, new.cycle, coalesce(new.due_day, extract(day from new.next_due)::int));
    v_loops := v_loops + 1;
  end loop;
  -- 已經過去的不用再記著
  new.skipped := coalesce((select array_agg(distinct x order by x) from unnest(new.skipped) x where x >= new.next_due), '{}');
  -- 到了結束的日期就停
  if new.ends_before is not null and new.next_due >= new.ends_before then
    new.is_active := false;
  end if;
  return new;
end;
$$;
drop trigger if exists fixed_expenses_due_day on public.fixed_expenses;
create trigger fixed_expenses_due_day before insert or update of next_due, skipped, ends_before, is_active on public.fixed_expenses
  for each row execute function public.keep_schedule();
drop trigger if exists fixed_incomes_due_day on public.fixed_incomes;
create trigger fixed_incomes_due_day before insert or update of next_due, skipped, ends_before, is_active on public.fixed_incomes
  for each row execute function public.keep_schedule();
update public.fixed_expenses set due_day = extract(day from next_due)::int where due_day is null;
update public.fixed_incomes  set due_day = extract(day from next_due)::int where due_day is null;

-- ---------------------------------------------------------------------
-- 自動記帳：那天過完才記
-- ---------------------------------------------------------------------
create or replace function public.settle_auto_payments(p_household_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_today date := public.taipei_today();
  v_f     public.fixed_expenses%rowtype;
  v_i     public.fixed_incomes%rowtype;
  v_count integer := 0;
  v_loops integer;
begin
  if v_uid is null or not public.is_household_member(p_household_id) then
    raise exception 'not a member of this household';
  end if;

  for v_f in
    select * from public.fixed_expenses
    where household_id = p_household_id
      and is_active and auto_pay
      and next_due < v_today
      and (visibility = 'shared' or owner_id = v_uid)
    for update skip locked
  loop
    v_loops := 0;
    while v_f.next_due < v_today and (v_f.ends_before is null or v_f.next_due < v_f.ends_before) and v_loops < 24 loop
      if not (v_f.next_due = any(v_f.skipped)) then
        insert into public.expenses (household_id, owner_id, visibility, amount, spent_on, category,
                                     payer_id, payment_method, description, fixed_expense_id, account_id, updated_by)
        values (v_f.household_id, v_uid, v_f.visibility, v_f.amount, v_f.next_due, v_f.category,
                case when v_f.visibility = 'personal' then v_uid
                     when v_f.account_id is not null then v_f.payer_id
                     else coalesce(v_f.payer_id, v_uid) end,
                public.account_payment(v_f.account_id, 'transfer'), v_f.name, v_f.id, v_f.account_id, v_uid);
        v_count := v_count + 1;
      end if;
      v_f.next_due := public.next_due_on(v_f.next_due, v_f.cycle, coalesce(v_f.due_day, extract(day from v_f.next_due)::int));
      v_loops := v_loops + 1;
    end loop;

    update public.fixed_expenses
    set next_due = v_f.next_due, updated_by = v_uid, updated_at = now()
    where id = v_f.id;
  end loop;

  -- 固定收入：到期自動記一筆收入
  for v_i in
    select * from public.fixed_incomes
    where household_id = p_household_id
      and is_active and auto_add
      and next_due < v_today
      and (visibility = 'shared' or owner_id = v_uid)
    for update skip locked
  loop
    v_loops := 0;
    while v_i.next_due < v_today and (v_i.ends_before is null or v_i.next_due < v_i.ends_before) and v_loops < 24 loop
      if not (v_i.next_due = any(v_i.skipped)) then
        insert into public.incomes (household_id, owner_id, visibility, amount, received_on, category, account_id, description, fixed_income_id, updated_by)
        values (v_i.household_id, v_uid, v_i.visibility, v_i.amount, v_i.next_due, v_i.category, v_i.account_id, v_i.name, v_i.id, v_uid);
        v_count := v_count + 1;
      end if;
      v_i.next_due := public.next_due_on(v_i.next_due, v_i.cycle, coalesce(v_i.due_day, extract(day from v_i.next_due)::int));
      v_loops := v_loops + 1;
    end loop;

    update public.fixed_incomes
    set next_due = v_i.next_due, updated_by = v_uid, updated_at = now()
    where id = v_i.id;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- 餘額：只算到今天
-- ---------------------------------------------------------------------
create or replace view public.account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.household_id,
  (a.opening_balance
    + coalesce((select sum(i.amount) from public.incomes i where i.account_id = a.id and i.received_on <= d.today), 0)
    - coalesce((select sum(e.amount) from public.expenses e where e.account_id = a.id and e.spent_on <= d.today), 0)
    + coalesce((select sum(t.amount) from public.transfers t where t.to_account = a.id and t.moved_on <= d.today), 0)
    - coalesce((select sum(t.amount) from public.transfers t where t.from_account = a.id and t.moved_on <= d.today), 0)
  )::bigint as balance
from public.accounts a
cross join (select (now() at time zone 'Asia/Taipei')::date as today) d;

revoke all on public.account_balances from anon, authenticated;
grant select on public.account_balances to authenticated;
revoke execute on function
  public.next_due_on(date, public.billing_cycle, integer),
  public.keep_schedule(),
  public.settle_auto_payments(uuid)
  from public, anon, authenticated;
grant execute on function public.settle_auto_payments(uuid) to authenticated;
grant update (skipped, ends_before) on public.fixed_expenses to authenticated;
grant update (skipped, ends_before) on public.fixed_incomes to authenticated;

notify pgrst, 'reload schema';
