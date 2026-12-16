-- =============================================================================
-- Speicher für Rezept- und Profilbilder
--   * privater Bucket: Bilder sind nur sichtbar, wenn das zugehörige Rezept/Profil sichtbar ist
--   * Pfad-Schema: <user-id>/<datei>.jpg|webp – hochladen nur in den eigenen Ordner
--   * nur JPEG/WebP, max. 5 MB, max. 50 Uploads pro Tag und Nutzer
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Jeder Upload (auch Überschreiben) wird protokolliert. Gezählt wird das Protokoll, nicht die
-- vorhandenen Dateien – sonst könnte man löschen und neu hochladen.
create table private.upload_log (
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index upload_log_user_idx on private.upload_log (user_id, created_at);
alter table private.upload_log enable row level security;  -- kein Zugriff außer über die Funktion
revoke all on private.upload_log from public, anon, authenticated;

-- Prüft das Tageslimit und zählt den Upload. Wird in der Speicher-Regel aufgerufen; schlägt der
-- Upload aus einem anderen Grund fehl, wird der Eintrag mit zurückgerollt.
create function private.register_upload(uid uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if uid is null then
    return false;
  end if;
  -- gleichzeitige Uploads desselben Nutzers nacheinander prüfen
  perform pg_advisory_xact_lock(hashtextextended('upload:' || uid::text, 0));
  if (select count(*) from private.upload_log l
      where l.user_id = uid and l.created_at > now() - interval '24 hours') >= 50 then
    return false;
  end if;
  delete from private.upload_log l where l.user_id = uid and l.created_at < now() - interval '2 days';
  insert into private.upload_log (user_id) values (uid);
  return true;
end $$;

-- Profilbild sichtbar? Nur für Angemeldete, nicht bei gesperrten oder blockierten Profilen.
create function private.avatar_is_visible(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.profiles p
    where p.avatar_path = path
      and (p.id = auth.uid()
           or (p.banned_at is null and not private.is_blocked_between(auth.uid(), p.id))))
$$;

-- Ist das Bild Teil eines Rezepts/Profils, das der Aufrufer sehen darf?
-- Läuft mit den Rechten des Aufrufers, damit die RLS der Rezept-Tabellen greift.
create function private.image_is_visible(path text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.recipes r where r.cover_path = path)
      or exists (select 1 from public.steps s where s.image_path = path)
      or private.avatar_is_visible(path)
$$;

revoke all on function private.register_upload(uuid) from public;
revoke all on function private.image_is_visible(text) from public;
revoke all on function private.avatar_is_visible(text) from public;
grant execute on function private.register_upload(uuid) to authenticated, service_role;
grant execute on function private.image_is_visible(text) to anon, authenticated, service_role;
grant execute on function private.avatar_is_visible(text) to anon, authenticated, service_role;

create policy images_select on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or private.image_is_visible(name)
    )
  );

create policy images_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'webp')
    and private.can_post()
    and private.register_upload((select auth.uid()))
  );

-- Überschreiben/Umbenennen: gleiche Regeln wie beim Hochladen, zählt als Upload
create policy images_update on storage.objects for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'webp')
    and private.can_post()
    and private.register_upload((select auth.uid()))
  );

create policy images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);
