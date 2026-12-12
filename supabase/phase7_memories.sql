-- =====================================================================
-- Phase 7：紀念日與回憶
-- - anniversaries：紀念日（每年重複或只有一次），首頁倒數
-- - memories：回憶（日期、標題、內容）
-- - memory_photos：回憶照片紀錄；檔案放在私人 bucket「memory-photos」
--   路徑格式 <household_id>/<memory_id>/<檔名>，只用簽名網址讀取
-- 共同／個人規則與其他資料相同：個人的只有自己看得到。
-- 可重複執行。
-- =====================================================================

create table if not exists public.anniversaries (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'shared',
  title        text not null check (char_length(btrim(title)) between 1 and 40),
  kind         text not null default 'anniversary' check (kind in ('anniversary','birthday','other')),
  event_date   date not null check (event_date between '1900-01-01' and '2200-12-31'),
  yearly       boolean not null default true,
  note         text check (note is null or char_length(note) <= 300),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists anniversaries_household_idx on public.anniversaries (household_id, event_date);

create table if not exists public.memories (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  visibility   public.visibility not null default 'shared',
  title        text not null check (char_length(btrim(title)) between 1 and 60),
  body         text check (body is null or char_length(body) <= 2000),
  memory_date  date not null check (memory_date between '1900-01-01' and '2200-12-31'),
  place        text check (place is null or char_length(place) <= 60),
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists memories_household_idx on public.memories (household_id, memory_date desc);

drop trigger if exists anniversaries_guard on public.anniversaries;
create trigger anniversaries_guard before insert or update on public.anniversaries
  for each row execute function public.guard_owned_row();
drop trigger if exists memories_guard on public.memories;
create trigger memories_guard before insert or update on public.memories
  for each row execute function public.guard_owned_row();

-- 能不能看／改這則回憶（照片跟著回憶的權限）
create or replace function public.can_access_memory(mid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memories m
    where m.id = mid
      and public.is_household_member(m.household_id)
      and (m.owner_id = auth.uid() or m.visibility = 'shared')
  );
$$;

create table if not exists public.memory_photos (
  id          uuid primary key default gen_random_uuid(),
  memory_id   uuid not null references public.memories(id) on delete cascade,
  file_path   text not null unique check (char_length(file_path) <= 300),
  mime_type   text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  size_bytes  integer not null check (size_bytes between 1 and 5242880),
  width       integer check (width is null or width between 1 and 10000),
  height      integer check (height is null or height between 1 and 10000),
  position    integer not null default 0 check (position between 0 and 100),
  uploaded_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists memory_photos_memory_idx on public.memory_photos (memory_id, position);

create or replace function public.guard_memory_photo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_hid uuid;
begin
  select household_id into v_hid from public.memories where id = new.memory_id;
  if v_hid is null or split_part(new.file_path, '/', 1) <> v_hid::text or split_part(new.file_path, '/', 2) <> new.memory_id::text then
    raise exception 'invalid file path';
  end if;
  if (select count(*) from public.memory_photos p where p.memory_id = new.memory_id) >= 9 then
    raise exception '每則回憶最多 9 張照片' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists memory_photos_guard on public.memory_photos;
create trigger memory_photos_guard before insert on public.memory_photos
  for each row execute function public.guard_memory_photo();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.anniversaries enable row level security;
alter table public.memories      enable row level security;
alter table public.memory_photos enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['anniversaries','memories'] loop
    execute format('drop policy if exists %1$s_select on public.%1$s', t);
    execute format($p$create policy %1$s_select on public.%1$s for select to authenticated
      using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))$p$, t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format($p$create policy %1$s_insert on public.%1$s for insert to authenticated
      with check (owner_id = (select auth.uid()) and public.is_household_member(household_id))$p$, t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format($p$create policy %1$s_update on public.%1$s for update to authenticated
      using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))
      with check (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))$p$, t);
    execute format('drop policy if exists %1$s_delete on public.%1$s', t);
    execute format($p$create policy %1$s_delete on public.%1$s for delete to authenticated
      using (public.is_household_member(household_id) and (owner_id = (select auth.uid()) or visibility = 'shared'))$p$, t);
  end loop;
end;
$$;

drop policy if exists memory_photos_select on public.memory_photos;
create policy memory_photos_select on public.memory_photos for select to authenticated
  using (public.can_access_memory(memory_id));
drop policy if exists memory_photos_insert on public.memory_photos;
create policy memory_photos_insert on public.memory_photos for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.can_access_memory(memory_id));
drop policy if exists memory_photos_update on public.memory_photos;
create policy memory_photos_update on public.memory_photos for update to authenticated
  using (public.can_access_memory(memory_id)) with check (public.can_access_memory(memory_id));
drop policy if exists memory_photos_delete on public.memory_photos;
create policy memory_photos_delete on public.memory_photos for delete to authenticated
  using (public.can_access_memory(memory_id));

-- ---------------------------------------------------------------------
-- Storage：私人 bucket（照片在 App 裡先壓縮，單張上限 5 MB）
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('memory-photos', 'memory-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_access_memory_path(path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hid text := split_part(path, '/', 1);
  v_mid text := split_part(path, '/', 2);
begin
  if v_mid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return exists (
    select 1 from public.memories m
    where m.id = v_mid::uuid and m.household_id::text = v_hid
  ) and public.can_access_memory(v_mid::uuid);
end;
$$;

drop policy if exists memory_photos_obj_select on storage.objects;
create policy memory_photos_obj_select on storage.objects for select to authenticated
  using (bucket_id = 'memory-photos' and public.can_access_memory_path(name));
drop policy if exists memory_photos_obj_insert on storage.objects;
create policy memory_photos_obj_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'memory-photos' and public.can_access_memory_path(name));
drop policy if exists memory_photos_obj_delete on storage.objects;
create policy memory_photos_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'memory-photos' and public.can_access_memory_path(name));

-- ---------------------------------------------------------------------
-- 授權（最小權限）
-- ---------------------------------------------------------------------
revoke all on public.anniversaries, public.memories, public.memory_photos from anon, authenticated;

grant select, delete on public.anniversaries to authenticated;
grant insert (household_id, visibility, title, kind, event_date, yearly, note) on public.anniversaries to authenticated;
grant update (visibility, title, kind, event_date, yearly, note) on public.anniversaries to authenticated;

grant select, delete on public.memories to authenticated;
grant insert (household_id, visibility, title, body, memory_date, place) on public.memories to authenticated;
grant update (visibility, title, body, memory_date, place) on public.memories to authenticated;

grant select, delete on public.memory_photos to authenticated;
grant insert (memory_id, file_path, mime_type, size_bytes, width, height, position) on public.memory_photos to authenticated;
grant update (position) on public.memory_photos to authenticated;

revoke execute on function public.guard_memory_photo() from public, anon, authenticated;
revoke execute on function public.can_access_memory(uuid), public.can_access_memory_path(text) from public, anon;
grant execute on function public.can_access_memory(uuid), public.can_access_memory_path(text) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.anniversaries;
exception when duplicate_object or undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.memories;
exception when duplicate_object or undefined_object then null;
end $$;
