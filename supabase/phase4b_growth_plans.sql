-- =====================================================================
-- THE ART OF ADULTING · Phase 4b 每月成長計畫
-- 內容：寫下自己的弱點 → 這個月要培養的特質 → 一個月後回顧
-- 前提：已經執行過 phase4_grow.sql
-- 使用方式：Supabase Dashboard → SQL Editor → 貼上整份 → Run（可重複執行）
-- 原則：預設只有自己看得到；本人選擇分享，另一半才看得到，而且只能看、不能改
-- =====================================================================

create table if not exists public.growth_plans (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households(id) on delete cascade,
  owner_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility      public.visibility not null default 'personal',
  month           date not null check (extract(day from month) = 1),     -- 該月 1 號
  weaknesses      text check (weaknesses is null or char_length(weaknesses) <= 2000),
  quality_id      uuid references public.qualities(id) on delete set null,
  quality_title   text not null check (char_length(quality_title) between 1 and 40),
  goal            text check (goal is null or char_length(goal) <= 1000),  -- 具體想怎麼做
  review_progress text check (review_progress is null or review_progress in ('better','some','still')),
  review_note     text check (review_note is null or char_length(review_note) <= 2000),
  reviewed_at     timestamptz,
  updated_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (owner_id, month)
);
create index if not exists growth_plans_household_idx on public.growth_plans (household_id, month desc);

drop trigger if exists growth_plans_guard on public.growth_plans;
create trigger growth_plans_guard before insert or update on public.growth_plans
  for each row execute function public.guard_owned_row();
drop trigger if exists growth_plans_quality on public.growth_plans;
create trigger growth_plans_quality before insert or update on public.growth_plans
  for each row execute function public.guard_quality_link();

alter table public.growth_plans enable row level security;

drop policy if exists growth_plans_select on public.growth_plans;
create policy growth_plans_select on public.growth_plans for select to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists growth_plans_insert on public.growth_plans;
create policy growth_plans_insert on public.growth_plans for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists growth_plans_update on public.growth_plans;
create policy growth_plans_update on public.growth_plans for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists growth_plans_delete on public.growth_plans;
create policy growth_plans_delete on public.growth_plans for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.growth_plans from anon, authenticated;
grant select, delete on public.growth_plans to authenticated;
grant insert (household_id, visibility, month, weaknesses, quality_id, quality_title, goal) on public.growth_plans to authenticated;
grant update (visibility, weaknesses, quality_id, quality_title, goal, review_progress, review_note, reviewed_at) on public.growth_plans to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.growth_plans;
exception when duplicate_object then null; when undefined_object then null; end $$;
