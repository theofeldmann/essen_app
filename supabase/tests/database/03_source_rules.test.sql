-- Herkunftsregeln: Import bleibt privat, KI erst nach Bestätigung teilbar, Herkunft unveränderlich und vererbt.
begin;
select plan(17);
select tests.seed_world();

select tests.login_as('11111111-1111-1111-1111-111111111111');

-- Import
select throws_ok($$ update public.recipes set visibility = 'followers'
                    where id = 'a0000000-0000-0000-0000-000000000004' $$,
  '23514', null, 'importiertes Rezept lässt sich nicht teilen');
select throws_ok($$ update public.recipes set confirmed_own = true
                    where id = 'a0000000-0000-0000-0000-000000000004' $$,
  '23514', null, 'importiertes Rezept kann nicht als "eigenes" bestätigt werden');
select throws_ok($$ insert into public.recipes (owner_id, title, source_type, visibility)
                    values ('11111111-1111-1111-1111-111111111111', 'x', 'imported', 'followers') $$,
  '23514', null, 'Import kann nicht geteilt angelegt werden');

-- KI
select throws_ok($$ update public.recipes set visibility = 'followers'
                    where id = 'a0000000-0000-0000-0000-000000000003' $$,
  '23514', null, 'unbestätigtes KI-Rezept lässt sich nicht teilen');
select lives_ok($$ update public.recipes set confirmed_own = true, visibility = 'followers'
                   where id = 'a0000000-0000-0000-0000-000000000003' $$,
  'KI-Rezept nach Bestätigung teilbar');

-- Herkunft unveränderlich
select throws_ok($$ update public.recipes set source_type = 'own'
                    where id = 'a0000000-0000-0000-0000-000000000004' $$,
  '42501', null, 'source_type ist für Nutzer nicht änderbar');
select throws_ok($$ update public.recipes set source_url = null
                    where id = 'a0000000-0000-0000-0000-000000000004' $$,
  '42501', null, 'source_url ist für Nutzer nicht änderbar');
select throws_ok($$ insert into public.recipes (owner_id, title, source_url)
                    values ('11111111-1111-1111-1111-111111111111', 'x', 'https://example.com') $$,
  '23514', null, 'eigenes Rezept hat keine Quell-URL');
select throws_ok($$ insert into public.recipes (owner_id, title, like_count)
                    values ('11111111-1111-1111-1111-111111111111', 'x', 999) $$,
  '42501', null, 'like_count kann nicht gesetzt werden');

-- Auch der Datenbank-Trigger blockiert Änderungen (falls Rechte einmal falsch vergeben würden)
select tests.logout();
select throws_ok($$ update public.recipes set source_type = 'own'
                    where id = 'a0000000-0000-0000-0000-000000000004' $$,
  '42501', 'source_type ist unveränderlich', 'Trigger schützt source_type');

-- Kopie eines fremden Rezepts wird "importiert" und privat
select tests.login_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ insert into public.recipes (id, owner_id, title, origin_recipe_id, visibility, source_type)
                   values ('a0000000-0000-0000-0000-000000000010', '11111111-1111-1111-1111-111111111111',
                           'Bobs Rezept kopiert', 'b0000000-0000-0000-0000-000000000001', 'followers', 'own') $$,
  'sichtbares fremdes Rezept kann kopiert werden');
select results_eq($$ select source_type::text, visibility::text from public.recipes
                     where id = 'a0000000-0000-0000-0000-000000000010' $$,
  $$ values ('imported', 'private') $$, 'Kopie eines fremden Rezepts ist importiert und privat');
select throws_ok($$ update public.recipes set visibility = 'followers'
                    where id = 'a0000000-0000-0000-0000-000000000010' $$,
  '23514', null, 'Kopie eines fremden Rezepts bleibt privat');

-- Kopie eines Start-Rezepts ebenso
select lives_ok($$ insert into public.recipes (id, owner_id, title, origin_recipe_id)
                   values ('a0000000-0000-0000-0000-000000000011', '11111111-1111-1111-1111-111111111111',
                           'Zimt kopiert', '50000000-0000-0000-0000-000000000001') $$,
  'Start-Rezept kann kopiert werden');
select is((select source_type::text from public.recipes where id = 'a0000000-0000-0000-0000-000000000011'),
  'imported', 'Kopie eines Start-Rezepts gilt als importiert');

-- Eigenes Duplikat erbt die Herkunft
select lives_ok($$ insert into public.recipes (id, owner_id, title, origin_recipe_id)
                   values ('a0000000-0000-0000-0000-000000000012', '11111111-1111-1111-1111-111111111111',
                           'Import-Duplikat', 'a0000000-0000-0000-0000-000000000004') $$,
  'eigenes Rezept duplizieren');

-- Unsichtbares Rezept kopieren geht nicht
select tests.login_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ insert into public.recipes (owner_id, title, origin_recipe_id)
                    values ('33333333-3333-3333-3333-333333333333', 'Spion', 'a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'unsichtbares Rezept kann nicht kopiert werden');

select tests.logout();
select * from finish();
rollback;
