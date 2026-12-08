-- 0021_player_photos.sql — a player's own photos that aren't score screenshots
-- (titles, session results, anything else). Private: only the owner sees them.

do $$
begin
  if not exists (
    select 1 from pg_type
    where typname = 'photo_kind' and typnamespace = 'public'::regnamespace
  ) then
    create type public.photo_kind as enum ('title', 'session_score', 'other');
  end if;
end;
$$;

create table if not exists public.player_photos (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        public.photo_kind not null default 'other',
  description text check (description is null or char_length(description) <= 500),
  taken_on    date,
  image_path  text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint player_photos_owner_path check (
    image_path ~ ('^' || user_id::text || '/[^/]+$')
  )
);

comment on table public.player_photos is 'Photos a player keeps besides score screenshots; visible only to the owner.';
comment on column public.player_photos.taken_on is 'Capture date read from the photo, or set by the player; null when unknown.';
comment on column public.player_photos.image_path is 'Object path in player-photos, restricted to this row owner’s folder.';

create index if not exists player_photos_user_created_idx
  on public.player_photos (user_id, created_at desc);

drop trigger if exists set_updated_at on public.player_photos;
create trigger set_updated_at
  before update on public.player_photos
  for each row execute function public.set_updated_at();

alter table public.player_photos enable row level security;

drop policy if exists player_photos_read_own on public.player_photos;
create policy player_photos_read_own on public.player_photos
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists player_photos_insert_own on public.player_photos;
create policy player_photos_insert_own on public.player_photos
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists player_photos_update_own on public.player_photos;
create policy player_photos_update_own on public.player_photos
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists player_photos_delete_own on public.player_photos;
create policy player_photos_delete_own on public.player_photos
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.player_photos from anon, authenticated;
grant select on public.player_photos to authenticated;
grant insert (user_id, kind, description, taken_on, image_path) on public.player_photos to authenticated;
grant update (kind, description, taken_on) on public.player_photos to authenticated;
grant delete on public.player_photos to authenticated;

-- A private bucket: pages show the photos through short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'player-photos',
  'player-photos',
  false,
  5242880,
  array['image/webp']::text[]
)
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists player_photos_insert_own_folder on storage.objects;
create policy player_photos_insert_own_folder on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'player-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists player_photos_select_own_folder on storage.objects;
create policy player_photos_select_own_folder on storage.objects
  for select to authenticated
  using (
    bucket_id = 'player-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists player_photos_delete_own_folder on storage.objects;
create policy player_photos_delete_own_folder on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'player-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

notify pgrst, 'reload schema';
