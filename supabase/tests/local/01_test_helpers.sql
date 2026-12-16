-- =============================================================================
-- NUR FÜR LOKALE TESTS: Hilfsfunktionen zum Rollenwechsel und eine kleine Testwelt.
-- =============================================================================
create extension if not exists pgtap;

create schema tests;
grant usage on schema tests to anon, authenticated;

-- Feste IDs, damit die Tests lesbar bleiben
--   Nutzer:  alice 1111…  bob 2222…  carol 3333…  dave 4444… (gesperrt)  eve 5555… (AGB nicht akzeptiert)
--   Rezepte: s…01 Start-Rezept
--            a…01 alice privat   a…02 alice Follower   a…03 alice KI (unbestätigt)   a…04 alice importiert
--            b…01 bob Follower   d…01 dave Follower

create function tests.create_user(p_id uuid, p_name text, p_accept_terms boolean default true)
returns uuid language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (p_id, p_name || '@example.test', jsonb_build_object('full_name', p_name));
  if p_accept_terms then
    update public.profiles set terms_accepted_at = now() where id = p_id;
  end if;
  return p_id;
end $$;

create function tests.login_as(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.login_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end $$;

create function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'none', true);
end $$;

create function tests.seed_world() returns void language plpgsql as $$
begin
  perform tests.create_user('11111111-1111-1111-1111-111111111111', 'Alice');
  perform tests.create_user('22222222-2222-2222-2222-222222222222', 'Bob');
  perform tests.create_user('33333333-3333-3333-3333-333333333333', 'Carol');
  perform tests.create_user('44444444-4444-4444-4444-444444444444', 'Dave');
  perform tests.create_user('55555555-5555-5555-5555-555555555555', 'Eve', false);

  -- Start-Rezept (wird später vom Server mit service_role eingespielt)
  insert into public.recipes (id, owner_id, title, visibility, source_type, cover_path)
  values ('50000000-0000-0000-0000-000000000001', null, 'Zimtschnecken', 'public', 'seed', 'seed/zimt.jpg');
  insert into public.ingredients (id, recipe_id, position, amount, unit, name)
  values ('51000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 0, 500, 'g', 'Mehl');
  insert into public.steps (id, recipe_id, position, body)
  values ('52000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 0, 'Teig kneten');

  insert into public.recipes (id, owner_id, title, visibility, source_type) values
    ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Alice privat',   'private',   'own'),
    ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Alice Follower', 'followers', 'own'),
    ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Bob Follower',   'followers', 'own'),
    ('d0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', 'Dave Follower',  'followers', 'own');
  insert into public.recipes (id, owner_id, title, visibility, source_type) values
    ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Alice KI', 'private', 'ai');
  insert into public.recipes (id, owner_id, title, visibility, source_type, source_url) values
    ('a0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'Alice Import', 'private',
     'imported', 'https://example.com/rezept');

  insert into public.ingredients (id, recipe_id, position, amount, unit, name) values
    ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 0, 1, 'Prise', 'Salz'),
    ('a1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 0, 200, 'ml', 'Milch');
  insert into public.steps (id, recipe_id, position, body) values
    ('a2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 0, 'Geheimer Schritt'),
    ('a2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 0, 'Milch erwärmen');
  insert into public.step_ingredients (recipe_id, step_id, ingredient_id) values
    ('a0000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000002');

  -- bob <-> alice folgen sich, carol folgt dave
  insert into public.follows (follower_id, followee_id) values
    ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111'),
    ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222'),
    ('33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444');
end $$;

-- Bildet den Upload des echten Supabase-Speicher-Servers nach:
-- 1) Probe-Insert mit den Rechten des Nutzers (prüft die RLS-Regeln) – wird IMMER zurückgerollt
-- 2) der eigentliche Datensatz wird mit Admin-Rechten geschrieben (owner_id = Nutzer)
create function tests.storage_upload(p_name text) returns void language plpgsql as $$
declare
  uid  text := auth.uid()::text;
  prev text := current_setting('role');
begin
  begin
    insert into storage.objects (bucket_id, name) values ('images', p_name);
    raise exception 'probe' using errcode = 'TSTRB';
  exception when sqlstate 'TSTRB' then
    null;  -- Probe bestanden, zurückgerollt
  end;
  perform set_config('role', 'none', true);
  insert into storage.objects (bucket_id, name, owner_id) values ('images', p_name, uid)
  on conflict (bucket_id, name) do update set updated_at = now();
  perform set_config('role', prev, true);
end $$;
