-- Ergänzende Tests aus dem unabhängigen Review: jede Regel hat einen Test.
--   alice 1111…  bob 2222…  carol 3333…  dave 4444…  eve 5555… (AGB nicht akzeptiert)
--   bob <-> alice folgen sich, carol folgt dave
begin;
select plan(52);
select tests.seed_world();

-- ---------- Bucket ----------
select results_eq(
  $$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'images' $$,
  $$ values (false, 5242880::bigint, array['image/jpeg', 'image/webp']) $$,
  'Bild-Bucket: privat, max. 5 MB, nur JPEG/WebP');
select is((select provolatile::text from pg_proc where oid = 'private.upload_allowed(uuid)'::regprocedure), 's',
  'Upload-Prüfung ist nur lesend (der Speicher-Server rollt seine Probe zurück)');

-- ---------- Blockieren ----------
select tests.login_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.blocks (blocker_id, blocked_id)
                    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333') $$,
  '42501', null, 'keine Blockierung im Namen anderer');
select tests.logout();
insert into public.blocks (blocker_id, blocked_id)
values ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555');
select tests.login_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.blocks), 0, 'fremde Blockier-Listen sind nicht lesbar');
delete from public.blocks where blocker_id = '11111111-1111-1111-1111-111111111111';
select tests.logout();
select is((select count(*)::int from public.blocks where blocker_id = '11111111-1111-1111-1111-111111111111'), 1,
  'fremde Blockierungen sind nicht löschbar');

-- ---------- Folgen ----------
select tests.login_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ insert into public.follows (follower_id, followee_id)
                    values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333') $$,
  '42501', null, 'kein Folgen im Namen anderer');
select is((select count(*)::int from public.follows), 1, 'nur eigene Folgen-Beziehungen sind lesbar');
delete from public.follows where follower_id = '22222222-2222-2222-2222-222222222222';
select tests.logout();
select is((select count(*)::int from public.follows where follower_id = '22222222-2222-2222-2222-222222222222'), 1,
  'fremde Folgen-Beziehungen sind nicht löschbar');

-- ---------- Fremde schreiben keine Kind-Daten (bob sieht alice' Follower-Rezept) ----------
select tests.login_as('22222222-2222-2222-2222-222222222222');
update public.steps set body = 'gehackt' where id = 'a2000000-0000-0000-0000-000000000002';
delete from public.steps where id = 'a2000000-0000-0000-0000-000000000002';
update public.ingredients set name = 'Gift' where id = 'a1000000-0000-0000-0000-000000000002';
delete from public.step_ingredients where recipe_id = 'a0000000-0000-0000-0000-000000000002';
select throws_ok($$ insert into public.step_ingredients (recipe_id, step_id, ingredient_id)
                    values ('a0000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
                            'a1000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'keine Zuordnungen in fremden Rezepten');
select tests.logout();
select results_eq(
  $$ select (select body from public.steps where id = 'a2000000-0000-0000-0000-000000000002'),
            (select name from public.ingredients where id = 'a1000000-0000-0000-0000-000000000002'),
            (select count(*)::int from public.step_ingredients where recipe_id = 'a0000000-0000-0000-0000-000000000002') $$,
  $$ values ('Milch erwärmen', 'Milch', 1) $$,
  'Fremde können Schritte, Zutaten und Zuordnungen weder ändern noch löschen');

-- ---------- Speicher: verschieben und umbenennen ----------
select tests.login_as('11111111-1111-1111-1111-111111111111');
insert into storage.objects (bucket_id, name) values ('images', '11111111-1111-1111-1111-111111111111/a.jpg');
select throws_ok($$ update storage.objects set name = '11111111-1111-1111-1111-111111111111/a.svg'
                    where name = '11111111-1111-1111-1111-111111111111/a.jpg' $$,
  '42501', null, 'Umbenennen in eine andere Dateiart ist verboten');
select throws_ok($$ update storage.objects set name = '22222222-2222-2222-2222-222222222222/a.jpg'
                    where name = '11111111-1111-1111-1111-111111111111/a.jpg' $$,
  '42501', null, 'eigenes Bild kann nicht in fremde Ordner verschoben werden');
select tests.login_as('22222222-2222-2222-2222-222222222222');
update storage.objects set name = '22222222-2222-2222-2222-222222222222/geklaut.jpg'
where name = '11111111-1111-1111-1111-111111111111/a.jpg';
select tests.logout();
select is((select count(*)::int from storage.objects where name = '11111111-1111-1111-1111-111111111111/a.jpg'), 1,
  'fremde Bilder können nicht verschoben werden');

-- ---------- Herkunft bei eigenen Duplikaten ----------
select tests.login_as('11111111-1111-1111-1111-111111111111');
insert into public.recipes (id, owner_id, title, origin_recipe_id)
values ('a0000000-0000-0000-0000-000000000020', '11111111-1111-1111-1111-111111111111', 'Dup Import',
        'a0000000-0000-0000-0000-000000000004');
select results_eq(
  $$ select source_type::text, visibility::text, source_url from public.recipes
     where id = 'a0000000-0000-0000-0000-000000000020' $$,
  $$ values ('imported', 'private', 'https://example.com/rezept') $$,
  'Duplikat eines Imports bleibt importiert, privat und mit Quelle');
select throws_ok($$ insert into public.recipes (owner_id, title, origin_recipe_id, visibility)
                    values ('11111111-1111-1111-1111-111111111111', 'Dup KI', 'a0000000-0000-0000-0000-000000000003',
                            'followers') $$,
  '23514', null, 'Duplikat eines unbestätigten KI-Rezepts kann nicht geteilt werden');
insert into public.recipes (id, owner_id, title, origin_recipe_id)
values ('a0000000-0000-0000-0000-000000000021', '11111111-1111-1111-1111-111111111111', 'Dup KI privat',
        'a0000000-0000-0000-0000-000000000003');
select results_eq(
  $$ select source_type::text, confirmed_own from public.recipes where id = 'a0000000-0000-0000-0000-000000000021' $$,
  $$ values ('ai', false) $$, 'Duplikat eines KI-Rezepts erbt "ai" und "unbestätigt"');

-- ---------- RPC ----------
select ok(not has_function_privilege('anon', 'public.get_my_profile()', 'execute'),
  'get_my_profile ist für anon nicht aufrufbar');

-- ---------- Gesperrte ----------
select tests.logout();
update public.profiles set banned_at = now() where id = '44444444-4444-4444-4444-444444444444';
select tests.login_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ insert into public.steps (recipe_id, position, body)
                    values ('d0000000-0000-0000-0000-000000000001', 0, 'x') $$,
  '42501', null, 'Gesperrte schreiben keine Schritte');
select throws_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                    values ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'spam') $$,
  '42501', null, 'Gesperrte können nicht melden');
select throws_ok($$ update public.profiles set display_name = 'Neu' where id = '44444444-4444-4444-4444-444444444444' $$,
  '42501', null, 'Gesperrte können ihr Profil nicht ändern');
select throws_ok($$ insert into public.saves (user_id, recipe_id)
                    values ('44444444-4444-4444-4444-444444444444', '50000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'Gesperrte können nichts speichern');

-- ---------- Nutzungsbedingungen ----------
select tests.login_as('55555555-5555-5555-5555-555555555555');
select lives_ok($$ update public.profiles set terms_accepted_at = now()
                   where id = '55555555-5555-5555-5555-555555555555' $$,
  'Nutzungsbedingungen akzeptieren geht ohne Posting-Recht');
select lives_ok($$ insert into public.recipes (owner_id, title)
                   values ('55555555-5555-5555-5555-555555555555', 'Jetzt mit AGB') $$,
  'nach Zustimmung darf man posten');

-- ---------- Admin ----------
select tests.logout();
update public.profiles set is_admin = true where id = '33333333-3333-3333-3333-333333333333';
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.profiles where id = '44444444-4444-4444-4444-444444444444'), 1,
  'Admin sieht gesperrte Profile');

-- ---------- Moderation: ausgeblendete Rezepte (hidden_at) ----------
select tests.logout();
update public.recipes set hidden_at = now()
where id in ('a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001');
select tests.login_anon();
select is((select count(*)::int from public.recipes), 0, 'anon sieht ausgeblendete Start-Rezepte nicht');
select tests.login_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'), 0,
  'Follower sehen ausgeblendete Rezepte nicht');
select is((select count(*)::int from public.steps where recipe_id = 'a0000000-0000-0000-0000-000000000002'), 0,
  '… und auch ihre Schritte nicht');
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'), 1,
  'Admin sieht ausgeblendete Rezepte');
select tests.login_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'), 1,
  'Besitzerin sieht ihr ausgeblendetes Rezept');
select throws_ok($$ insert into public.recipes (owner_id, title, origin_recipe_id)
                    values ('11111111-1111-1111-1111-111111111111', 'Umgehung', 'a0000000-0000-0000-0000-000000000002') $$,
  '42501', 'Original-Rezept wurde von der Moderation ausgeblendet',
  'ausgeblendetes Rezept kann nicht per Kopie wieder veröffentlicht werden');
select throws_ok($$ update public.recipes set title = 'x', hidden_at = null
                    where id = 'a0000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'Besitzerin kann die Ausblendung nicht aufheben');

-- ---------- Melden ----------
-- gemeldeter Nutzer verschwindet für den Meldenden
select tests.logout();
update public.recipes set hidden_at = null where id = 'a0000000-0000-0000-0000-000000000002';
update public.profiles set is_admin = false where id = '33333333-3333-3333-3333-333333333333';
select tests.login_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                   values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'offensive') $$,
  'Nutzer melden');
select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 0,
  'gemeldetes Profil verschwindet für den Meldenden');
select is((select count(*)::int from public.recipes where owner_id = '11111111-1111-1111-1111-111111111111'), 0,
  'Rezepte gemeldeter Nutzer verschwinden für den Meldenden');
select throws_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                    values ('22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 'spam') $$,
  '42501', null, 'sich selbst melden geht nicht');

-- bereits blockierte Nutzer lassen sich noch melden
select tests.login_as('33333333-3333-3333-3333-333333333333');
insert into public.blocks (blocker_id, blocked_id)
values ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                   values ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'spam') $$,
  'blockierten Nutzer nachträglich melden');
select tests.login_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                    values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'spam') $$,
  '42501', null, 'wer blockiert wurde, kann den Blockierenden nicht melden');

-- jedes Ziel nur einmal
select tests.logout();
select throws_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                    values ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'other') $$,
  '23505', null, 'dasselbe Ziel kann nur einmal gemeldet werden');

-- höchstens 20 Meldungen pro Tag
insert into public.recipes (id, owner_id, title, visibility)
select ('e0000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid,
       '55555555-5555-5555-5555-555555555555', 'R' || g, 'followers'
from generate_series(1, 20) g;
insert into public.reports (reporter_id, recipe_id, reason)
select '11111111-1111-1111-1111-111111111111', ('e0000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'spam'
from generate_series(1, 19) g;
select tests.login_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ insert into public.reports (reporter_id, reported_user_id, reason, created_at)
                    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'spam',
                            '2000-01-01') $$,
  '42501', null, 'Meldezeitpunkt kann nicht vorgegeben werden');
select lives_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                   values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'spam') $$,
  'die 20. Meldung am Tag klappt');
select throws_ok($$ insert into public.reports (reporter_id, reported_user_id, reason)
                    values ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555', 'spam') $$,
  '42501', null, 'höchstens 20 Meldungen pro Tag');

-- ---------- Bilder von Schritten und Profilen ----------
select tests.logout();
delete from public.reports;
delete from public.blocks;
update public.profiles set banned_at = null;
insert into public.follows (follower_id, followee_id)
values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111')
on conflict do nothing;
select tests.login_as('11111111-1111-1111-1111-111111111111');
select tests.storage_upload('11111111-1111-1111-1111-111111111111/schritt.jpg');
select tests.storage_upload('11111111-1111-1111-1111-111111111111/ich.jpg');
update public.steps set image_path = '11111111-1111-1111-1111-111111111111/schritt.jpg'
where id = 'a2000000-0000-0000-0000-000000000002';
update public.profiles set avatar_path = '11111111-1111-1111-1111-111111111111/ich.jpg'
where id = '11111111-1111-1111-1111-111111111111';
select tests.login_as('22222222-2222-2222-2222-222222222222');
select results_eq($$ select name from storage.objects where name like '1111%' order by name $$,
  $$ values ('11111111-1111-1111-1111-111111111111/ich.jpg'), ('11111111-1111-1111-1111-111111111111/schritt.jpg') $$,
  'Follower sieht Schrittbild und Profilbild');
select tests.login_as('33333333-3333-3333-3333-333333333333');
select results_eq($$ select name from storage.objects where name like '1111%' $$,
  $$ values ('11111111-1111-1111-1111-111111111111/ich.jpg') $$,
  'Fremde sehen das Profilbild, aber kein Schrittbild eines Follower-Rezepts');
select tests.login_anon();
select is((select count(*)::int from storage.objects where name like '1111%'), 0,
  'anon sieht weder Schritt- noch Profilbilder');
select tests.login_as('11111111-1111-1111-1111-111111111111');
insert into public.blocks (blocker_id, blocked_id)
values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333');
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from storage.objects where name like '1111%'), 0,
  'Blockierte sehen das Profilbild nicht');
select tests.login_as('22222222-2222-2222-2222-222222222222');
insert into public.reports (reporter_id, reported_user_id, reason)
values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'spam');
select is((select count(*)::int from storage.objects where name like '1111%'), 0,
  'nach dem Melden sind auch die Bilder des Nutzers verborgen');
select tests.logout();
delete from public.reports;
delete from public.blocks;
update public.profiles set banned_at = now() where id = '11111111-1111-1111-1111-111111111111';
select tests.login_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from storage.objects where name like '1111%'), 0,
  'Bilder gesperrter Nutzer sind verborgen');

-- ---------- Gesperrte: auch Zutaten und Zuordnungen ----------
select tests.login_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ insert into public.ingredients (recipe_id, position, name)
                    values ('a0000000-0000-0000-0000-000000000002', 7, 'Zucker') $$,
  '42501', null, 'Gesperrte schreiben keine Zutaten');
select throws_ok($$ insert into public.step_ingredients (recipe_id, step_id, ingredient_id)
                    values ('a0000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001',
                            'a1000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'Gesperrte schreiben keine Zuordnungen');

-- ---------- zweite Verteidigungslinie: Trigger auch ohne Spaltenrechte ----------
select tests.logout();
select throws_ok($$ update public.recipes set owner_id = '22222222-2222-2222-2222-222222222222'
                    where id = 'a0000000-0000-0000-0000-000000000002' $$,
  '42501', 'owner_id ist unveränderlich', 'Trigger schützt owner_id');
select throws_ok($$ update public.recipes set source_url = 'https://example.com/x'
                    where id = 'a0000000-0000-0000-0000-000000000004' $$,
  '42501', 'source_url ist unveränderlich', 'Trigger schützt source_url');

-- ---------- Zustimmung zu den Nutzungsbedingungen ----------
select tests.login_as('22222222-2222-2222-2222-222222222222');
update public.profiles set terms_accepted_at = '2000-01-01' where id = '22222222-2222-2222-2222-222222222222';
update public.profiles set terms_accepted_at = null where id = '22222222-2222-2222-2222-222222222222';
select tests.logout();
select ok((select terms_accepted_at > now() - interval '1 minute' from public.profiles
           where id = '22222222-2222-2222-2222-222222222222'),
  'Zustimmungszeitpunkt setzt der Server und lässt sich nicht zurücknehmen');

select tests.logout();
select * from finish();
rollback;
