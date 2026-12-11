-- =====================================================================
-- THE ART OF ADULTING · Phase 4 Grow Together
-- 內容：特質庫、研讀資料、研讀筆記、每週實踐主題與個人實踐紀錄
-- 前提：已經執行過 phase1 ~ phase3b
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- 原則：實踐紀錄預設「只有自己看得到」，只有本人選擇分享時另一半才看得到，
--       避免變成互相評分或監督的工具。
-- =====================================================================

-- ---------------------------------------------------------------------
-- qualities：美好特質（家庭共同）
-- ---------------------------------------------------------------------
create table if not exists public.qualities (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 40),
  en_title     text check (en_title is null or char_length(en_title) <= 40),
  intro        text check (intro is null or char_length(intro) <= 1000),
  scriptures   text check (scriptures is null or char_length(scriptures) <= 1000),   -- 經文出處，一行一個
  examples     text check (examples is null or char_length(examples) <= 2000),
  questions    text check (questions is null or char_length(questions) <= 2000),    -- 討論問題，一行一題
  practice     text check (practice is null or char_length(practice) <= 2000),      -- 實踐建議，一行一項
  position     integer not null default 0 check (position between 0 and 1000),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists qualities_household_idx on public.qualities (household_id, position);

-- ---------------------------------------------------------------------
-- study_resources：研讀資料（保留來源連結與出處，不複製全文）
-- ---------------------------------------------------------------------
create table if not exists public.study_resources (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  quality_id   uuid references public.qualities(id) on delete set null,
  kind         text not null default 'article' check (kind in ('article','video','scripture','note','other')),
  title        text not null check (char_length(title) between 1 and 120),
  url          text check (url is null or (char_length(url) <= 500 and url ~* '^https://')),
  source       text check (source is null or char_length(source) <= 120),   -- 出處，例如：《守望台》2024年5月
  note         text check (note is null or char_length(note) <= 1000),
  created_at   timestamptz not null default now()
);
create index if not exists study_resources_household_idx on public.study_resources (household_id, quality_id);

-- ---------------------------------------------------------------------
-- study_notes：研讀心得（個人／共同）
-- ---------------------------------------------------------------------
create table if not exists public.study_notes (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  quality_id   uuid references public.qualities(id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 3000),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists study_notes_household_idx on public.study_notes (household_id, quality_id, created_at desc);

-- ---------------------------------------------------------------------
-- practice_challenges：每週實踐主題（家庭共同，一週一個）
-- ---------------------------------------------------------------------
create table if not exists public.practice_challenges (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  quality_id   uuid references public.qualities(id) on delete set null,
  week_start   date not null check (extract(isodow from week_start) = 1),   -- 星期一
  theme        text not null check (char_length(theme) between 1 and 40),
  prompts      text not null default '' check (char_length(prompts) <= 1000),  -- 每日提醒，一行一個
  created_at   timestamptz not null default now(),
  unique (household_id, week_start)
);

-- ---------------------------------------------------------------------
-- practice_records：個人實踐紀錄（預設只有自己看得到）
-- ---------------------------------------------------------------------
create table if not exists public.practice_records (
  id           uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.practice_challenges(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'personal',
  record_date  date not null,
  practiced    boolean not null default true,
  reflection   text check (reflection is null or char_length(reflection) <= 1000),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (challenge_id, owner_id, record_date)
);

-- 紀錄必須屬於同一個家的主題
create or replace function public.guard_practice_record()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.practice_challenges c where c.id = new.challenge_id and c.household_id = new.household_id) then
    raise exception 'challenge not found';
  end if;
  return new;
end;
$$;

drop trigger if exists practice_records_check on public.practice_records;
create trigger practice_records_check before insert on public.practice_records
  for each row execute function public.guard_practice_record();

-- 共用 guard（owner / household 不可改、只有建立者能切換可見範圍）
drop trigger if exists study_notes_guard on public.study_notes;
create trigger study_notes_guard before insert or update on public.study_notes
  for each row execute function public.guard_owned_row();
drop trigger if exists practice_records_guard on public.practice_records;
create trigger practice_records_guard before insert or update on public.practice_records
  for each row execute function public.guard_owned_row();

create or replace function public.guard_household_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id or new.household_id is distinct from old.household_id then
    raise exception 'owner_id and household_id cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists qualities_guard on public.qualities;
create trigger qualities_guard before update on public.qualities for each row execute function public.guard_household_row();
drop trigger if exists study_resources_guard on public.study_resources;
create trigger study_resources_guard before update on public.study_resources for each row execute function public.guard_household_row();
drop trigger if exists practice_challenges_guard on public.practice_challenges;
create trigger practice_challenges_guard before update on public.practice_challenges for each row execute function public.guard_household_row();

-- 特質、資料的 quality_id 必須是同一個家
create or replace function public.guard_quality_link()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.quality_id is not null and not exists (
       select 1 from public.qualities q where q.id = new.quality_id and q.household_id = new.household_id) then
    raise exception 'quality not found';
  end if;
  return new;
end;
$$;
drop trigger if exists study_resources_quality on public.study_resources;
create trigger study_resources_quality before insert or update on public.study_resources for each row execute function public.guard_quality_link();
drop trigger if exists study_notes_quality on public.study_notes;
create trigger study_notes_quality before insert or update on public.study_notes for each row execute function public.guard_quality_link();
drop trigger if exists practice_challenges_quality on public.practice_challenges;
create trigger practice_challenges_quality before insert or update on public.practice_challenges for each row execute function public.guard_quality_link();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.qualities           enable row level security;
alter table public.study_resources     enable row level security;
alter table public.study_notes         enable row level security;
alter table public.practice_challenges enable row level security;
alter table public.practice_records    enable row level security;

-- 家庭共同的表：成員都能讀寫
do $$
declare t text;
begin
  foreach t in array array['qualities','study_resources','practice_challenges'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.is_household_member(household_id))', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (owner_id = (select auth.uid()) and public.is_household_member(household_id))', t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id))', t);
    execute format('drop policy if exists %1$s_delete on public.%1$s', t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (public.is_household_member(household_id))', t);
  end loop;
end $$;

-- 筆記：個人只有自己；共同限同一個家
drop policy if exists study_notes_select on public.study_notes;
create policy study_notes_select on public.study_notes for select to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists study_notes_insert on public.study_notes;
create policy study_notes_insert on public.study_notes for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists study_notes_update on public.study_notes;
create policy study_notes_update on public.study_notes for update to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists study_notes_delete on public.study_notes;
create policy study_notes_delete on public.study_notes for delete to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));

-- 實踐紀錄：只有本人可以新增、修改、刪除；分享出來的另一半只能看
drop policy if exists practice_records_select on public.practice_records;
create policy practice_records_select on public.practice_records for select to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists practice_records_insert on public.practice_records;
create policy practice_records_insert on public.practice_records for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists practice_records_update on public.practice_records;
create policy practice_records_update on public.practice_records for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists practice_records_delete on public.practice_records;
create policy practice_records_delete on public.practice_records for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.qualities, public.study_resources, public.study_notes, public.practice_challenges, public.practice_records
  from anon, authenticated;

grant select, delete on public.qualities to authenticated;
grant insert (household_id, title, en_title, intro, scriptures, examples, questions, practice, position) on public.qualities to authenticated;
grant update (title, en_title, intro, scriptures, examples, questions, practice, position) on public.qualities to authenticated;

grant select, delete on public.study_resources to authenticated;
grant insert (household_id, quality_id, kind, title, url, source, note) on public.study_resources to authenticated;
grant update (quality_id, kind, title, url, source, note) on public.study_resources to authenticated;

grant select, delete on public.study_notes to authenticated;
grant insert (household_id, visibility, quality_id, body) on public.study_notes to authenticated;
grant update (visibility, body) on public.study_notes to authenticated;

grant select, delete on public.practice_challenges to authenticated;
grant insert (household_id, quality_id, week_start, theme, prompts) on public.practice_challenges to authenticated;
grant update (quality_id, theme, prompts) on public.practice_challenges to authenticated;

grant select, delete on public.practice_records to authenticated;
grant insert (challenge_id, household_id, visibility, record_date, practiced, reflection) on public.practice_records to authenticated;
grant update (visibility, practiced, reflection) on public.practice_records to authenticated;

revoke execute on function public.guard_practice_record(), public.guard_household_row(), public.guard_quality_link()
  from public, anon, authenticated;

-- Realtime
do $$ begin
  alter publication supabase_realtime add table public.study_notes;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.practice_records;
exception when duplicate_object then null; when undefined_object then null; end $$;
