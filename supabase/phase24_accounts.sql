-- =====================================================================
-- Phase 24：資產庫（帳戶）、收入、固定收入、轉帳、常用範本
--   accounts        錢包、銀行、信用卡…。餘額不用自己改：
--                   一開始的金額 ＋ 收入 － 支出 ± 轉帳，由 account_balances 算出來
--   incomes         收入
--   fixed_incomes   固定收入（薪水…），到期自動記帳，跟固定支出一樣
--   transfers       帳戶之間轉帳、提款、繳卡費（不算支出，也不算收入）
--                   kind = adjust 是「調整餘額」：可以只有一邊的帳戶
--                   手續費另外記成一筆支出（expenses.transfer_id），刪掉轉帳會一起刪
--   money_templates 記一筆的「常用範本」
--   expenses / fixed_expenses 多一個 account_id：從哪個帳戶付
-- 隱私規則：
--   1. 個人帳戶只有自己看得到，另一半看不到名稱和餘額
--   2. 共同帳戶付的一定是共同支出，這樣兩個人看到的餘額才會一樣
--   3. 不能把錢記到別人的個人帳戶
--   4. 帳戶名稱不能放 8 碼以上的數字，避免把帳號、卡號存進來
-- 需要先執行 phase2a_finances.sql、phase6_categories.sql、phase9_activity.sql。可重複執行。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 帳戶
-- ---------------------------------------------------------------------
create table if not exists public.accounts (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households(id) on delete cascade,
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility      public.visibility not null default 'personal',
  name            text not null check (char_length(btrim(name)) between 1 and 20
                                       and char_length(regexp_replace(name, '[^0-9]', '', 'g')) < 8),
  kind            text not null default 'bank' check (kind in ('cash', 'bank', 'card', 'emoney', 'invest', 'other')),
  opening_balance integer not null default 0 check (opening_balance between -100000000 and 100000000),
  in_total        boolean not null default true,
  is_archived     boolean not null default false,
  position        integer not null default 0 check (position between 0 and 1000),
  updated_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
-- 誰的帳戶：null＝共用。只是標示，看不看得到由 visibility 決定
alter table public.accounts add column if not exists holder_id uuid references auth.users(id) on delete set null;
create index if not exists accounts_household_idx on public.accounts (household_id, position);

-- 這個帳戶在這個家，而且我看得到（共同的，或自己的）
create or replace function public.can_see_account(p_account uuid, p_household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.accounts a
    where a.id = p_account and a.household_id = p_household
      and public.is_household_member(a.household_id)
      and (a.visibility = 'shared' or a.owner_id = auth.uid())
  );
$$;

-- ---------------------------------------------------------------------
-- 收入
-- ---------------------------------------------------------------------
create table if not exists public.incomes (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  amount       integer not null check (amount > 0 and amount <= 10000000),
  received_on  date not null,
  category     text not null default 'salary',
  account_id   uuid references public.accounts(id) on delete set null,
  description  text not null default '' check (char_length(description) <= 120),
  notes        text check (notes is null or char_length(notes) <= 500),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.incomes drop constraint if exists incomes_category_check;
alter table public.incomes add constraint incomes_category_check check (
  category in ('salary', 'bonus', 'interest', 'gift', 'refund', 'other')
  or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
-- 固定收入
create table if not exists public.fixed_incomes (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  name         text not null check (char_length(btrim(name)) between 1 and 60),
  amount       integer not null check (amount > 0 and amount <= 10000000),
  category     text not null default 'salary' check (
    category in ('salary', 'bonus', 'interest', 'gift', 'refund', 'other')
    or category ~ '^c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  cycle        public.billing_cycle not null default 'monthly',
  next_due     date not null,
  auto_add     boolean not null default true,
  is_active    boolean not null default true,
  account_id   uuid references public.accounts(id) on delete set null,
  notes        text check (notes is null or char_length(notes) <= 500),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists fixed_incomes_household_idx on public.fixed_incomes (household_id, is_active, next_due);
alter table public.incomes add column if not exists fixed_income_id uuid references public.fixed_incomes(id) on delete set null;
create index if not exists incomes_household_date_idx on public.incomes (household_id, received_on desc);
create index if not exists incomes_account_idx on public.incomes (account_id);

-- ---------------------------------------------------------------------
-- 轉帳
-- ---------------------------------------------------------------------
create table if not exists public.transfers (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind         text not null default 'transfer' check (kind in ('transfer', 'adjust')),
  from_account uuid references public.accounts(id) on delete set null,
  to_account   uuid references public.accounts(id) on delete set null,
  amount       integer not null check (amount > 0 and amount <= 10000000),
  moved_on     date not null,
  description  text not null default '' check (char_length(description) <= 60),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint transfers_two_accounts check (from_account is null or to_account is null or from_account <> to_account)
);
create index if not exists transfers_household_date_idx on public.transfers (household_id, moved_on desc);
create index if not exists transfers_from_idx on public.transfers (from_account);
create index if not exists transfers_to_idx on public.transfers (to_account);

-- ---------------------------------------------------------------------
-- 常用範本
-- ---------------------------------------------------------------------
create table if not exists public.money_templates (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  kind         text not null default 'expense' check (kind in ('expense', 'income')),
  name         text not null check (char_length(btrim(name)) between 1 and 20),
  amount       integer check (amount is null or (amount > 0 and amount <= 10000000)),
  category     text not null default 'other' check (category ~ '^([a-z_]{1,30}|c:[0-9a-f-]{36})$'),
  account_id   uuid references public.accounts(id) on delete set null,
  position     integer not null default 0 check (position between 0 and 1000),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists money_templates_household_idx on public.money_templates (household_id, position);

-- ---------------------------------------------------------------------
-- 支出、固定支出：從哪個帳戶付
-- ---------------------------------------------------------------------
alter table public.expenses       add column if not exists account_id uuid references public.accounts(id) on delete set null;
alter table public.fixed_expenses add column if not exists account_id uuid references public.accounts(id) on delete set null;
alter table public.expenses       add column if not exists transfer_id uuid references public.transfers(id) on delete cascade;
create index if not exists expenses_transfer_idx on public.expenses (transfer_id);
create index if not exists expenses_account_idx on public.expenses (account_id);

-- ---------------------------------------------------------------------
-- triggers
-- ---------------------------------------------------------------------
drop trigger if exists accounts_guard on public.accounts;
create trigger accounts_guard before insert or update on public.accounts
  for each row execute function public.guard_owned_row();
create or replace function public.guard_account_holder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visibility = 'personal' then
    new.holder_id := new.owner_id; -- 只有我看得到的，一定是我的
  elsif new.holder_id is not null and (tg_op = 'INSERT' or new.holder_id is distinct from old.holder_id)
        and not public.is_user_in_household(new.household_id, new.holder_id) then
    raise exception '帳戶只能標成家裡的人' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists accounts_holder on public.accounts;
create trigger accounts_holder before insert or update on public.accounts
  for each row execute function public.guard_account_holder();
update public.accounts set holder_id = owner_id where visibility = 'personal' and holder_id is null;

drop trigger if exists incomes_guard on public.incomes;
create trigger incomes_guard before insert or update on public.incomes
  for each row execute function public.guard_owned_row();
drop trigger if exists fixed_incomes_guard on public.fixed_incomes;
create trigger fixed_incomes_guard before insert or update on public.fixed_incomes
  for each row execute function public.guard_owned_row();
drop trigger if exists money_templates_guard on public.money_templates;
create trigger money_templates_guard before insert or update on public.money_templates
  for each row execute function public.guard_owned_row();

-- 轉帳沒有「共同／只有我」，另外寫一個
create or replace function public.guard_transfer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id
       or new.household_id is distinct from old.household_id
       or new.kind is distinct from old.kind
       or new.created_at is distinct from old.created_at then
      raise exception 'owner_id, household_id, kind and created_at cannot be changed';
    end if;
    new.updated_at := now();
  end if;
  new.updated_by := auth.uid();
  return new;
end;
$$;
drop trigger if exists transfers_guard on public.transfers;
create trigger transfers_guard before insert or update on public.transfers
  for each row execute function public.guard_transfer();

-- 選的帳戶對不對：同一個家、不是別人的個人帳戶；個人的收支不能用共同帳戶
create or replace function public.guard_money_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.accounts%rowtype;
begin
  if new.account_id is null then
    return new;
  end if;
  -- 沒動到帳戶和「誰看得到」就不用再檢查（例如另一半改共同支出的金額）
  if tg_op = 'UPDATE' and new.account_id is not distinct from old.account_id
     and new.visibility is not distinct from old.visibility then
    return new;
  end if;
  -- 固定支出自動記帳：帳戶在設定固定支出時已經檢查過（fixed_expense_id 使用者不能自己填）
  if tg_table_name = 'expenses' and tg_op = 'INSERT' then
    if new.fixed_expense_id is not null and exists (
      select 1 from public.fixed_expenses f
      where f.id = new.fixed_expense_id and f.household_id = new.household_id
        and f.account_id = new.account_id and f.visibility = new.visibility
    ) then
      return new;
    end if;
  end if;
  if tg_table_name = 'incomes' and tg_op = 'INSERT' then
    if new.fixed_income_id is not null and exists (
      select 1 from public.fixed_incomes f
      where f.id = new.fixed_income_id and f.household_id = new.household_id
        and f.account_id = new.account_id and f.visibility = new.visibility
    ) then
      return new;
    end if;
  end if;

  select * into a from public.accounts where id = new.account_id;
  if not found or a.household_id <> new.household_id
     or (a.visibility = 'personal' and a.owner_id is distinct from auth.uid()) then
    raise exception '找不到這個帳戶' using errcode = '23514';
  end if;
  if tg_table_name <> 'money_templates' and a.visibility = 'shared' and new.visibility = 'personal' then
    raise exception '兩個人都看得到的帳戶，收支要記成「共同」，不然看到的餘額會不一樣' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists expenses_account on public.expenses;
create trigger expenses_account before insert or update on public.expenses
  for each row execute function public.guard_money_account();
drop trigger if exists fixed_expenses_account on public.fixed_expenses;
create trigger fixed_expenses_account before insert or update on public.fixed_expenses
  for each row execute function public.guard_money_account();
drop trigger if exists incomes_account on public.incomes;
create trigger incomes_account before insert or update on public.incomes
  for each row execute function public.guard_money_account();
drop trigger if exists fixed_incomes_account on public.fixed_incomes;
create trigger fixed_incomes_account before insert or update on public.fixed_incomes
  for each row execute function public.guard_money_account();
drop trigger if exists money_templates_account on public.money_templates;
create trigger money_templates_account before insert or update on public.money_templates
  for each row execute function public.guard_money_account();

-- 用過的帳戶不能直接刪，改成「不再使用」；不然以前的紀錄會找不到帳戶
create or replace function public.guard_account_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 or auth.uid() is null then
    return old; -- 整個家或帳號被刪除時一起刪
  end if;
  if exists (select 1 from public.expenses where account_id = old.id)
     or exists (select 1 from public.fixed_expenses where account_id = old.id)
     or exists (select 1 from public.incomes where account_id = old.id)
     or exists (select 1 from public.fixed_incomes where account_id = old.id)
     or exists (select 1 from public.transfers where from_account = old.id or to_account = old.id) then
    raise exception '這個帳戶已經有紀錄，不能刪除，可以改成「不再使用」' using errcode = '23514';
  end if;
  return old;
end;
$$;
drop trigger if exists accounts_delete_guard on public.accounts;
create trigger accounts_delete_guard before delete on public.accounts
  for each row execute function public.guard_account_delete();

-- ---------------------------------------------------------------------
-- 餘額：用查詢者自己的權限算（看不到的帳戶不會出現）
-- ---------------------------------------------------------------------
create or replace view public.account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.household_id,
  (a.opening_balance
    + coalesce((select sum(i.amount) from public.incomes i where i.account_id = a.id), 0)
    - coalesce((select sum(e.amount) from public.expenses e where e.account_id = a.id), 0)
    + coalesce((select sum(t.amount) from public.transfers t where t.to_account = a.id), 0)
    - coalesce((select sum(t.amount) from public.transfers t where t.from_account = a.id), 0)
  )::bigint as balance
from public.accounts a;

-- 某一天結束時的餘額（調整餘額用）；看不到的帳戶回傳 null
create or replace function public.account_balance_on(p_account uuid, p_date date)
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select (a.opening_balance
    + coalesce((select sum(i.amount) from public.incomes i where i.account_id = a.id and i.received_on <= p_date), 0)
    - coalesce((select sum(e.amount) from public.expenses e where e.account_id = a.id and e.spent_on <= p_date), 0)
    + coalesce((select sum(t.amount) from public.transfers t where t.to_account = a.id and t.moved_on <= p_date), 0)
    - coalesce((select sum(t.amount) from public.transfers t where t.from_account = a.id and t.moved_on <= p_date), 0)
  )::bigint
  from public.accounts a where a.id = p_account;
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.accounts        enable row level security;
alter table public.incomes         enable row level security;
alter table public.fixed_incomes   enable row level security;
alter table public.transfers       enable row level security;
alter table public.money_templates enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'incomes', 'fixed_incomes', 'money_templates'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = ''shared''))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated
      with check (owner_id = (select auth.uid()) and public.is_household_member(household_id))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated
      using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = ''shared''))
      with check (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = ''shared''))', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated
      using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = ''shared''))', t || '_delete', t);
  end loop;
end;
$$;

-- 這筆轉帳動得到嗎：填了的帳戶都要看得到，而且至少要有一個
create or replace function public.can_move_money(p_from uuid, p_to uuid, p_household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (p_from is not null or p_to is not null)
    and (p_from is null or public.can_see_account(p_from, p_household))
    and (p_to is null or public.can_see_account(p_to, p_household));
$$;

-- 轉帳：看得到其中一個帳戶就看得到這筆；兩個帳戶都看得到才能新增、修改、刪除
drop policy if exists transfers_select on public.transfers;
create policy transfers_select on public.transfers for select to authenticated
  using (public.is_household_member(household_id)
         and (public.can_see_account(from_account, household_id) or public.can_see_account(to_account, household_id)));
drop policy if exists transfers_insert on public.transfers;
create policy transfers_insert on public.transfers for insert to authenticated
  with check (owner_id = (select auth.uid())
              and public.can_move_money(from_account, to_account, household_id)
              -- 一般轉帳兩邊都要選；調整餘額可以只有一邊
              and (kind = 'adjust' or (from_account is not null and to_account is not null)));
drop policy if exists transfers_update on public.transfers;
create policy transfers_update on public.transfers for update to authenticated
  using (public.can_move_money(from_account, to_account, household_id))
  with check (public.can_move_money(from_account, to_account, household_id)
              and (kind = 'adjust' or (from_account is not null and to_account is not null)));
drop policy if exists transfers_delete on public.transfers;
create policy transfers_delete on public.transfers for delete to authenticated
  using (public.can_move_money(from_account, to_account, household_id));

-- ---------------------------------------------------------------------
-- 存一筆轉帳＋手續費（一起成功或一起失敗）。用呼叫者自己的權限執行，上面的規則都照樣檢查
-- ---------------------------------------------------------------------
create or replace function public.save_transfer(
  p_id           uuid,      -- null＝新增
  p_household_id uuid,
  p_from         uuid,
  p_to           uuid,
  p_amount       integer,
  p_moved_on     date,
  p_description  text,
  p_fee          integer default 0
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id   uuid := p_id;
  v_from public.accounts%rowtype;
  v_fee  public.expenses%rowtype;
begin
  if p_fee is null or p_fee < 0 or p_fee > 100000 then
    raise exception '手續費請填 0 到 100,000 元' using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.transfers (household_id, from_account, to_account, amount, moved_on, description)
    values (p_household_id, p_from, p_to, p_amount, p_moved_on, coalesce(p_description, ''))
    returning id into v_id;
  else
    update public.transfers
    set from_account = p_from, to_account = p_to, amount = p_amount, moved_on = p_moved_on, description = coalesce(p_description, '')
    where id = v_id and household_id = p_household_id;
    if not found then
      raise exception '找不到這筆轉帳，或沒有權限修改' using errcode = '42501';
    end if;
  end if;

  select * into v_fee from public.expenses where transfer_id = v_id order by created_at limit 1;
  if v_fee.id is not null and p_fee > 0 and v_fee.account_id = p_from then
    update public.expenses set amount = p_fee, spent_on = p_moved_on where id = v_fee.id;
    return v_id;
  end if;
  if v_fee.id is not null then
    delete from public.expenses where id = v_fee.id;
  end if;
  if p_fee > 0 then
    -- 手續費從轉出的帳戶扣；共同帳戶的算共同支出，自己帳戶的算個人支出
    select * into v_from from public.accounts where id = p_from;
    insert into public.expenses (household_id, visibility, amount, spent_on, category, payer_id, payment_method, description, account_id, transfer_id)
    values (p_household_id, v_from.visibility, p_fee, p_moved_on, 'other',
            case when v_from.visibility = 'shared' then v_from.holder_id else auth.uid() end,
            (case v_from.kind when 'cash' then 'cash' when 'card' then 'card' when 'emoney' then 'mobile' when 'bank' then 'transfer' else 'other' end)::public.payment_method,
            '轉帳手續費', p_from, v_id);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 固定支出：記帳時一起帶入帳戶
-- ---------------------------------------------------------------------
create or replace function public.account_payment(p_account uuid, p_default public.payment_method)
returns public.payment_method
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case a.kind when 'cash' then 'cash' when 'card' then 'card' when 'emoney' then 'mobile' when 'bank' then 'transfer' else 'other' end::public.payment_method
    from public.accounts a where a.id = p_account), p_default);
$$;

create or replace function public.pay_fixed_expense(
  p_fixed_id uuid,
  p_paid_on  date default null,
  p_amount   integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_f   public.fixed_expenses%rowtype;
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_f from public.fixed_expenses where id = p_fixed_id for update;

  if not found
     or not public.is_household_member(v_f.household_id)
     or (v_f.visibility = 'personal' and v_f.owner_id <> v_uid) then
    raise exception 'fixed expense not found';
  end if;
  if p_amount is not null and (p_amount <= 0 or p_amount > 10000000) then
    raise exception 'invalid amount';
  end if;

  insert into public.expenses (household_id, owner_id, visibility, amount, spent_on, category,
                               payer_id, payment_method, description, fixed_expense_id, account_id, updated_by)
  values (v_f.household_id, v_uid, v_f.visibility, coalesce(p_amount, v_f.amount),
          coalesce(p_paid_on, public.taipei_today()), v_f.category,
          case when v_f.visibility = 'personal' then v_uid
               when v_f.account_id is not null then v_f.payer_id
               else coalesce(v_f.payer_id, v_uid) end,
          public.account_payment(v_f.account_id, case when v_f.auto_pay then 'transfer'::public.payment_method else 'other'::public.payment_method end),
          v_f.name, v_f.id, v_f.account_id, v_uid)
  returning id into v_id;

  update public.fixed_expenses
  set next_due = (v_f.next_due + public.cycle_interval(v_f.cycle))::date,
      updated_by = v_uid,
      updated_at = now()
  where id = v_f.id;

  return v_id;
end;
$$;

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
      and next_due <= v_today
      and (visibility = 'shared' or owner_id = v_uid)
    for update skip locked
  loop
    v_loops := 0;
    while v_f.next_due <= v_today and v_loops < 24 loop
      insert into public.expenses (household_id, owner_id, visibility, amount, spent_on, category,
                                   payer_id, payment_method, description, fixed_expense_id, account_id, updated_by)
      values (v_f.household_id, v_uid, v_f.visibility, v_f.amount, v_f.next_due, v_f.category,
              case when v_f.visibility = 'personal' then v_uid
                   when v_f.account_id is not null then v_f.payer_id
                   else coalesce(v_f.payer_id, v_uid) end,
              public.account_payment(v_f.account_id, 'transfer'), v_f.name, v_f.id, v_f.account_id, v_uid);
      v_f.next_due := (v_f.next_due + public.cycle_interval(v_f.cycle))::date;
      v_loops := v_loops + 1;
      v_count := v_count + 1;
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
      and next_due <= v_today
      and (visibility = 'shared' or owner_id = v_uid)
    for update skip locked
  loop
    v_loops := 0;
    while v_i.next_due <= v_today and v_loops < 24 loop
      insert into public.incomes (household_id, owner_id, visibility, amount, received_on, category, account_id, description, fixed_income_id, updated_by)
      values (v_i.household_id, v_uid, v_i.visibility, v_i.amount, v_i.next_due, v_i.category, v_i.account_id, v_i.name, v_i.id, v_uid);
      v_i.next_due := (v_i.next_due + public.cycle_interval(v_i.cycle))::date;
      v_loops := v_loops + 1;
      v_count := v_count + 1;
    end loop;

    update public.fixed_incomes
    set next_due = v_i.next_due, updated_by = v_uid, updated_at = now()
    where id = v_i.id;
  end loop;

  return v_count;
end;
$$;

-- 固定收入「收到了」→ 記一筆收入，下次日期往後推一期
create or replace function public.receive_fixed_income(
  p_fixed_id    uuid,
  p_received_on date default null,
  p_amount      integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_i   public.fixed_incomes%rowtype;
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  select * into v_i from public.fixed_incomes where id = p_fixed_id for update;
  if not found
     or not public.is_household_member(v_i.household_id)
     or (v_i.visibility = 'personal' and v_i.owner_id <> v_uid) then
    raise exception '找不到這個固定收入，可能已被刪除';
  end if;
  if p_amount is not null and (p_amount <= 0 or p_amount > 10000000) then
    raise exception 'invalid amount';
  end if;
  insert into public.incomes (household_id, owner_id, visibility, amount, received_on, category, account_id, description, fixed_income_id, updated_by)
  values (v_i.household_id, v_uid, v_i.visibility, coalesce(p_amount, v_i.amount), coalesce(p_received_on, public.taipei_today()),
          v_i.category, v_i.account_id, v_i.name, v_i.id, v_uid)
  returning id into v_id;
  update public.fixed_incomes
  set next_due = (v_i.next_due + public.cycle_interval(v_i.cycle))::date, updated_by = v_uid, updated_at = now()
  where id = v_i.id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 自訂分類：多一種「收入」
-- ---------------------------------------------------------------------
alter table public.category_settings drop constraint if exists category_settings_kind_check;
alter table public.category_settings add constraint category_settings_kind_check
  check (kind in ('expense', 'income', 'task', 'shopping', 'note', 'recipe'));

create or replace function public.guard_category_setting()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed text[];
begin
  if tg_op = 'UPDATE' then
    if new.household_id is distinct from old.household_id
       or new.kind is distinct from old.kind
       or new.builtin is distinct from old.builtin
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at then
      raise exception 'household_id, kind, builtin, created_by and created_at cannot be changed';
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- 內建分類只能是清單裡的值
  if new.builtin is not null then
    allowed := case new.kind
      when 'expense'  then array['food','dining','transport','household','shopping','entertainment','medical','insurance','bills','gifts','travel','other']
      when 'income'   then array['salary','bonus','interest','gift','refund','other']
      when 'task'     then array['cleaning','laundry','shopping','bills','repairs','administration','other']
      when 'shopping' then array['groceries','household_supplies','personal_care','other']
      when 'note'     then array['discussion','plans','together','ideas','decisions','other']
      when 'recipe'   then array['breakfast','lunch','dinner','soup','side','dessert','meal_prep','other']
    end;
    if not (new.builtin = any(allowed)) then
      raise exception '不認得的內建分類' using errcode = '23514';
    end if;
  elsif (select count(*) from public.category_settings c
          where c.household_id = new.household_id and c.kind = new.kind and c.builtin is null) >= 30 then
    raise exception '每一種最多 30 個自訂分類' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.release_custom_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v text := 'c:' || old.id::text;
begin
  if old.builtin is not null then
    return old;
  end if;
  case old.kind
    when 'expense' then
      update public.expenses set category = 'other' where household_id = old.household_id and category = v;
      update public.fixed_expenses set category = 'other' where household_id = old.household_id and category = v;
      update public.money_templates set category = 'other' where household_id = old.household_id and category = v;
      delete from public.budgets where household_id = old.household_id and category = v;
    when 'income' then
      update public.incomes set category = 'other' where household_id = old.household_id and category = v;
      update public.fixed_incomes set category = 'other' where household_id = old.household_id and category = v;
      update public.money_templates set category = 'other' where household_id = old.household_id and category = v;
    when 'task' then
      update public.household_tasks set category = null where household_id = old.household_id and category = v;
    when 'shopping' then
      update public.shopping_items set category = 'other' where household_id = old.household_id and category = v;
    when 'note' then
      update public.household_notes set category = 'other' where household_id = old.household_id and category = v;
    when 'recipe' then
      update public.recipes set category = 'other' where household_id = old.household_id and category = v;
  end case;
  return old;
end;
$$;

drop trigger if exists incomes_custom_category on public.incomes;
create trigger incomes_custom_category before insert or update of category on public.incomes
  for each row execute function public.guard_custom_category('income');
drop trigger if exists fixed_incomes_custom_category on public.fixed_incomes;
create trigger fixed_incomes_custom_category before insert or update of category on public.fixed_incomes
  for each row execute function public.guard_custom_category('income');
drop trigger if exists money_templates_custom_expense on public.money_templates;
create trigger money_templates_custom_expense before insert or update on public.money_templates
  for each row when (new.kind = 'expense') execute function public.guard_custom_category('expense');
drop trigger if exists money_templates_custom_income on public.money_templates;
create trigger money_templates_custom_income before insert or update on public.money_templates
  for each row when (new.kind = 'income') execute function public.guard_custom_category('income');

-- ---------------------------------------------------------------------
-- 小鈴鐺：共同的收入、共同帳戶（只記名稱和金額；個人的一律不記）
-- ---------------------------------------------------------------------
create or replace function public.log_money_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r        jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_actor  uuid := auth.uid();
  v_title  text;
  v_detail text;
begin
  if v_actor is null or pg_trigger_depth() > 1 or r->>'visibility' <> 'shared' then
    return null;
  end if;
  if tg_op = 'UPDATE' and (to_jsonb(old) - 'updated_at' - 'updated_by') = (to_jsonb(new) - 'updated_at' - 'updated_by') then
    return null;
  end if;
  if tg_table_name = 'incomes' then
    v_title := nullif(r->>'description', '');
    v_detail := 'NT$' || to_char((r->>'amount')::int, 'FM999,999,999');
  else
    v_title := r->>'name';
  end if;
  -- 10 分鐘內同一人一直改同一筆，只留一則
  if tg_op = 'UPDATE' and exists (
    select 1 from public.activity_log a
    where a.row_id = (r->>'id')::uuid and a.actor_id = v_actor and a.action in ('insert', 'update')
      and a.created_at > now() - interval '10 minutes') then
    update public.activity_log a set title = left(v_title, 120), detail = left(v_detail, 120)
      where a.row_id = (r->>'id')::uuid and a.actor_id = v_actor and a.action in ('insert', 'update')
        and a.created_at > now() - interval '10 minutes';
    return null;
  end if;
  insert into public.activity_log (household_id, actor_id, entity, action, row_id, title, detail)
  values ((r->>'household_id')::uuid, v_actor, tg_argv[0], lower(tg_op), (r->>'id')::uuid, left(v_title, 120), left(v_detail, 120));
  return null;
end;
$$;
drop trigger if exists incomes_activity on public.incomes;
create trigger incomes_activity after insert or update or delete on public.incomes
  for each row execute function public.log_money_activity('income');
drop trigger if exists fixed_incomes_activity on public.fixed_incomes;
create trigger fixed_incomes_activity after insert or update or delete on public.fixed_incomes
  for each row execute function public.log_money_activity('fixed_income');
drop trigger if exists accounts_activity on public.accounts;
create trigger accounts_activity after insert or update or delete on public.accounts
  for each row execute function public.log_money_activity('account');

-- ---------------------------------------------------------------------
-- 明確授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.accounts, public.incomes, public.fixed_incomes, public.transfers, public.money_templates, public.account_balances from anon, authenticated;

-- 「共同／只有我」建立後不能改：帳戶裡可能已經有另一半看不到的紀錄
grant select, delete on public.accounts to authenticated;
grant insert (household_id, visibility, holder_id, name, kind, opening_balance, in_total, is_archived, position) on public.accounts to authenticated;
grant update (holder_id, name, kind, opening_balance, in_total, is_archived, position) on public.accounts to authenticated;

grant select, delete on public.incomes to authenticated;
grant insert (household_id, visibility, amount, received_on, category, account_id, description, notes) on public.incomes to authenticated;
grant update (visibility, amount, received_on, category, account_id, description, notes) on public.incomes to authenticated;

grant select, delete on public.fixed_incomes to authenticated;
grant insert (household_id, visibility, name, amount, category, cycle, next_due, auto_add, is_active, account_id, notes) on public.fixed_incomes to authenticated;
grant update (visibility, name, amount, category, cycle, next_due, auto_add, is_active, account_id, notes) on public.fixed_incomes to authenticated;

grant select, delete on public.transfers to authenticated;
grant insert (household_id, kind, from_account, to_account, amount, moved_on, description) on public.transfers to authenticated;
grant update (from_account, to_account, amount, moved_on, description) on public.transfers to authenticated;

grant select, delete on public.money_templates to authenticated;
grant insert (household_id, visibility, kind, name, amount, category, account_id, position) on public.money_templates to authenticated;
grant update (visibility, kind, name, amount, category, account_id, position) on public.money_templates to authenticated;

grant select on public.account_balances to authenticated;

grant insert (account_id, transfer_id), update (account_id) on public.expenses to authenticated;
grant insert (account_id), update (account_id) on public.fixed_expenses to authenticated;

revoke execute on function
  public.can_see_account(uuid, uuid),
  public.can_move_money(uuid, uuid, uuid),
  public.account_balance_on(uuid, date),
  public.save_transfer(uuid, uuid, uuid, uuid, integer, date, text, integer),
  public.account_payment(uuid, public.payment_method),
  public.guard_transfer(),
  public.guard_account_holder(),
  public.guard_money_account(),
  public.guard_account_delete(),
  public.log_money_activity(),
  public.guard_category_setting(),
  public.release_custom_category(),
  public.pay_fixed_expense(uuid, date, integer),
  public.receive_fixed_income(uuid, date, integer),
  public.settle_auto_payments(uuid)
  from public, anon, authenticated;
grant execute on function
  public.can_see_account(uuid, uuid),
  public.can_move_money(uuid, uuid, uuid),
  public.account_balance_on(uuid, date),
  public.save_transfer(uuid, uuid, uuid, uuid, integer, date, text, integer),
  public.pay_fixed_expense(uuid, date, integer),
  public.receive_fixed_income(uuid, date, integer),
  public.settle_auto_payments(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Realtime（仍受 RLS 保護）
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'incomes', 'fixed_incomes', 'transfers', 'money_templates'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object or undefined_object then null;
    end;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
