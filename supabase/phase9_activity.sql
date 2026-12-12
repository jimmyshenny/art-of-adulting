-- =====================================================================
-- Phase 9：動態通知（小鈴鐺）
-- - activity_log：共同資料的新增／修改／刪除紀錄，由 trigger 自動寫入
-- - 只記「共同」的資料；個人（只有我）的資料不會留下任何紀錄
-- - 使用者不能自己新增、修改或刪除紀錄（只能讀自己家的）
-- - 同一個人 10 分鐘內連續修改同一筆，只保留一則；紀錄保留 30 天
-- - 不記保單號碼、內容全文等細節，只記標題
-- 可重複執行。
-- =====================================================================

create table if not exists public.activity_log (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  actor_id     uuid references auth.users(id) on delete set null,
  entity       text not null check (entity ~ '^[a-z_]{1,30}$'),
  action       text not null check (action in ('insert','update','delete','complete','reopen','bought','share','unshare')),
  row_id       uuid,
  title        text check (title is null or char_length(title) <= 120),
  detail       text check (detail is null or char_length(detail) <= 120),
  created_at   timestamptz not null default now()
);
create index if not exists activity_log_household_idx on public.activity_log (household_id, created_at desc);
create index if not exists activity_log_row_idx on public.activity_log (row_id, actor_id, created_at desc);

alter table public.activity_log enable row level security;

drop policy if exists activity_log_select on public.activity_log;
create policy activity_log_select on public.activity_log for select to authenticated
  using (public.is_household_member(household_id));

revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;

-- ---------------------------------------------------------------------
-- 共用的紀錄函式
-- ---------------------------------------------------------------------
create or replace function public.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r        jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  o        jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  v_actor  uuid := auth.uid();
  v_hid    uuid;
  v_entity text := tg_argv[0];
  v_action text := lower(tg_op);
  v_title  text;
  v_detail text;
  v_shared boolean := true;
  v_was    boolean := true;
  v_recent uuid;
begin
  -- 沒有登入者，或是由其他 trigger 連帶產生的變動（例如重複待辦自動產生下一筆）就不記
  if v_actor is null or pg_trigger_depth() > 1 then
    return null;
  end if;

  -- 家庭與是否共同
  if r ? 'household_id' then
    v_hid := (r->>'household_id')::uuid;
  end if;
  if r ? 'visibility' then
    v_shared := r->>'visibility' = 'shared';
    if o is not null then v_was := o->>'visibility' = 'shared'; else v_was := v_shared; end if;
  end if;

  -- 子資料：跟著上層的家庭與共同設定
  if tg_table_name in ('goal_entries','goal_steps') then
    select g.household_id, g.visibility = 'shared', g.title into v_hid, v_shared, v_detail
      from public.goals g where g.id = (r->>'goal_id')::uuid;
    v_was := v_shared;
    if v_hid is null then return null; end if; -- 目標已刪除（連帶刪除時不另外記）
  elsif tg_table_name = 'memory_photos' then
    select m.household_id, m.visibility = 'shared', m.title into v_hid, v_shared, v_title
      from public.memories m where m.id = (r->>'memory_id')::uuid;
    v_was := v_shared;
    if v_hid is null then return null; end if;
  end if;

  if v_hid is null then return null; end if;

  -- 共同 ↔ 只有我
  if tg_op = 'UPDATE' and v_was <> v_shared then
    v_action := case when v_shared then 'share' else 'unshare' end;
  elsif not v_shared then
    return null; -- 個人資料一律不記
  end if;

  -- 標題與細節（只取簡短文字）
  case tg_table_name
    when 'household_tasks' then
      v_title := r->>'title';
      if tg_op = 'UPDATE' and (r->>'is_done') is distinct from (o->>'is_done') then
        v_action := case when (r->>'is_done')::boolean then 'complete' else 'reopen' end;
      end if;
    when 'shopping_items' then
      v_title := r->>'name';
      if tg_op = 'UPDATE' and (r->>'is_bought') is distinct from (o->>'is_bought') then
        v_action := case when (r->>'is_bought')::boolean then 'bought' else 'reopen' end;
      end if;
    when 'expenses' then
      v_title := nullif(r->>'description', '');
      v_detail := 'NT$' || to_char((r->>'amount')::int, 'FM999,999,999');
      if v_title is null then v_title := r->>'category'; end if;
    when 'fixed_expenses' then
      v_title := r->>'name';
      v_detail := 'NT$' || to_char((r->>'amount')::int, 'FM999,999,999');
    when 'budgets' then
      v_title := coalesce(r->>'category', 'total');
      v_detail := 'NT$' || to_char((r->>'amount')::int, 'FM999,999,999');
    when 'household_notes' then v_title := r->>'title';
    when 'recipes' then v_title := r->>'title';
    when 'meal_plan_items' then
      v_title := coalesce(r->>'custom_title', (select x.title from public.recipes x where x.id = (r->>'recipe_id')::uuid));
      v_detail := r->>'plan_date';
    when 'insurance_policies' then v_title := concat_ws(' ', r->>'insurer', r->>'name');
    when 'anniversaries' then v_title := r->>'title'; v_detail := r->>'event_date';
    when 'memories' then v_title := r->>'title';
    when 'memory_photos' then v_detail := null;
    when 'goals' then
      v_title := r->>'title';
      if tg_op = 'UPDATE' and (r->>'status') is distinct from (o->>'status') and r->>'status' = 'done' then
        v_action := 'complete';
      end if;
    when 'goal_entries' then
      v_title := v_detail; -- 目標名稱
      v_detail := case when r->>'amount' is not null
                       then 'NT$' || to_char((r->>'amount')::int, 'FM999,999,999')
                       else '+' || (r->>'count') end;
    when 'goal_steps' then
      v_title := r->>'title';
      if tg_op = 'UPDATE' and (r->>'is_done') is distinct from (o->>'is_done') then
        v_action := case when (r->>'is_done')::boolean then 'complete' else 'reopen' end;
      end if;
    when 'gratitude_entries' then v_title := null; v_detail := r->>'kind';
    when 'growth_plans' then v_title := r->>'quality_title'; v_detail := left(r->>'month', 7);
    when 'category_settings' then v_title := r->>'label'; v_detail := r->>'kind';
    else v_title := null;
  end case;

  v_title := left(v_title, 120);
  v_detail := left(v_detail, 120);

  -- 10 分鐘內同一人一直改同一筆：更新最近那則就好
  if v_action = 'update' then
    select a.id into v_recent from public.activity_log a
      where a.row_id = (r->>'id')::uuid and a.actor_id = v_actor and a.action in ('update','insert')
        and a.created_at > now() - interval '10 minutes'
      order by a.created_at desc limit 1;
    if v_recent is not null then
      update public.activity_log set title = v_title, detail = v_detail where id = v_recent;
      return null;
    end if;
  end if;

  insert into public.activity_log (household_id, actor_id, entity, action, row_id, title, detail)
  values (v_hid, v_actor, v_entity, v_action, (r->>'id')::uuid, v_title, v_detail);

  -- 清掉 30 天前的紀錄
  delete from public.activity_log
    where household_id = v_hid and created_at < now() - interval '30 days';

  return null;
end;
$$;

revoke execute on function public.log_activity() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 掛到各資料表（表不存在就略過）
-- ---------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('household_tasks','task'), ('shopping_items','shopping'), ('household_notes','note'),
      ('expenses','expense'), ('fixed_expenses','fixed'), ('budgets','budget'),
      ('recipes','recipe'), ('meal_plan_items','meal'), ('insurance_policies','policy'),
      ('anniversaries','anniversary'), ('memories','memory'), ('memory_photos','photo'),
      ('goals','goal'), ('goal_entries','goal_entry'), ('goal_steps','goal_step'),
      ('gratitude_entries','gratitude'), ('growth_plans','plan'), ('category_settings','category')
    ) as x(tbl, entity)
  loop
    if to_regclass('public.' || t.tbl) is not null then
      execute format('drop trigger if exists %I on public.%I', t.tbl || '_activity', t.tbl);
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.log_activity(%L)',
                     t.tbl || '_activity', t.tbl, t.entity);
    end if;
  end loop;
end;
$$;

do $$ begin
  alter publication supabase_realtime add table public.activity_log;
exception when duplicate_object or undefined_object then null;
end $$;
