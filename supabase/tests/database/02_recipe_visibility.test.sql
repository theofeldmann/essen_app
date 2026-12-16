-- Wer sieht welches Rezept, wer darf was schreiben.
begin;
select plan(20);
select tests.seed_world();

-- anonym: nur das Start-Rezept
select tests.login_anon();
select results_eq($$ select id from public.recipes order by id $$,
  $$ values ('50000000-0000-0000-0000-000000000001'::uuid) $$, 'anon sieht nur Start-Rezepte');
select is((select count(*)::int from public.ingredients), 1, 'anon sieht nur Zutaten von Start-Rezepten');
select is((select count(*)::int from public.steps), 1, 'anon sieht nur Schritte von Start-Rezepten');
select throws_ok($$ insert into public.recipes (title) values ('x') $$, '42501', null, 'anon kann nichts anlegen');

-- bob folgt alice: Start-Rezept + alice Follower + eigenes
select tests.login_as('22222222-2222-2222-2222-222222222222');
select results_eq($$ select id from public.recipes order by id $$,
  $$ values ('50000000-0000-0000-0000-000000000001'::uuid), ('a0000000-0000-0000-0000-000000000002'::uuid),
            ('b0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Follower sieht Follower-Rezepte, aber nichts Privates');
select is((select count(*)::int from public.steps where recipe_id = 'a0000000-0000-0000-0000-000000000001'),
  0, 'Follower sieht keine Schritte privater Rezepte');
select is((select count(*)::int from public.step_ingredients), 1, 'Follower sieht Zuordnungen sichtbarer Rezepte');

-- carol folgt alice nicht
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.recipes where owner_id = '11111111-1111-1111-1111-111111111111'),
  0, 'Fremde sehen keine Follower-Rezepte');

-- fremde Rezepte ändern/löschen geht nicht
update public.recipes set title = 'gehackt' where id = 'a0000000-0000-0000-0000-000000000002';
delete from public.recipes where id = 'a0000000-0000-0000-0000-000000000002';
select tests.login_as('22222222-2222-2222-2222-222222222222');
update public.recipes set title = 'gehackt' where id = 'a0000000-0000-0000-0000-000000000002';
delete from public.recipes where id = 'a0000000-0000-0000-0000-000000000002';
delete from public.ingredients where recipe_id = 'a0000000-0000-0000-0000-000000000002';
select tests.logout();
select is((select title from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'),
  'Alice Follower', 'Fremde (auch Follower) können ein Rezept nicht ändern oder löschen');
select is((select count(*)::int from public.ingredients where recipe_id = 'a0000000-0000-0000-0000-000000000002'),
  1, 'Fremde können keine Zutaten löschen');

-- fremde Zutaten/Schritte schreiben geht nicht
select tests.login_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.ingredients (recipe_id, position, name)
                    values ('a0000000-0000-0000-0000-000000000002', 5, 'Gift') $$,
  '42501', null, 'keine Zutaten in fremde Rezepte');
select throws_ok($$ insert into public.steps (recipe_id, position, body)
                    values ('a0000000-0000-0000-0000-000000000002', 5, 'Böse') $$,
  '42501', null, 'keine Schritte in fremde Rezepte');

-- im Namen anderer anlegen geht nicht
select throws_ok($$ insert into public.recipes (owner_id, title)
                    values ('11111111-1111-1111-1111-111111111111', 'Fake') $$,
  '42501', null, 'kein Rezept im Namen anderer');

-- öffentlich und Start-Rezepte sind Nutzern verboten
select throws_ok($$ insert into public.recipes (owner_id, title, visibility)
                    values ('22222222-2222-2222-2222-222222222222', 'Öffentlich', 'public') $$,
  '23514', null, 'Nutzer können nichts öffentlich machen');
select throws_ok($$ insert into public.recipes (owner_id, title, source_type)
                    values ('22222222-2222-2222-2222-222222222222', 'Seed', 'seed') $$,
  '42501', null, 'Nutzer können keine Start-Rezepte anlegen');
select throws_ok($$ update public.recipes set visibility = 'public'
                    where id = 'b0000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'eigenes Rezept lässt sich nicht öffentlich schalten');

-- eigenes Rezept: anlegen, ändern, löschen klappt
select lives_ok($$ insert into public.recipes (id, owner_id, title)
                   values ('b0000000-0000-0000-0000-000000000009', '22222222-2222-2222-2222-222222222222', 'Neu') $$,
  'eigenes Rezept anlegen');
select lives_ok($$ insert into public.ingredients (recipe_id, position, name)
                   values ('b0000000-0000-0000-0000-000000000009', 0, 'Mehl') $$,
  'Zutat ins eigene Rezept');
select tests.logout();
select is((select visibility::text from public.recipes where id = 'b0000000-0000-0000-0000-000000000009'),
  'private', 'neue Rezepte sind standardmäßig privat');

-- Nutzer ohne akzeptierte Nutzungsbedingungen darf nichts anlegen
select tests.login_as('55555555-5555-5555-5555-555555555555');
select throws_ok($$ insert into public.recipes (owner_id, title)
                    values ('55555555-5555-5555-5555-555555555555', 'Ohne AGB') $$,
  '42501', null, 'ohne Zustimmung zu den Nutzungsbedingungen kein Posten');

select tests.logout();
select * from finish();
rollback;
