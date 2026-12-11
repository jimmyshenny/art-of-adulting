-- =====================================================================
-- THE ART OF ADULTING · Phase 1 Foundation
-- 內容：profiles / households / household_members / household_invitations
--       / household_tasks，以及所有 RLS、權限與 RPC 函式
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run
-- 原則：
--   1. 每張表都開 RLS；anon（未登入）沒有任何表格權限
--   2. 權限明確授予（不依賴「自動授權」）
--   3. 建立 household、邀請、加入都走伺服器端函式，前端無法直接改成員資料
--   4. owner_id / household_id 一旦建立就不能被修改
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 共用型別與函式
-- ---------------------------------------------------------------------
do $$ begin
  create type public.visibility as enum ('personal', 'shared');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.member_role as enum ('owner', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_priority as enum ('low', 'normal', 'high');
exception when duplicate_object then null; end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles：每位使用者一筆，註冊時自動建立
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  avatar_url   text check (avatar_url is null or char_length(avatar_url) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1), ''), 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- households / household_members
-- ---------------------------------------------------------------------
create table if not exists public.households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace trigger households_updated_at
  before update on public.households
  for each row execute function public.set_updated_at();

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         public.member_role not null default 'member',
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- 第一階段：每位使用者只屬於一個 household
create unique index if not exists household_members_one_per_user
  on public.household_members (user_id);

-- 判斷目前登入者是否為某 household 成員（RLS 共用）
create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = auth.uid()
  );
$$;

-- 判斷某位使用者是否為某 household 成員（例如：任務指派對象）
create or replace function public.is_user_in_household(hid uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = uid
  );
$$;

-- 兩人是否在同一個 household（讀取對方顯示名稱用）
create or replace function public.shares_household_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members a
    join public.household_members b on a.household_id = b.household_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- ---------------------------------------------------------------------
-- household_invitations：只存邀請碼的雜湊，不存明碼
-- ---------------------------------------------------------------------
create table if not exists public.household_invitations (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  code_hash    text not null unique,
  code_hint    text not null,             -- 末 4 碼，方便辨認
  invited_by   uuid not null references auth.users(id),
  expires_at   timestamptz not null,
  used_by      uuid references auth.users(id),
  used_at      timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- household_tasks：首頁 Shared To-do 與家庭任務
-- ---------------------------------------------------------------------
create table if not exists public.household_tasks (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  title        text not null check (char_length(title) between 1 and 120),
  notes        text check (notes is null or char_length(notes) <= 2000),
  assignee_id  uuid references auth.users(id) on delete set null,
  due_date     date,
  remind_on    date,
  priority     public.task_priority not null default 'normal',
  is_done      boolean not null default false,
  completed_at timestamptz,
  completed_by uuid references auth.users(id) on delete set null,
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists household_tasks_household_idx
  on public.household_tasks (household_id, is_done, due_date);

-- 保護欄位：owner_id / household_id / created_at 不可修改；
-- 只有擁有者能改 visibility；自動記錄完成者與最後更新者
create or replace function public.guard_task_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id
     or new.household_id is distinct from old.household_id
     or new.created_at is distinct from old.created_at then
    raise exception 'owner_id, household_id and created_at cannot be changed';
  end if;

  if new.visibility is distinct from old.visibility and old.owner_id <> auth.uid() then
    raise exception 'only the owner can change visibility';
  end if;

  if new.is_done and not old.is_done then
    new.completed_at := now();
    new.completed_by := auth.uid();
  elsif not new.is_done then
    new.completed_at := null;
    new.completed_by := null;
  else
    new.completed_at := old.completed_at;
    new.completed_by := old.completed_by;
  end if;

  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create or replace trigger household_tasks_guard
  before update on public.household_tasks
  for each row execute function public.guard_task_update();

create or replace function public.prepare_task_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := auth.uid();
  if new.is_done then
    new.completed_at := now();
    new.completed_by := auth.uid();
  else
    new.completed_at := null;
    new.completed_by := null;
  end if;
  return new;
end;
$$;

create or replace trigger household_tasks_prepare_insert
  before insert on public.household_tasks
  for each row execute function public.prepare_task_insert();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.households            enable row level security;
alter table public.household_members     enable row level security;
alter table public.household_invitations enable row level security;
alter table public.household_tasks       enable row level security;

-- profiles：看得到自己與同一個 household 的成員；只能改自己
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_household_with(id));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- households：成員可讀；只有 owner 可改名稱；新增走 create_household()
drop policy if exists households_select on public.households;
create policy households_select on public.households
  for select to authenticated
  using (public.is_household_member(id));

drop policy if exists households_update on public.households;
create policy households_update on public.households
  for update to authenticated
  using (exists (
    select 1 from public.household_members m
    where m.household_id = id and m.user_id = (select auth.uid()) and m.role = 'owner'))
  with check (exists (
    select 1 from public.household_members m
    where m.household_id = id and m.user_id = (select auth.uid()) and m.role = 'owner'));

-- household_members：成員可讀；新增／修改／刪除只能透過函式
drop policy if exists household_members_select on public.household_members;
create policy household_members_select on public.household_members
  for select to authenticated
  using (public.is_household_member(household_id));

-- household_invitations：成員可讀（看有效邀請）；其餘走函式
drop policy if exists household_invitations_select on public.household_invitations;
create policy household_invitations_select on public.household_invitations
  for select to authenticated
  using (public.is_household_member(household_id));

-- household_tasks：personal 只有擁有者；shared 限同 household 成員
drop policy if exists household_tasks_select on public.household_tasks;
create policy household_tasks_select on public.household_tasks
  for select to authenticated
  using (
    public.is_household_member(household_id)
    and (
      owner_id = (select auth.uid())
      or visibility = 'shared'
    )
  );

drop policy if exists household_tasks_insert on public.household_tasks;
create policy household_tasks_insert on public.household_tasks
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and public.is_household_member(household_id)
    and (assignee_id is null or public.is_user_in_household(household_id, assignee_id))
  );

drop policy if exists household_tasks_update on public.household_tasks;
create policy household_tasks_update on public.household_tasks
  for update to authenticated
  using (
    public.is_household_member(household_id)
    and (owner_id = (select auth.uid()) or visibility = 'shared')
  )
  with check (
    public.is_household_member(household_id)
    and (owner_id = (select auth.uid()) or visibility = 'shared')
    and (assignee_id is null or public.is_user_in_household(household_id, assignee_id))
  );

drop policy if exists household_tasks_delete on public.household_tasks;
create policy household_tasks_delete on public.household_tasks
  for delete to authenticated
  using (
    public.is_household_member(household_id)
    and (owner_id = (select auth.uid()) or visibility = 'shared')
  );

-- ---------------------------------------------------------------------
-- RPC 函式：建立 household、邀請、加入、撤銷
-- ---------------------------------------------------------------------
create or replace function public.create_household(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    raise exception 'already in a household';
  end if;
  if p_name is null or char_length(trim(p_name)) = 0 or char_length(trim(p_name)) > 60 then
    raise exception 'invalid household name';
  end if;

  insert into public.households (name, created_by)
  values (trim(p_name), v_uid)
  returning id into v_id;

  insert into public.household_members (household_id, user_id, role)
  values (v_id, v_uid, 'owner');

  return v_id;
end;
$$;

-- 產生邀請碼：回傳明碼「僅此一次」，資料庫只存雜湊；7 天有效；同時最多 3 組有效邀請
create or replace function public.create_invitation(p_household_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes    bytea;
  v_code     text := '';
  v_expires  timestamptz := now() + interval '7 days';
  i          int;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if not public.is_household_member(p_household_id) then
    raise exception 'not a member of this household';
  end if;
  if (select count(*) from public.household_invitations inv
      where inv.household_id = p_household_id
        and inv.used_at is null and inv.revoked_at is null
        and inv.expires_at > now()) >= 3 then
    raise exception 'too many active invitations';
  end if;

  v_bytes := extensions.gen_random_bytes(12);
  for i in 0..11 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % length(v_alphabet)) + 1, 1);
  end loop;

  insert into public.household_invitations (household_id, code_hash, code_hint, invited_by, expires_at)
  values (
    p_household_id,
    encode(extensions.digest(v_code, 'sha256'), 'hex'),
    right(v_code, 4),
    v_uid,
    v_expires
  );

  return query select v_code, v_expires;
end;
$$;

create or replace function public.accept_invitation(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_inv  public.household_invitations%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if char_length(v_code) <> 12 then
    raise exception 'invalid or expired invitation';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    raise exception 'already in a household';
  end if;

  select * into v_inv
  from public.household_invitations
  where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex')
  for update;

  if not found
     or v_inv.used_at is not null
     or v_inv.revoked_at is not null
     or v_inv.expires_at <= now() then
    raise exception 'invalid or expired invitation';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (v_inv.household_id, v_uid, 'member');

  update public.household_invitations
  set used_by = v_uid, used_at = now()
  where id = v_inv.id;

  return v_inv.household_id;
end;
$$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hid uuid;
begin
  select household_id into v_hid
  from public.household_invitations where id = p_invitation_id;

  if v_hid is null or not public.is_household_member(v_hid) then
    raise exception 'invitation not found';
  end if;

  update public.household_invitations
  set revoked_at = now()
  where id = p_invitation_id and used_at is null and revoked_at is null;
end;
$$;

-- ---------------------------------------------------------------------
-- 明確授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.households, public.household_members,
              public.household_invitations, public.household_tasks
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

grant select on public.households to authenticated;
grant update (name) on public.households to authenticated;

grant select on public.household_members to authenticated;

grant select (id, household_id, code_hint, invited_by, expires_at, used_by, used_at, revoked_at, created_at)
  on public.household_invitations to authenticated;

grant select, insert, delete on public.household_tasks to authenticated;
grant update (visibility, title, notes, assignee_id, due_date, remind_on, priority, is_done)
  on public.household_tasks to authenticated;

-- 函式：先全部收回，再只開放給已登入使用者
revoke execute on function
  public.set_updated_at(),
  public.handle_new_user(),
  public.guard_task_update(),
  public.prepare_task_insert(),
  public.is_household_member(uuid),
  public.is_user_in_household(uuid, uuid),
  public.shares_household_with(uuid),
  public.create_household(text),
  public.create_invitation(uuid),
  public.accept_invitation(text),
  public.revoke_invitation(uuid)
  from public, anon, authenticated;

grant execute on function
  public.is_household_member(uuid),
  public.is_user_in_household(uuid, uuid),
  public.shares_household_with(uuid),
  public.create_household(text),
  public.create_invitation(uuid),
  public.accept_invitation(text),
  public.revoke_invitation(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Realtime：共同待辦即時同步（仍受 RLS 保護）
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.household_tasks;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
