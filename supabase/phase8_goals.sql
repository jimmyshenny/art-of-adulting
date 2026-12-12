-- =====================================================================
-- Phase 8：共同目標
-- - goals：目標（次數／存錢／習慣／只有步驟）
-- - goal_entries：每一次的紀錄（存了多少、+1 次、打卡），記錄是誰做的
-- - goal_steps：步驟清單（每個目標都可以有）
-- 共同／個人規則與其他資料相同。可重複執行。
-- =====================================================================

create table if not exists public.goals (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility    public.visibility not null default 'shared',
  title         text not null check (char_length(btrim(title)) between 1 and 40),
  why           text check (why is null or char_length(why) <= 300),
  kind          text not null check (kind in ('count','money','habit','steps')),
  target_count  integer check (target_count is null or target_count between 1 and 10000),
  unit          text check (unit is null or char_length(unit) <= 6),
  target_amount integer check (target_amount is null or target_amount between 1 and 100000000),
  habit_period  text check (habit_period is null or habit_period in ('week','month')),
  habit_times   integer check (habit_times is null or habit_times between 1 and 100),
  due_date      date check (due_date is null or due_date between '2000-01-01' and '2200-12-31'),
  status        text not null default 'active' check (status in ('active','done','archived')),
  done_at       timestamptz,
  updated_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint goals_kind_fields check (
    (kind = 'count' and target_count is not null)
    or (kind = 'money' and target_amount is not null)
    or (kind = 'habit' and habit_period is not null and habit_times is not null)
    or kind = 'steps'
  )
);
create index if not exists goals_household_idx on public.goals (household_id, status, created_at desc);

drop trigger if exists goals_guard on public.goals;
create trigger goals_guard before insert or update on public.goals
  for each row execute function public.guard_owned_row();

create or replace function public.goal_done_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.done_at := now();
  elsif new.status <> 'done' then
    new.done_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists goals_done_at on public.goals;
create trigger goals_done_at before insert or update on public.goals
  for each row execute function public.goal_done_at();

create or replace function public.can_access_goal(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.goals g
    where g.id = gid
      and public.is_household_member(g.household_id)
      and (g.owner_id = auth.uid() or g.visibility = 'shared')
  );
$$;

create table if not exists public.goal_entries (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals(id) on delete cascade,
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_date  date not null default current_date check (entry_date between '2000-01-01' and '2200-12-31'),
  amount      integer check (amount is null or (amount between -100000000 and 100000000 and amount <> 0)),
  count       integer not null default 1 check (count between -1000 and 1000 and count <> 0),
  note        text check (note is null or char_length(note) <= 200),
  created_at  timestamptz not null default now()
);
create index if not exists goal_entries_goal_idx on public.goal_entries (goal_id, entry_date desc);

create table if not exists public.goal_steps (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 60),
  position    integer not null default 0 check (position between 0 and 1000),
  is_done     boolean not null default false,
  done_by     uuid references auth.users(id) on delete set null,
  done_at     timestamptz,
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists goal_steps_goal_idx on public.goal_steps (goal_id, position);

create or replace function public.guard_goal_child()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and (
       (tg_table_name = 'goal_entries' and (select count(*) from public.goal_entries e where e.goal_id = new.goal_id) >= 2000)
    or (tg_table_name = 'goal_steps' and (select count(*) from public.goal_steps s where s.goal_id = new.goal_id) >= 50)
  ) then
    raise exception '這個目標的紀錄太多了' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.goal_step_done()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.goal_id is distinct from old.goal_id then
    raise exception 'goal_id cannot be changed';
  end if;
  if new.is_done and (tg_op = 'INSERT' or not old.is_done) then
    new.done_by := auth.uid();
    new.done_at := now();
  elsif not new.is_done then
    new.done_by := null;
    new.done_at := null;
  else
    new.done_by := old.done_by;
    new.done_at := old.done_at;
  end if;
  return new;
end;
$$;

drop trigger if exists goal_entries_limit on public.goal_entries;
create trigger goal_entries_limit before insert on public.goal_entries
  for each row execute function public.guard_goal_child();
drop trigger if exists goal_steps_limit on public.goal_steps;
create trigger goal_steps_limit before insert on public.goal_steps
  for each row execute function public.guard_goal_child();
drop trigger if exists goal_steps_done on public.goal_steps;
create trigger goal_steps_done before insert or update on public.goal_steps
  for each row execute function public.goal_step_done();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.goals        enable row level security;
alter table public.goal_entries enable row level security;
alter table public.goal_steps   enable row level security;

drop policy if exists goals_select on public.goals;
create policy goals_select on public.goals for select to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists goals_insert on public.goals;
create policy goals_insert on public.goals for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists goals_update on public.goals;
create policy goals_update on public.goals for update to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))
  with check (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));
drop policy if exists goals_delete on public.goals;
create policy goals_delete on public.goals for delete to authenticated
  using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'));

drop policy if exists goal_entries_select on public.goal_entries;
create policy goal_entries_select on public.goal_entries for select to authenticated
  using (public.can_access_goal(goal_id));
drop policy if exists goal_entries_insert on public.goal_entries;
create policy goal_entries_insert on public.goal_entries for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_access_goal(goal_id));
drop policy if exists goal_entries_delete on public.goal_entries;
create policy goal_entries_delete on public.goal_entries for delete to authenticated
  using (public.can_access_goal(goal_id));

drop policy if exists goal_steps_select on public.goal_steps;
create policy goal_steps_select on public.goal_steps for select to authenticated
  using (public.can_access_goal(goal_id));
drop policy if exists goal_steps_insert on public.goal_steps;
create policy goal_steps_insert on public.goal_steps for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_access_goal(goal_id));
drop policy if exists goal_steps_update on public.goal_steps;
create policy goal_steps_update on public.goal_steps for update to authenticated
  using (public.can_access_goal(goal_id)) with check (public.can_access_goal(goal_id));
drop policy if exists goal_steps_delete on public.goal_steps;
create policy goal_steps_delete on public.goal_steps for delete to authenticated
  using (public.can_access_goal(goal_id));

-- ---------------------------------------------------------------------
-- 授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.goals, public.goal_entries, public.goal_steps from anon, authenticated;

grant select, delete on public.goals to authenticated;
grant insert (household_id, visibility, title, why, kind, target_count, unit, target_amount, habit_period, habit_times, due_date, status)
  on public.goals to authenticated;
grant update (visibility, title, why, target_count, unit, target_amount, habit_period, habit_times, due_date, status)
  on public.goals to authenticated;

grant select, delete on public.goal_entries to authenticated;
grant insert (goal_id, entry_date, amount, count, note) on public.goal_entries to authenticated;

grant select, delete on public.goal_steps to authenticated;
grant insert (goal_id, title, position, is_done) on public.goal_steps to authenticated;
grant update (title, position, is_done) on public.goal_steps to authenticated;

revoke execute on function public.goal_done_at(), public.guard_goal_child(), public.goal_step_done() from public, anon, authenticated;
revoke execute on function public.can_access_goal(uuid) from public, anon;
grant execute on function public.can_access_goal(uuid) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.goals;
exception when duplicate_object or undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.goal_entries;
exception when duplicate_object or undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.goal_steps;
exception when duplicate_object or undefined_object then null;
end $$;
