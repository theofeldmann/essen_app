-- Speicher-Regeln, Datenintegrität und Konto löschen.
begin;
select plan(25);
select tests.seed_world();

-- Bild des Start-Rezepts liegt im Speicher
insert into storage.objects (bucket_id, name, owner_id) values ('images', 'seed/zimt.jpg', null);

-- ---------- Hochladen ----------
select tests.login_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/cover.jpg') $$,
  'Upload in den eigenen Ordner');
select throws_ok($$ select tests.storage_upload('22222222-2222-2222-2222-222222222222/fremd.jpg') $$,
  '42501', null, 'kein Upload in fremde Ordner');
select throws_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/skript.svg') $$,
  '42501', null, 'nur JPEG/WebP');
select throws_ok($$ select tests.storage_upload('seed/fake.jpg') $$,
  '42501', null, 'kein Upload in den Start-Rezept-Ordner');

-- ---------- Sichtbarkeit von Bildern ----------
select tests.login_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from storage.objects where name like '1111%'), 0,
  'fremdes Bild ohne Rezept ist unsichtbar');
select tests.login_as('11111111-1111-1111-1111-111111111111');
update public.recipes set cover_path = '11111111-1111-1111-1111-111111111111/cover.jpg'
where id = 'a0000000-0000-0000-0000-000000000002';
select tests.login_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from storage.objects where name like '1111%'), 1,
  'Follower sieht das Titelbild eines Follower-Rezepts');
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from storage.objects where name like '1111%'), 0,
  'Fremde sehen das Titelbild nicht');
delete from storage.objects where name like '1111%';
select tests.login_anon();
select results_eq($$ select name from storage.objects $$, $$ values ('seed/zimt.jpg') $$,
  'anon sieht nur Bilder von Start-Rezepten');

-- fremdes Bild ins eigene Rezept "einbauen" geht nicht
select tests.login_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ update public.recipes set cover_path = '11111111-1111-1111-1111-111111111111/cover.jpg'
                    where id = 'b0000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'kein fremdes Bild als Titelbild');
select throws_ok($$ insert into public.steps (recipe_id, position, body, image_path)
                    values ('b0000000-0000-0000-0000-000000000001', 0, 'x',
                            '11111111-1111-1111-1111-111111111111/cover.jpg') $$,
  '42501', null, 'kein fremdes Bild als Schrittbild');
select throws_ok($$ update public.profiles set avatar_path = '11111111-1111-1111-1111-111111111111/cover.jpg'
                    where id = '22222222-2222-2222-2222-222222222222' $$,
  '23514', null, 'kein fremdes Bild als Profilbild');

select tests.logout();
select is((select count(*)::int from storage.objects where name like '1111%'), 1,
  'Fremde können keine Bilder löschen');

-- ---------- Upload-Grenzen (über den nachgebildeten Speicher-Server) ----------
-- alice hat oben 1 Bild hochgeladen; 48 weitere Uploads über den Server -> 49 heute
select tests.logout();
insert into storage.objects (bucket_id, name, owner_id, version)
select 'images', '11111111-1111-1111-1111-111111111111/' || g || '.jpg', '11111111-1111-1111-1111-111111111111', 'v1' from generate_series(1, 48) g;
select tests.login_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/nr50.jpg') $$, 'der 50. Upload am Tag klappt');
select throws_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/zuviel.jpg') $$,
  '42501', null, 'höchstens 50 Uploads pro Tag');
select throws_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/1.jpg', true) $$,
  '42501', null, 'auch Überschreiben zählt zum Tageslimit');
select throws_ok($$ select tests.storage_signed_upload('11111111-1111-1111-1111-111111111111/signiert.jpg', '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'signierte Upload-Links umgehen das Tageslimit nicht');
delete from storage.objects where name = '11111111-1111-1111-1111-111111111111/2.jpg';
select throws_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/2.jpg') $$,
  '42501', null, 'Löschen und neu Hochladen umgeht das Tageslimit nicht');

-- einen Tag später
select tests.logout();
update private.upload_log set created_at = now() - interval '2 days' where owner_id = '11111111-1111-1111-1111-111111111111';
select tests.login_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/morgen.jpg') $$, 'nach 24 Stunden geht es wieder');
select lives_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/morgen.jpg', true) $$, 'erlaubtes Überschreiben klappt');

-- Gesamtgrenze: alice hat jetzt 50 Dateien; 450 alte dazu (ohne Trigger eingespielt) -> 500
select tests.logout();
set local session_replication_role = replica;
insert into storage.objects (bucket_id, name, owner_id, created_at)
select 'images', '11111111-1111-1111-1111-111111111111/alt' || g || '.jpg', '11111111-1111-1111-1111-111111111111', now() - interval '3 days' from generate_series(1, 450) g;
set local session_replication_role = origin;
select tests.login_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select tests.storage_upload('11111111-1111-1111-1111-111111111111/zuviele.jpg') $$,
  '42501', null, 'höchstens 500 Dateien pro Nutzer insgesamt');

-- ---------- Integrität ----------
select throws_ok($$ insert into public.step_ingredients (recipe_id, step_id, ingredient_id)
                    values ('a0000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002',
                            'a1000000-0000-0000-0000-000000000001') $$,
  '23503', null, 'Zutat eines anderen Rezepts kann keinem Schritt zugeordnet werden');

-- ---------- Profil beim Registrieren ----------
select tests.logout();
select results_eq($$ select username, display_name from public.profiles
                     where id = '11111111-1111-1111-1111-111111111111' $$,
  $$ values ('koch_111111111111', 'Alice') $$, 'Profil wird bei der Registrierung angelegt');

-- ---------- Konto löschen ----------
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 0,
  'Profil ist weg');
select is((select count(*)::int from public.recipes where owner_id = '11111111-1111-1111-1111-111111111111')
        + (select count(*)::int from public.ingredients where recipe_id::text like 'a0000000%')
        + (select count(*)::int from public.steps where recipe_id::text like 'a0000000%'), 0,
  'Rezepte, Zutaten und Schritte sind weg');
select is((select count(*)::int from public.follows
           where '11111111-1111-1111-1111-111111111111' in (follower_id, followee_id)), 0,
  'Folgen-Beziehungen sind weg');

select * from finish();
rollback;
