-- =====================================================================
-- Phase 10：iPhone 推播通知
-- - push_subscriptions：每支手機開啟通知後的訂閱資料（只有自己看得到、管得到）
-- - 動態（activity_log）新增時，資料庫透過 pg_net 呼叫 Edge Function「send-push」，
--   把通知送到「家裡其他人」的手機（不會通知做這件事的人自己）
-- - 呼叫 Edge Function 時附上只有資料庫和 Edge Function 知道的密語（存在 Vault）
-- - 送通知用的私密金鑰只放在 Edge Function 的 Secrets，不在網站程式也不在資料庫
-- 可重複執行。執行完最後會顯示一組「密語」，要貼到 Edge Function 的 Secrets。
-- =====================================================================

create extension if not exists pg_net with schema extensions;

create table if not exists public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  endpoint     text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh       text not null check (char_length(p256dh) between 20 and 200),
  auth         text not null check (char_length(auth) between 10 and 100),
  device       text check (device is null or char_length(device) <= 120),
  created_at   timestamptz not null default now()
);
create index if not exists push_subscriptions_household_idx on public.push_subscriptions (household_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_select on public.push_subscriptions;
create policy push_subscriptions_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists push_subscriptions_insert on public.push_subscriptions;
create policy push_subscriptions_insert on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists push_subscriptions_update on public.push_subscriptions;
create policy push_subscriptions_update on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists push_subscriptions_delete on public.push_subscriptions;
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (household_id, endpoint, p256dh, auth, device) on public.push_subscriptions to authenticated;
grant update (household_id, p256dh, auth, device) on public.push_subscriptions to authenticated;

-- ---------------------------------------------------------------------
-- Vault：Edge Function 網址與密語（第一次執行時自動產生密語）
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_webhook_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'push_webhook_secret', '推播：資料庫呼叫 Edge Function 用的密語');
  end if;
  if not exists (select 1 from vault.secrets where name = 'push_function_url') then
    perform vault.create_secret('https://bosjfrlrfstshdcymucq.supabase.co/functions/v1/send-push', 'push_function_url', '推播 Edge Function 網址');
  end if;
end;
$$;

-- 把一則通知送給指定的使用者們（內部用）
create or replace function public.push_send(p_users uuid[], p_payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subs   jsonb;
  v_url    text;
  v_secret text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into v_subs
    from public.push_subscriptions s
    where s.user_id = any(p_users);
  if jsonb_array_length(v_subs) = 0 then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_webhook_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('subscriptions', v_subs, 'message', p_payload),
    timeout_milliseconds := 5000
  );
exception when others then
  -- 推播失敗不能影響原本的動作
  return;
end;
$$;

-- 動態新增時通知家裡其他人
create or replace function public.push_on_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_others uuid[];
  v_name   text;
begin
  select array_agg(m.user_id) into v_others
    from public.household_members m
    where m.household_id = new.household_id and m.user_id is distinct from new.actor_id;
  if v_others is null then
    return null;
  end if;
  select coalesce(nullif(p.display_name, ''), '對方') into v_name from public.profiles p where p.id = new.actor_id;
  perform public.push_send(v_others, jsonb_build_object(
    'actor', coalesce(v_name, '對方'),
    'entity', new.entity,
    'action', new.action,
    'title', new.title,
    'detail', new.detail,
    'id', new.id
  ));
  return null;
end;
$$;

drop trigger if exists activity_log_push on public.activity_log;
create trigger activity_log_push after insert on public.activity_log
  for each row execute function public.push_on_activity();

-- 設定頁的「傳一則測試通知」：只送給自己
create or replace function public.push_test()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not exists (select 1 from public.push_subscriptions where user_id = auth.uid()) then
    return false;
  end if;
  perform public.push_send(array[auth.uid()], jsonb_build_object('test', true));
  return true;
end;
$$;

revoke execute on function public.push_send(uuid[], jsonb), public.push_on_activity() from public, anon, authenticated;
revoke execute on function public.push_test() from public, anon;
grant execute on function public.push_test() to authenticated;

-- 顯示密語：複製到 Supabase → Edge Functions → Secrets，名稱 PUSH_WEBHOOK_SECRET
select decrypted_secret as "複製這串到 PUSH_WEBHOOK_SECRET"
  from vault.decrypted_secrets where name = 'push_webhook_secret';
