-- =====================================================================
-- Phase 12：健康紀錄
-- - health_profiles：每個人一張健康資料卡（血型、過敏、慢性病、常看醫師、緊急聯絡人）
-- - medications：用藥
-- - health_visits：看診紀錄（含下次回診日）
-- - health_checkups：定期檢查與疫苗（洗牙、眼科、健檢、疫苗…）
-- 規則：
-- - 預設「共同」，可以改成「只有我」；個人的只有自己看得到
-- - 健康資料只有本人能新增、修改、刪除（另一半可以看共同的，但不能改）
-- - 動態和通知只寫「更新了健康紀錄」，不寫任何內容
-- 可重複執行。
-- =====================================================================

create table if not exists public.health_profiles (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households(id) on delete cascade,
  owner_id          uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  visibility        public.visibility not null default 'shared',
  blood_type        text check (blood_type is null or blood_type in ('A','B','O','AB','A-','B-','O-','AB-','unknown')),
  allergies         text check (allergies is null or char_length(allergies) <= 500),
  conditions        text check (conditions is null or char_length(conditions) <= 500),
  doctors           text check (doctors is null or char_length(doctors) <= 500),
  emergency_contact text check (emergency_contact is null or char_length(emergency_contact) <= 200),
  notes             text check (notes is null or char_length(notes) <= 500),
  updated_by        uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.medications (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'shared',
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  dosage       text check (dosage is null or char_length(dosage) <= 80),
  frequency    text check (frequency is null or char_length(frequency) <= 80),
  start_date   date,
  end_date     date,
  notes        text check (notes is null or char_length(notes) <= 300),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index if not exists medications_household_idx on public.medications (household_id, owner_id);

create table if not exists public.health_visits (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility    public.visibility not null default 'shared',
  visit_date    date not null,
  clinic        text check (clinic is null or char_length(clinic) <= 80),
  department    text check (department is null or char_length(department) <= 40),
  reason        text not null check (char_length(btrim(reason)) between 1 and 200),
  doctor_notes  text check (doctor_notes is null or char_length(doctor_notes) <= 1000),
  prescription  text check (prescription is null or char_length(prescription) <= 500),
  cost          integer check (cost is null or cost between 0 and 10000000),
  next_visit    date,
  claimable     boolean not null default false,
  updated_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists health_visits_household_idx on public.health_visits (household_id, visit_date desc);

create table if not exists public.health_checkups (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households(id) on delete cascade,
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility      public.visibility not null default 'shared',
  kind            text not null default 'other' check (kind in ('dental','eye','checkup','vaccine','other')),
  title           text not null check (char_length(btrim(title)) between 1 and 60),
  last_date       date,
  interval_months integer check (interval_months is null or interval_months between 1 and 120),
  next_due        date,
  notes           text check (notes is null or char_length(notes) <= 300),
  updated_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists health_checkups_household_idx on public.health_checkups (household_id, next_due);

-- 共用的保護：owner_id、household_id 不能改，只有本人能改共同／只有我，記錄 updated_by
do $$
declare t text;
begin
  foreach t in array array['health_profiles','medications','health_visits','health_checkups'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_guard', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.guard_owned_row()', t || '_guard', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- RLS：共同的家人看得到；只有本人能新增、修改、刪除
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['health_profiles','medications','health_visits','health_checkups'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format($p$create policy %1$s_select on public.%1$s for select to authenticated
      using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))$p$, t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format($p$create policy %1$s_insert on public.%1$s for insert to authenticated
      with check (owner_id = (select auth.uid()) and public.is_household_member(household_id))$p$, t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format($p$create policy %1$s_update on public.%1$s for update to authenticated
      using (owner_id = (select auth.uid()))
      with check (owner_id = (select auth.uid()) and public.is_household_member(household_id))$p$, t);
    execute format('drop policy if exists %1$s_delete on public.%1$s', t);
    execute format($p$create policy %1$s_delete on public.%1$s for delete to authenticated
      using (owner_id = (select auth.uid()))$p$, t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

grant insert (household_id, visibility, blood_type, allergies, conditions, doctors, emergency_contact, notes) on public.health_profiles to authenticated;
grant update (visibility, blood_type, allergies, conditions, doctors, emergency_contact, notes) on public.health_profiles to authenticated;

grant insert (household_id, visibility, name, dosage, frequency, start_date, end_date, notes) on public.medications to authenticated;
grant update (visibility, name, dosage, frequency, start_date, end_date, notes) on public.medications to authenticated;

grant insert (household_id, visibility, visit_date, clinic, department, reason, doctor_notes, prescription, cost, next_visit, claimable) on public.health_visits to authenticated;
grant update (visibility, visit_date, clinic, department, reason, doctor_notes, prescription, cost, next_visit, claimable) on public.health_visits to authenticated;

grant insert (household_id, visibility, kind, title, last_date, interval_months, next_due, notes) on public.health_checkups to authenticated;
grant update (visibility, kind, title, last_date, interval_months, next_due, notes) on public.health_checkups to authenticated;

-- ---------------------------------------------------------------------
-- 動態：只記「更新了健康紀錄」（log_activity 對這些表不會帶標題或內容）
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if to_regprocedure('public.log_activity()') is not null then
    foreach t in array array['health_profiles','medications','health_visits','health_checkups'] loop
      execute format('drop trigger if exists %I on public.%I', t || '_activity', t);
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.log_activity(%L)', t || '_activity', t, 'health');
    end loop;
  end if;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['health_profiles','medications','health_visits','health_checkups'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object or undefined_object then null;
    end;
  end loop;
end;
$$;
