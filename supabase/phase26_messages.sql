-- =====================================================================
-- Phase 26：留言板（貓咪傳話）
-- - 打一句話，貓咪傳到對方的手機；兩個人都看得到，別人家看不到
-- - 只能用自己的名字留言，只能收回自己的，誰都不能改內容
-- - 「看過了」只能由對方的 App 透過 see_messages 記錄，不能自己改
-- - 有執行過 phase10 的話，對方的手機會跳通知；通知失敗不影響留言
-- - 留言內容不寫進小鈴鐺的紀錄，收回就真的不見了
-- 只需要先執行 phase1。可重複執行。
-- =====================================================================

create table if not exists public.household_messages (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  author_id    uuid default auth.uid() references auth.users(id) on delete set null,
  body         text not null check (char_length(body) <= 200 and char_length(btrim(body, E' \n\r\t　')) >= 1),
  created_at   timestamptz not null default now(),
  -- 對方看過的時間
  seen_at      timestamptz
);
create index if not exists household_messages_idx on public.household_messages (household_id, created_at desc);

alter table public.household_messages enable row level security;

drop policy if exists household_messages_select on public.household_messages;
create policy household_messages_select on public.household_messages for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists household_messages_insert on public.household_messages;
create policy household_messages_insert on public.household_messages for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists household_messages_delete on public.household_messages;
create policy household_messages_delete on public.household_messages for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_household_member(household_id));

revoke all on public.household_messages from public, anon, authenticated;
grant select, delete on public.household_messages to authenticated;
grant insert (household_id, body) on public.household_messages to authenticated;

-- 記下「看過了」：只對別人寫的有效 --------------------------------------------
create or replace function public.see_messages(p_household uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_household_member(p_household) then
    raise exception 'not a household member' using errcode = '42501';
  end if;
  update public.household_messages m
     set seen_at = now()
   where m.household_id = p_household and m.id = any(p_ids[1:200])
     and m.author_id is distinct from auth.uid() and m.seen_at is null;
end;
$$;
revoke execute on function public.see_messages(uuid, uuid[]) from public, anon;
grant execute on function public.see_messages(uuid, uuid[]) to authenticated;

-- 傳到對方手機（用 phase10 的通知；沒有或失敗都沒關係） ---------------------------
create or replace function public.push_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_others uuid[];
  v_name   text;
begin
  select array_agg(m.user_id) into v_others
    from public.household_members m
    where m.household_id = new.household_id and m.user_id is distinct from new.author_id;
  if v_others is null then return null; end if;
  select nullif(p.display_name, '') into v_name from public.profiles p where p.id = new.author_id;
  perform public.push_send(v_others, jsonb_build_object(
    'actor', coalesce(v_name, '對方'),
    'entity', 'message',
    'action', 'insert',
    'title', left(new.body, 120),
    'id', new.id
  ));
  return null;
exception when others then
  return null;
end;
$$;
revoke execute on function public.push_message() from public, anon, authenticated;
drop trigger if exists household_messages_push on public.household_messages;
create trigger household_messages_push after insert on public.household_messages
  for each row execute function public.push_message();

do $$ begin
  alter publication supabase_realtime add table public.household_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;

notify pgrst, 'reload schema';
