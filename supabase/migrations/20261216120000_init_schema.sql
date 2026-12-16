-- =============================================================================
-- Schritt – Grundschema
-- Regeln aus docs/PLAN.md, Abschnitt "Regeln, die die Datenbank erzwingt":
--   * RLS auf jeder Tabelle
--   * importierte Rezepte sind immer privat
--   * KI-Rezepte sind privat, bis "eigenes Rezept" bestätigt ist
--   * "public" nur für Start-Rezepte (seed, ohne Besitzer)
--   * Herkunft (source_type), Besitzer und Original sind unveränderlich, Kopien erben sie
--   * Blockieren wirkt in beide Richtungen, Melden blendet für den Meldenden sofort aus
-- =============================================================================

-- Hilfsfunktionen liegen in einem Schema, das die API (PostgREST) NICHT ausliefert.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Typen
-- -----------------------------------------------------------------------------
create type public.recipe_visibility as enum ('private', 'followers', 'public');
create type public.recipe_source as enum ('own', 'imported', 'ai', 'seed');
create type public.report_reason as enum ('spam', 'offensive', 'copyright', 'dangerous', 'other');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

-- -----------------------------------------------------------------------------
-- Profile (1:1 zu auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  username          text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name      text not null check (char_length(display_name) between 1 and 50),
  bio               text check (char_length(bio) <= 300),
  avatar_path       text check (char_length(avatar_path) <= 300),
  is_admin          boolean not null default false,
  banned_at         timestamptz,
  terms_accepted_at timestamptz,
  created_at        timestamptz not null default now(),
  -- Profilbild nur aus dem eigenen Speicher-Ordner (sonst könnte man fremde Bilder "freischalten")
  constraint avatar_in_own_folder check (avatar_path is null or split_part(avatar_path, '/', 1) = id::text)
);

-- -----------------------------------------------------------------------------
-- Rezepte
-- -----------------------------------------------------------------------------
create table public.recipes (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid references public.profiles (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 120),
  intro            text check (char_length(intro) <= 500),
  servings         numeric(6, 2) not null default 4 check (servings > 0 and servings <= 100),
  servings_unit    text not null default 'Portionen' check (char_length(servings_unit) between 1 and 30),
  total_minutes    integer check (total_minutes between 0 and 10080),
  cover_path       text check (char_length(cover_path) <= 300),
  visibility       public.recipe_visibility not null default 'private',
  source_type      public.recipe_source not null default 'own',
  source_url       text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 2000)),
  origin_recipe_id uuid references public.recipes (id) on delete set null,
  confirmed_own    boolean not null default false,
  like_count       integer not null default 0 check (like_count >= 0),
  hidden_at        timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint seed_has_no_owner      check ((source_type = 'seed') = (owner_id is null)),
  constraint imported_is_private    check (source_type <> 'imported' or visibility = 'private'),
  constraint ai_private_until_own   check (source_type <> 'ai' or confirmed_own or visibility = 'private'),
  constraint public_only_for_seed   check (visibility <> 'public' or source_type = 'seed'),
  constraint confirmed_own_only_ai  check (not confirmed_own or source_type = 'ai'),
  constraint own_has_no_source_url  check (source_type <> 'own' or source_url is null),
  -- Titelbild nur aus dem eigenen Speicher-Ordner; Start-Rezepte aus "seed/"
  constraint cover_in_own_folder    check (
    cover_path is null
    or (owner_id is not null and split_part(cover_path, '/', 1) = owner_id::text)
    or (owner_id is null and split_part(cover_path, '/', 1) = 'seed'))
);

create index recipes_owner_idx on public.recipes (owner_id);
create index recipes_visibility_idx on public.recipes (visibility) where hidden_at is null;
create index recipes_origin_idx on public.recipes (origin_recipe_id);
create index recipes_cover_idx on public.recipes (cover_path) where cover_path is not null;

create table public.ingredients (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.recipes (id) on delete cascade,
  position   integer not null check (position between 0 and 999),
  amount     numeric(10, 3) check (amount is null or amount >= 0),
  unit       text check (char_length(unit) <= 20),
  name       text not null check (char_length(name) between 1 and 120),
  note       text check (char_length(note) <= 120),
  scalable   boolean not null default true,
  group_name text check (char_length(group_name) <= 60),
  unique (id, recipe_id),
  unique (recipe_id, position) deferrable initially deferred
);

create table public.steps (
  id            uuid primary key default gen_random_uuid(),
  recipe_id     uuid not null references public.recipes (id) on delete cascade,
  position      integer not null check (position between 0 and 999),
  title         text check (char_length(title) <= 80),
  body          text not null check (char_length(body) between 1 and 2000),
  timer_seconds integer check (timer_seconds between 1 and 86400),
  image_path    text check (char_length(image_path) <= 300),
  unique (id, recipe_id),
  unique (recipe_id, position) deferrable initially deferred
);

-- Welche Zutat wird in welchem Schritt gebraucht. Zusammengesetzte Fremdschlüssel
-- stellen sicher, dass Schritt und Zutat zum selben Rezept gehören.
create table public.step_ingredients (
  recipe_id     uuid not null,
  step_id       uuid not null,
  ingredient_id uuid not null,
  primary key (step_id, ingredient_id),
  foreign key (step_id, recipe_id) references public.steps (id, recipe_id) on delete cascade,
  foreign key (ingredient_id, recipe_id) references public.ingredients (id, recipe_id) on delete cascade
);

create index ingredients_recipe_idx on public.ingredients (recipe_id);
create index steps_recipe_idx on public.steps (recipe_id);
create index steps_image_idx on public.steps (image_path) where image_path is not null;
create index profiles_avatar_idx on public.profiles (avatar_path) where avatar_path is not null;
create index step_ingredients_recipe_idx on public.step_ingredients (recipe_id);

-- -----------------------------------------------------------------------------
-- Social
-- -----------------------------------------------------------------------------
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

create table public.likes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  recipe_id  uuid not null references public.recipes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
create index likes_recipe_idx on public.likes (recipe_id);

create table public.saves (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  recipe_id  uuid not null references public.recipes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
create index saves_recipe_idx on public.saves (recipe_id);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid not null references public.profiles (id) on delete cascade,
  recipe_id        uuid references public.recipes (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete cascade,
  reason           public.report_reason not null,
  details          text check (char_length(details) <= 1000),
  status           public.report_status not null default 'open',
  resolved_by      uuid references public.profiles (id) on delete set null,
  resolved_at      timestamptz,
  created_at       timestamptz not null default now(),
  check (num_nonnulls(recipe_id, reported_user_id) = 1)
);
create index reports_status_idx on public.reports (status, created_at);
create index reports_reporter_idx on public.reports (reporter_id, created_at);
create unique index reports_once_per_recipe on public.reports (reporter_id, recipe_id) where recipe_id is not null;
create unique index reports_once_per_user on public.reports (reporter_id, reported_user_id) where reported_user_id is not null;

-- -----------------------------------------------------------------------------
-- Hilfsfunktionen (SECURITY DEFINER, festes search_path, nicht über die API erreichbar)
-- -----------------------------------------------------------------------------
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.is_admin and p.banned_at is null from public.profiles p where p.id = auth.uid()),
    false)
$$;

-- Darf der aktuelle Nutzer schreiben? (angemeldet, Nutzungsbedingungen akzeptiert, nicht gesperrt)
create function private.can_post() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.banned_at is null and p.terms_accepted_at is not null)
$$;

create function private.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select a is not null and b is not null and exists (
    select 1 from public.blocks bl
    where (bl.blocker_id = a and bl.blocked_id = b) or (bl.blocker_id = b and bl.blocked_id = a))
$$;

create function private.follows(follower uuid, followee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select follower is not null and exists (
    select 1 from public.follows f where f.follower_id = follower and f.followee_id = followee)
$$;

create function private.has_reported_recipe(reporter uuid, recipe uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select reporter is not null and exists (
    select 1 from public.reports r where r.reporter_id = reporter and r.recipe_id = recipe)
$$;

create function private.has_reported_user(reporter uuid, reported uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select reporter is not null and exists (
    select 1 from public.reports r where r.reporter_id = reporter and r.reported_user_id = reported)
$$;

-- Meldungen pro Tag begrenzen (gegen Fluten der Moderations-Warteschlange).
-- Gleichzeitige Meldungen desselben Nutzers werden per Sperre nacheinander geprüft.
create function private.check_report_quota(uid uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('report:' || uid::text, 0));
  if (select count(*) from public.reports r
      where r.reporter_id = uid and r.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'Zu viele Meldungen heute – bitte morgen wieder' using errcode = '42501';
  end if;
end $$;

create function private.is_banned(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and exists (
    select 1 from public.profiles p where p.id = uid and p.banned_at is not null)
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Trigger
-- -----------------------------------------------------------------------------

-- Profil automatisch anlegen, sobald sich jemand registriert.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    'koch_' || substr(replace(new.id::text, '-', ''), 1, 12),
    coalesce(nullif(trim(left(new.raw_user_meta_data ->> 'full_name', 50)), ''), 'Neu dabei')
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Herkunft bei Kopien vererben. Läuft mit den Rechten des Aufrufers: Ein Original,
-- das er laut RLS nicht sehen darf, wird nicht gefunden -> Fehler.
create function private.recipes_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  origin record;
begin
  new.like_count := 0;
  new.hidden_at := null;
  if new.origin_recipe_id is not null then
    select r.owner_id, r.source_type, r.confirmed_own, r.source_url, r.hidden_at
      into origin
      from public.recipes r where r.id = new.origin_recipe_id;
    if not found then
      raise exception 'Original-Rezept nicht gefunden' using errcode = '42501';
    end if;
    if origin.hidden_at is not null then
      -- sonst ließe sich eine Moderations-Entscheidung per Kopie umgehen
      raise exception 'Original-Rezept wurde von der Moderation ausgeblendet' using errcode = '42501';
    end if;
    if origin.owner_id is distinct from new.owner_id or origin.source_type = 'imported' then
      -- Kopie eines fremden (oder importierten) Rezepts: bleibt für immer privat.
      new.source_type := 'imported';
      new.visibility := 'private';
      new.confirmed_own := false;
      new.source_url := origin.source_url;
    else
      -- Duplikat eines eigenen Rezepts: erbt die Herkunft.
      new.source_type := origin.source_type;
      new.confirmed_own := origin.confirmed_own;
      new.source_url := origin.source_url;
    end if;
  end if;
  return new;
end $$;

create trigger recipes_before_insert
  before insert on public.recipes
  for each row execute function private.recipes_before_insert();

create function private.recipes_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.source_type is distinct from old.source_type then
    raise exception 'source_type ist unveränderlich' using errcode = '42501';
  end if;
  if new.owner_id is distinct from old.owner_id then
    raise exception 'owner_id ist unveränderlich' using errcode = '42501';
  end if;
  if new.origin_recipe_id is distinct from old.origin_recipe_id and new.origin_recipe_id is not null then
    raise exception 'origin_recipe_id ist unveränderlich' using errcode = '42501';
  end if;
  if new.source_url is distinct from old.source_url then
    raise exception 'source_url ist unveränderlich' using errcode = '42501';
  end if;
  -- Likes allein ändern updated_at nicht.
  if row(new.title, new.intro, new.servings, new.servings_unit, new.total_minutes,
         new.cover_path, new.visibility, new.confirmed_own, new.hidden_at)
     is distinct from
     row(old.title, old.intro, old.servings, old.servings_unit, old.total_minutes,
         old.cover_path, old.visibility, old.confirmed_own, old.hidden_at) then
    new.updated_at := now();
  end if;
  return new;
end $$;

create trigger recipes_before_update
  before update on public.recipes
  for each row execute function private.recipes_before_update();

-- Like-Zähler pflegen (nur der Trigger darf like_count ändern).
create function private.likes_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.recipes set like_count = like_count + 1 where id = new.recipe_id;
  elsif tg_op = 'DELETE' then
    update public.recipes set like_count = greatest(like_count - 1, 0) where id = old.recipe_id;
  end if;
  return null;
end $$;

create trigger likes_count
  after insert or delete on public.likes
  for each row execute function private.likes_count();

-- Beim Blockieren das Folgen in beide Richtungen beenden.
create function private.blocks_remove_follows() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_id)
     or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return null;
end $$;

create trigger blocks_remove_follows
  after insert on public.blocks
  for each row execute function private.blocks_remove_follows();

-- Meldungen: Zeitpunkt und Status setzt der Server; Tageslimit für Nutzer der App.
create function private.reports_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  new.status := 'open';
  new.resolved_by := null;
  new.resolved_at := null;
  -- Ausgenommen sind nur ausdrücklich vertrauenswürdige Server-Rollen; jede andere Rolle wird begrenzt.
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    perform private.check_report_quota((select auth.uid()));
  end if;
  return new;
end $$;

create trigger reports_before_insert
  before insert on public.reports
  for each row execute function private.reports_before_insert();

-- Zustimmung zu den Nutzungsbedingungen: Zeitpunkt setzt der Server, zurücknehmen geht nicht.
create function private.profiles_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.terms_accepted_at is distinct from old.terms_accepted_at then
    new.terms_accepted_at := case when new.terms_accepted_at is null then old.terms_accepted_at else now() end;
  end if;
  return new;
end $$;

create trigger profiles_before_update
  before update on public.profiles
  for each row execute function private.profiles_before_update();

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Rechte: erst alles entziehen (Supabase vergibt standardmäßig viel), dann gezielt erlauben.
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
-- Supabase vergibt für NEUE Tabellen/Funktionen in public automatisch alle Rechte.
-- Das nehmen wir zurück: Jede künftige Migration muss Rechte ausdrücklich vergeben.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
-- Hinweis: EXECUTE für PUBLIC ist eine globale Voreinstellung (betrifft auch Erweiterungen).
-- Neue Funktionen in public brauchen daher "revoke all ... from public"; ein Test prüft das.

grant select on public.recipes, public.ingredients, public.steps, public.step_ingredients to anon, authenticated;

grant select (id, username, display_name, bio, avatar_path, created_at) on public.profiles to authenticated;
grant update (username, display_name, bio, avatar_path, terms_accepted_at) on public.profiles to authenticated;

grant insert (id, owner_id, title, intro, servings, servings_unit, total_minutes, cover_path,
              visibility, source_type, source_url, origin_recipe_id, confirmed_own)
  on public.recipes to authenticated;
grant update (title, intro, servings, servings_unit, total_minutes, cover_path, visibility, confirmed_own)
  on public.recipes to authenticated;
grant delete on public.recipes to authenticated;

grant insert, update, delete on public.ingredients, public.steps, public.step_ingredients to authenticated;
grant select, insert, delete on public.follows, public.likes, public.saves, public.blocks to authenticated;
grant select on public.reports to authenticated;
grant insert (reporter_id, recipe_id, reported_user_id, reason, details) on public.reports to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.recipes          enable row level security;
alter table public.ingredients      enable row level security;
alter table public.steps            enable row level security;
alter table public.step_ingredients enable row level security;
alter table public.follows          enable row level security;
alter table public.likes            enable row level security;
alter table public.saves            enable row level security;
alter table public.blocks           enable row level security;
alter table public.reports          enable row level security;

-- Profile: andere Profile sichtbar, außer gesperrte und blockierte.
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin())
    or (banned_at is null
        and not private.is_blocked_between((select auth.uid()), id)
        and not private.has_reported_user((select auth.uid()), id))
  );
-- Ohne can_post(): Wer die Nutzungsbedingungen noch nicht akzeptiert hat, muss das hier tun können.
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and not private.is_banned(id));

-- Rezepte lesen
create policy recipes_select on public.recipes for select to anon, authenticated
  using (
    owner_id = (select auth.uid())
    -- Admins sehen für die Moderation alles außer privaten Rezepten.
    or (visibility <> 'private' and (select private.is_admin()))
    or (
      hidden_at is null
      and (
        visibility = 'public'
        or (visibility = 'followers' and private.follows((select auth.uid()), owner_id))
      )
      and not private.is_blocked_between((select auth.uid()), owner_id)
      and not private.is_banned(owner_id)
      and not private.has_reported_recipe((select auth.uid()), id)
      and not private.has_reported_user((select auth.uid()), owner_id)
    )
  );

-- Rezepte schreiben: nur eigene, keine Start-Rezepte
create policy recipes_insert on public.recipes for insert to authenticated
  with check (owner_id = (select auth.uid()) and source_type <> 'seed' and private.can_post());
create policy recipes_update on public.recipes for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and private.can_post());
create policy recipes_delete on public.recipes for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Zutaten, Schritte, Zuordnungen: sichtbar, wenn das Rezept sichtbar ist; schreibbar für den Besitzer
create policy ingredients_select on public.ingredients for select to anon, authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id));
create policy ingredients_write on public.ingredients for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid()))
              and private.can_post());

create policy steps_select on public.steps for select to anon, authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id));
create policy steps_write on public.steps for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())))
  with check (
    exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid()))
    -- Schrittbild nur aus dem eigenen Speicher-Ordner
    and (image_path is null or split_part(image_path, '/', 1) = (select auth.uid())::text)
    and private.can_post()
  );

create policy step_ingredients_select on public.step_ingredients for select to anon, authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id));
create policy step_ingredients_write on public.step_ingredients for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid()))
              and private.can_post());

-- Folgen
create policy follows_select on public.follows for select to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));
create policy follows_insert on public.follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and private.can_post()
    and not private.is_blocked_between(follower_id, followee_id)
    and not private.is_banned(followee_id)
  );
-- Entfolgen oder einen Follower entfernen
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

-- Likes und Speichern: nur eigene, nur auf sichtbare Rezepte
create policy likes_select on public.likes for select to authenticated
  using (user_id = (select auth.uid()));
create policy likes_insert on public.likes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_post()
              and exists (select 1 from public.recipes r where r.id = recipe_id));
create policy likes_delete on public.likes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy saves_select on public.saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy saves_insert on public.saves for insert to authenticated
  with check (user_id = (select auth.uid()) and not private.is_banned(user_id)
              and exists (select 1 from public.recipes r where r.id = recipe_id));
create policy saves_delete on public.saves for delete to authenticated
  using (user_id = (select auth.uid()));

-- Blockieren: nur eigene Liste
create policy blocks_select on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy blocks_insert on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));
create policy blocks_delete on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- Meldungen: eigene sehen und anlegen; Admins sehen alle (Bearbeitung über Admin-Funktionen in Phase 6)
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.is_admin()));
create policy reports_insert on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and private.can_post()
    -- nur melden, was man auch sehen darf; Nutzer, die ICH blockiert habe, auch nachträglich
    -- (wer selbst blockiert wurde, kann den Blockierenden nicht melden)
    and (recipe_id is null or exists (select 1 from public.recipes r where r.id = recipe_id))
    and (reported_user_id is null
         or (reported_user_id <> (select auth.uid())
             and (exists (select 1 from public.profiles p where p.id = reported_user_id)
                  or exists (select 1 from public.blocks b
                             where b.blocker_id = (select auth.uid()) and b.blocked_id = reported_user_id))))
  );

-- -----------------------------------------------------------------------------
-- Eigene Profildaten inkl. geschützter Spalten (is_admin, terms_accepted_at) lesen
-- -----------------------------------------------------------------------------
create function public.get_my_profile()
returns table (id uuid, username text, display_name text, bio text, avatar_path text,
               is_admin boolean, terms_accepted_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.bio, p.avatar_path, p.is_admin, p.terms_accepted_at, p.created_at
  from public.profiles p where p.id = auth.uid()
$$;
revoke all on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;
