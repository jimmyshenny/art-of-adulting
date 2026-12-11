-- =====================================================================
-- THE ART OF ADULTING · Phase 3b Insurance
-- 內容：保單、待確認事項、保單文件（私人 Storage bucket）
-- 前提：已經執行過 phase1、2a、2b、3a
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- 安全重點：
--   1. 文件放在「私人」bucket，沒有公開網址；只能用 1 分鐘有效的簽名連結開啟
--   2. 只接受 PDF 與圖片，單檔 10 MB 以內
--   3. 個人保單與它的文件、待確認事項，另一半都看不到
-- =====================================================================

-- ---------------------------------------------------------------------
-- insurance_policies：保單
-- ---------------------------------------------------------------------
create table if not exists public.insurance_policies (
  id               uuid primary key default gen_random_uuid(),
  household_id     uuid not null references public.households(id) on delete cascade,
  owner_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility       public.visibility not null default 'personal',
  insured_id       uuid references auth.users(id) on delete set null,     -- 被保險人（家庭成員；空白＝全家）
  insurer          text not null check (char_length(insurer) between 1 and 60),
  name             text not null check (char_length(name) between 1 and 80),
  policy_type      text not null default 'other'
                   check (policy_type in ('life','medical','accident','critical','disability','other')),
  policyholder     text check (policyholder is null or char_length(policyholder) <= 40),   -- 要保人
  policy_number    text check (policy_number is null or char_length(policy_number) <= 60),  -- 敏感欄位
  coverage_amount  bigint check (coverage_amount is null or coverage_amount between 0 and 100000000000),
  premium          integer check (premium is null or premium between 0 and 10000000),
  cycle            public.billing_cycle,
  next_payment     date,
  start_date       date,
  end_date         date,
  coverage_summary text check (coverage_summary is null or char_length(coverage_summary) <= 2000),
  notes            text check (notes is null or char_length(notes) <= 2000),
  agent_contact    text check (agent_contact is null or char_length(agent_contact) <= 120),
  fixed_expense_id uuid references public.fixed_expenses(id) on delete set null,
  updated_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists insurance_policies_household_idx on public.insurance_policies (household_id, insured_id);

drop trigger if exists insurance_policies_guard on public.insurance_policies;
create trigger insurance_policies_guard before insert or update on public.insurance_policies
  for each row execute function public.guard_owned_row();

create or replace function public.can_access_policy(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.insurance_policies p
    join public.household_members m on m.household_id = p.household_id and m.user_id = auth.uid()
    where p.id = pid and (p.visibility = 'shared' or p.owner_id = auth.uid())
  );
$$;

-- 被保險人與連動的固定支出必須屬於同一個家
create or replace function public.guard_policy_links()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.insured_id is not null and not public.is_user_in_household(new.household_id, new.insured_id) then
    raise exception 'insured person must be a household member';
  end if;
  if new.fixed_expense_id is not null and not exists (
       select 1 from public.fixed_expenses f
       where f.id = new.fixed_expense_id and f.household_id = new.household_id) then
    raise exception 'fixed expense not found';
  end if;
  return new;
end;
$$;

drop trigger if exists insurance_policies_links on public.insurance_policies;
create trigger insurance_policies_links before insert or update on public.insurance_policies
  for each row execute function public.guard_policy_links();

-- ---------------------------------------------------------------------
-- insurance_review_items：已確認／尚未確認／要問業務員／待補文件
-- ---------------------------------------------------------------------
create table if not exists public.insurance_review_items (
  id          uuid primary key default gen_random_uuid(),
  policy_id   uuid not null references public.insurance_policies(id) on delete cascade,
  kind        text not null check (kind in ('confirmed','unconfirmed','question','missing_doc')),
  body        text not null check (char_length(body) between 1 and 300),
  is_resolved boolean not null default false,
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists insurance_review_items_policy_idx on public.insurance_review_items (policy_id, kind);

-- ---------------------------------------------------------------------
-- insurance_documents：文件紀錄（檔案本身在 Storage）
-- ---------------------------------------------------------------------
create table if not exists public.insurance_documents (
  id          uuid primary key default gen_random_uuid(),
  policy_id   uuid not null references public.insurance_policies(id) on delete cascade,
  file_path   text not null unique check (char_length(file_path) <= 300),
  file_name   text not null check (char_length(file_name) between 1 and 120),
  mime_type   text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp','image/heic')),
  size_bytes  integer not null check (size_bytes between 1 and 10485760),
  uploaded_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists insurance_documents_policy_idx on public.insurance_documents (policy_id);

-- 檔案路徑必須是 <household_id>/<policy_id>/<檔名>，而且跟這份保單相符
create or replace function public.guard_insurance_document()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_hid uuid;
begin
  select household_id into v_hid from public.insurance_policies where id = new.policy_id;
  if v_hid is null or split_part(new.file_path, '/', 1) <> v_hid::text or split_part(new.file_path, '/', 2) <> new.policy_id::text then
    raise exception 'invalid file path';
  end if;
  return new;
end;
$$;

drop trigger if exists insurance_documents_guard on public.insurance_documents;
create trigger insurance_documents_guard before insert on public.insurance_documents
  for each row execute function public.guard_insurance_document();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.insurance_policies     enable row level security;
alter table public.insurance_review_items enable row level security;
alter table public.insurance_documents    enable row level security;

drop policy if exists insurance_policies_select on public.insurance_policies;
create policy insurance_policies_select on public.insurance_policies for select to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists insurance_policies_insert on public.insurance_policies;
create policy insurance_policies_insert on public.insurance_policies for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists insurance_policies_update on public.insurance_policies;
create policy insurance_policies_update on public.insurance_policies for update to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists insurance_policies_delete on public.insurance_policies;
create policy insurance_policies_delete on public.insurance_policies for delete to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists insurance_review_items_all on public.insurance_review_items;
create policy insurance_review_items_all on public.insurance_review_items for all to authenticated
  using (public.can_access_policy(policy_id)) with check (public.can_access_policy(policy_id));

drop policy if exists insurance_documents_select on public.insurance_documents;
create policy insurance_documents_select on public.insurance_documents for select to authenticated
  using (public.can_access_policy(policy_id));
drop policy if exists insurance_documents_insert on public.insurance_documents;
create policy insurance_documents_insert on public.insurance_documents for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.can_access_policy(policy_id));
drop policy if exists insurance_documents_delete on public.insurance_documents;
create policy insurance_documents_delete on public.insurance_documents for delete to authenticated
  using (public.can_access_policy(policy_id));

-- ---------------------------------------------------------------------
-- Storage：私人 bucket + 存取規則
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('insurance-docs', 'insurance-docs', false, 10485760,
        array['application/pdf','image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 路徑第 2 段是 policy_id；格式不對就一律拒絕
create or replace function public.can_access_policy_path(path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hid text := split_part(path, '/', 1);
  v_pid text := split_part(path, '/', 2);
begin
  if v_pid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return exists (
    select 1 from public.insurance_policies p
    where p.id = v_pid::uuid and p.household_id::text = v_hid
  ) and public.can_access_policy(v_pid::uuid);
end;
$$;

drop policy if exists insurance_docs_select on storage.objects;
create policy insurance_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'insurance-docs' and public.can_access_policy_path(name));
drop policy if exists insurance_docs_insert on storage.objects;
create policy insurance_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'insurance-docs' and public.can_access_policy_path(name));
drop policy if exists insurance_docs_delete on storage.objects;
create policy insurance_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'insurance-docs' and public.can_access_policy_path(name));

-- ---------------------------------------------------------------------
-- 授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.insurance_policies, public.insurance_review_items, public.insurance_documents from anon, authenticated;

grant select, delete on public.insurance_policies to authenticated;
grant insert (household_id, visibility, insured_id, insurer, name, policy_type, policyholder, policy_number, coverage_amount,
              premium, cycle, next_payment, start_date, end_date, coverage_summary, notes, agent_contact, fixed_expense_id)
  on public.insurance_policies to authenticated;
grant update (visibility, insured_id, insurer, name, policy_type, policyholder, policy_number, coverage_amount,
              premium, cycle, next_payment, start_date, end_date, coverage_summary, notes, agent_contact, fixed_expense_id)
  on public.insurance_policies to authenticated;

grant select, delete on public.insurance_review_items to authenticated;
grant insert (policy_id, kind, body, is_resolved) on public.insurance_review_items to authenticated;
grant update (kind, body, is_resolved) on public.insurance_review_items to authenticated;

grant select, delete on public.insurance_documents to authenticated;
grant insert (policy_id, file_path, file_name, mime_type, size_bytes) on public.insurance_documents to authenticated;

revoke execute on function public.guard_policy_links(), public.guard_insurance_document() from public, anon, authenticated;
revoke execute on function public.can_access_policy(uuid), public.can_access_policy_path(text) from public, anon;
grant execute on function public.can_access_policy(uuid), public.can_access_policy_path(text) to authenticated;
