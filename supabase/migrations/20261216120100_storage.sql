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

-- Upload-Grenzen
--   * höchstens 50 Uploads (neu, überschrieben oder verschoben) in 24 Stunden
--   * höchstens 500 Dateien insgesamt pro Nutzer
-- Der Supabase-Speicher-Server prüft die RLS-Regeln nur mit einem Probe-Insert, den er zurückrollt,
-- und schreibt danach mit erhöhten Rechten – bei signierten Upload-Links sogar viel später.
-- Verbindlich gezählt wird deshalb in einem Trigger auf dem TATSÄCHLICHEN Schreiben (unten).
-- Die Regel-Prüfung liest denselben Zähler nur, damit Uploads früh abgelehnt werden.
create table private.upload_log (
  owner_id   text not null,
  created_at timestamptz not null default now()
);
create index upload_log_owner_idx on private.upload_log (owner_id, created_at);
alter table private.upload_log enable row level security;  -- kein Zugriff außer über Funktionen
revoke all on private.upload_log from public, anon, authenticated;

create function private.upload_allowed(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null
     and (select count(*) from private.upload_log l
          where l.owner_id = uid::text and l.created_at > now() - interval '24 hours') < 50
     and (select count(*) from storage.objects o
          where o.bucket_id = 'images' and o.owner_id = uid::text) < 500
$$;

-- Läuft NACH dem Schreiben (auch bei INSERT … ON CONFLICT DO UPDATE nur einmal pro tatsächlicher
-- Änderung). Eine Ausnahme bricht das Schreiben ab; der Speicher-Server löscht dann die Datei.
create function private.enforce_upload_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.bucket_id <> 'images' or new.owner_id is null then
    return null;  -- z. B. Start-Rezept-Bilder, vom Server eingespielt
  end if;
  if tg_op = 'UPDATE' and new.name is not distinct from old.name
     and new.version is not distinct from old.version then
    return null;  -- nur Metadaten geändert, kein neuer Upload
  end if;
  -- gleichzeitige Uploads desselben Nutzers nacheinander prüfen
  perform pg_advisory_xact_lock(hashtextextended('upload:' || new.owner_id, 0));
  insert into private.upload_log (owner_id) values (new.owner_id);
  if (select count(*) from private.upload_log l
      where l.owner_id = new.owner_id and l.created_at > now() - interval '24 hours') > 50 then
    raise exception 'Tageslimit für Bilder erreicht' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (select count(*) from storage.objects o
      where o.bucket_id = 'images' and o.owner_id = new.owner_id) > 500 then
    raise exception 'Speicherplatz für Bilder ausgeschöpft' using errcode = '42501';
  end if;
  delete from private.upload_log l where l.owner_id = new.owner_id and l.created_at < now() - interval '2 days';
  return null;
end $$;

create trigger enforce_upload_quota
  after insert or update on storage.objects
  for each row execute function private.enforce_upload_quota();

-- Profilbild sichtbar? Nur für Angemeldete, nicht bei gesperrten oder blockierten Profilen.
create function private.avatar_is_visible(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.profiles p
    where p.avatar_path = path
      and (p.id = auth.uid()
           or (p.banned_at is null
               and not private.is_blocked_between(auth.uid(), p.id)
               and not private.has_reported_user(auth.uid(), p.id))))
$$;

-- Ist das Bild Teil eines Rezepts/Profils, das der Aufrufer sehen darf?
-- Läuft mit den Rechten des Aufrufers, damit die RLS der Rezept-Tabellen greift.
create function private.image_is_visible(path text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.recipes r where r.cover_path = path)
      or exists (select 1 from public.steps s where s.image_path = path)
      or private.avatar_is_visible(path)
$$;

revoke all on function private.upload_allowed(uuid) from public;
revoke all on function private.enforce_upload_quota() from public;
revoke all on function private.image_is_visible(text) from public;
revoke all on function private.avatar_is_visible(text) from public;
grant execute on function private.upload_allowed(uuid) to authenticated, service_role;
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
    and private.upload_allowed((select auth.uid()))
  );

-- Überschreiben/Umbenennen: gleiche Regeln wie beim Hochladen
create policy images_update on storage.objects for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'webp')
    and private.can_post()
    and private.upload_allowed((select auth.uid()))
  );

create policy images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);
