-- =====================================================================
-- THE ART OF ADULTING · Phase 2a Finances
-- 內容：expenses（支出）/ fixed_expenses（固定支出）/ budgets（每月預算）
--       以及 RLS、欄位授權、繳費與自動扣款函式
-- 前提：已經執行過 phase1.sql
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- 原則：
--   1. 每張表都開 RLS；anon 沒有任何權限
--   2. personal 只有建立者看得到；shared 限同一個 household 成員
--   3. 新增／修改只開放必要欄位，owner_id 由資料庫自動帶入，無法偽造
--   4. 金額一律用整數（新台幣元）
-- =====================================================================

do $$ begin
  create type public.payment_method as enum ('cash', 'card', 'transfer', 'mobile', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.billing_cycle as enum ('monthly', 'bimonthly', 'quarterly', 'semiannual', 'yearly');
exception when duplicate_object then null; end $$;

-- 支出類別（前端顯示中文）
--   food 食材雜貨 / dining 外食 / transport 交通 / household 居家 / shopping 購物
--   entertainment 娛樂 / medical 醫療 / insurance 保險與年金 / bills 帳單與通訊
--   gifts 禮物 / travel 旅行 / other 其他

-- ---------------------------------------------------------------------
-- 共用 trigger：保護 owner / household / created_at，記錄最後更新者
-- ---------------------------------------------------------------------
create or replace function public.guard_owned_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.updated_by := auth.uid();
    return new;
  end if;

  if new.owner_id is distinct from old.owner_id
     or new.household_id is distinct from old.household_id
     or new.created_at is distinct from old.created_at then
    raise exception 'owner_id, household_id and created_at cannot be changed';
  end if;

  if new.visibility is distinct from old.visibility and old.owner_id <> auth.uid() then
    raise exception 'only the owner can change visibility';
  end if;

  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

-- 台灣日期（Supabase 伺服器是 UTC）
create or replace function public.taipei_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Taipei')::date;
$$;

create or replace function public.cycle_interval(c public.billing_cycle)
returns interval
language sql
immutable
set search_path = ''
as $$
  select case c
    when 'monthly'    then interval '1 month'
    when 'bimonthly'  then interval '2 months'
    when 'quarterly'  then interval '3 months'
    when 'semiannual' then interval '6 months'
    else interval '1 year'
  end;
$$;

-- ---------------------------------------------------------------------
-- fixed_expenses：固定支出（手機費、國民年金、房租、保險費…）
-- ---------------------------------------------------------------------
create table if not exists public.fixed_expenses (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  name         text not null check (char_length(name) between 1 and 60),
  amount       integer not null check (amount > 0 and amount <= 10000000),
  category     text not null default 'bills' check (category in
               ('food','dining','transport','household','shopping','entertainment',
                'medical','insurance','bills','gifts','travel','other')),
  cycle        public.billing_cycle not null default 'monthly',
  next_due     date not null,
  payer_id     uuid references auth.users(id) on delete set null,
  auto_pay     boolean not null default false,
  is_active    boolean not null default true,
  notes        text check (notes is null or char_length(notes) <= 500),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- 個人項目的付款人只能是自己
  constraint fixed_expenses_personal_payer check (visibility = 'shared' or payer_id is null or payer_id = owner_id)
);

create index if not exists fixed_expenses_household_idx
  on public.fixed_expenses (household_id, is_active, next_due);

-- ---------------------------------------------------------------------
-- expenses：每一筆支出
-- ---------------------------------------------------------------------
create table if not exists public.expenses (
  id               uuid primary key default gen_random_uuid(),
  household_id     uuid not null references public.households(id) on delete cascade,
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility       public.visibility not null default 'personal',
  amount           integer not null check (amount > 0 and amount <= 10000000),
  spent_on         date not null,
  category         text not null default 'other' check (category in
                   ('food','dining','transport','household','shopping','entertainment',
                    'medical','insurance','bills','gifts','travel','other')),
  payer_id         uuid references auth.users(id) on delete set null,
  payment_method   public.payment_method not null default 'cash',
  description      text not null default '' check (char_length(description) <= 120),
  notes            text check (notes is null or char_length(notes) <= 500),
  fixed_expense_id uuid references public.fixed_expenses(id) on delete set null,
  updated_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint expenses_personal_payer check (visibility = 'shared' or payer_id is null or payer_id = owner_id)
);

create index if not exists expenses_household_date_idx
  on public.expenses (household_id, spent_on desc);

-- ---------------------------------------------------------------------
-- budgets：每月預算（每個月都適用，可隨時修改）
--   category 為 null = 總預算
--   shared = 家庭共同預算；personal = 自己的個人預算
-- ---------------------------------------------------------------------
create table if not exists public.budgets (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'shared',
  category     text check (category is null or category in
               ('food','dining','transport','household','shopping','entertainment',
                'medical','insurance','bills','gifts','travel','other')),
  amount       integer not null check (amount >= 0 and amount <= 10000000),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 同一個範圍、同一個類別只能有一筆
create unique index if not exists budgets_one_per_scope
  on public.budgets (
    household_id,
    visibility,
    (case when visibility = 'personal' then owner_id else '00000000-0000-0000-0000-000000000000'::uuid end),
    (coalesce(category, '__total__'))
  );

-- ---------------------------------------------------------------------
-- triggers
-- ---------------------------------------------------------------------
drop trigger if exists fixed_expenses_guard on public.fixed_expenses;
create trigger fixed_expenses_guard
  before insert or update on public.fixed_expenses
  for each row execute function public.guard_owned_row();

drop trigger if exists expenses_guard on public.expenses;
create trigger expenses_guard
  before insert or update on public.expenses
  for each row execute function public.guard_owned_row();

drop trigger if exists budgets_guard on public.budgets;
create trigger budgets_guard
  before insert or update on public.budgets
  for each row execute function public.guard_owned_row();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.fixed_expenses enable row level security;
alter table public.expenses       enable row level security;
alter table public.budgets        enable row level security;

-- fixed_expenses
drop policy if exists fixed_expenses_select on public.fixed_expenses;
create policy fixed_expenses_select on public.fixed_expenses
  for select to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists fixed_expenses_insert on public.fixed_expenses;
create policy fixed_expenses_insert on public.fixed_expenses
  for insert to authenticated
  with check (owner_id = (select auth.uid())
              and public.is_household_member(household_id)
              and (payer_id is null or public.is_user_in_household(household_id, payer_id)));

drop policy if exists fixed_expenses_update on public.fixed_expenses;
create policy fixed_expenses_update on public.fixed_expenses
  for update to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id)
              and (owner_id = (select auth.uid()) or visibility = 'shared')
              and (payer_id is null or public.is_user_in_household(household_id, payer_id)));

drop policy if exists fixed_expenses_delete on public.fixed_expenses;
create policy fixed_expenses_delete on public.fixed_expenses
  for delete to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

-- expenses
drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses
  for select to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists expenses_insert on public.expenses;
create policy expenses_insert on public.expenses
  for insert to authenticated
  with check (owner_id = (select auth.uid())
              and public.is_household_member(household_id)
              and (payer_id is null or public.is_user_in_household(household_id, payer_id)));

drop policy if exists expenses_update on public.expenses;
create policy expenses_update on public.expenses
  for update to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id)
              and (owner_id = (select auth.uid()) or visibility = 'shared')
              and (payer_id is null or public.is_user_in_household(household_id, payer_id)));

drop policy if exists expenses_delete on public.expenses;
create policy expenses_delete on public.expenses
  for delete to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

-- budgets
drop policy if exists budgets_select on public.budgets;
create policy budgets_select on public.budgets
  for select to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists budgets_insert on public.budgets;
create policy budgets_insert on public.budgets
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));

drop policy if exists budgets_update on public.budgets;
create policy budgets_update on public.budgets
  for update to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id)
              and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists budgets_delete on public.budgets;
create policy budgets_delete on public.budgets
  for delete to authenticated
  using (public.is_household_member(household_id)
         and (owner_id = (select auth.uid()) or visibility = 'shared'));

-- ---------------------------------------------------------------------
-- RPC：固定支出「已繳」→ 記一筆支出並把下次繳費日往後推一期
-- ---------------------------------------------------------------------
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
                               payer_id, payment_method, description, fixed_expense_id, updated_by)
  values (v_f.household_id, v_uid, v_f.visibility, coalesce(p_amount, v_f.amount),
          coalesce(p_paid_on, public.taipei_today()), v_f.category,
          case when v_f.visibility = 'personal' then v_uid else coalesce(v_f.payer_id, v_uid) end,
          case when v_f.auto_pay then 'transfer'::public.payment_method else 'other'::public.payment_method end,
          v_f.name, v_f.id, v_uid)
  returning id into v_id;

  update public.fixed_expenses
  set next_due = (v_f.next_due + public.cycle_interval(v_f.cycle))::date,
      updated_by = v_uid,
      updated_at = now()
  where id = v_f.id;

  return v_id;
end;
$$;

-- RPC：自動扣款的項目，到期後自動記帳（打開 App 時執行）
-- 用 row lock 避免兩個人同時打開時重複記帳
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
                                   payer_id, payment_method, description, fixed_expense_id, updated_by)
      values (v_f.household_id, v_uid, v_f.visibility, v_f.amount, v_f.next_due, v_f.category,
              case when v_f.visibility = 'personal' then v_uid else coalesce(v_f.payer_id, v_uid) end,
              'transfer', v_f.name, v_f.id, v_uid);
      v_f.next_due := (v_f.next_due + public.cycle_interval(v_f.cycle))::date;
      v_loops := v_loops + 1;
      v_count := v_count + 1;
    end loop;

    update public.fixed_expenses
    set next_due = v_f.next_due, updated_by = v_uid, updated_at = now()
    where id = v_f.id;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- 明確授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.fixed_expenses, public.expenses, public.budgets from anon, authenticated;

grant select, delete on public.fixed_expenses to authenticated;
grant insert (household_id, visibility, name, amount, category, cycle, next_due, payer_id, auto_pay, is_active, notes)
  on public.fixed_expenses to authenticated;
grant update (visibility, name, amount, category, cycle, next_due, payer_id, auto_pay, is_active, notes)
  on public.fixed_expenses to authenticated;

grant select, delete on public.expenses to authenticated;
grant insert (household_id, visibility, amount, spent_on, category, payer_id, payment_method, description, notes)
  on public.expenses to authenticated;
grant update (visibility, amount, spent_on, category, payer_id, payment_method, description, notes)
  on public.expenses to authenticated;

grant select, delete on public.budgets to authenticated;
grant insert (household_id, visibility, category, amount) on public.budgets to authenticated;
grant update (amount) on public.budgets to authenticated;

revoke execute on function
  public.guard_owned_row(),
  public.taipei_today(),
  public.cycle_interval(public.billing_cycle),
  public.pay_fixed_expense(uuid, date, integer),
  public.settle_auto_payments(uuid)
  from public, anon, authenticated;

grant execute on function
  public.pay_fixed_expense(uuid, date, integer),
  public.settle_auto_payments(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Realtime（仍受 RLS 保護）
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.expenses;
exception when duplicate_object then null; when undefined_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.fixed_expenses;
exception when duplicate_object then null; when undefined_object then null; end $$;
