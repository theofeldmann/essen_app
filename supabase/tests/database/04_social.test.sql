-- Folgen, Blockieren, Melden, Likes, Speichern, Sperren, Admin-Rechte.
begin;
select plan(28);
select tests.seed_world();

-- ---------- Likes ----------
select tests.login_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into public.likes (user_id, recipe_id)
                   values ('22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000002') $$,
  'sichtbares Rezept liken');
select is((select like_count from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'), 1,
  'like_count steigt');
select throws_ok($$ insert into public.likes (user_id, recipe_id)
                    values ('22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'unsichtbares Rezept kann nicht geliked werden');
select throws_ok($$ insert into public.likes (user_id, recipe_id)
                    values ('33333333-3333-3333-3333-333333333333', '50000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'kein Like im Namen anderer');
select throws_ok($$ insert into public.saves (user_id, recipe_id)
                    values ('22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'unsichtbares Rezept kann nicht gespeichert werden');
select lives_ok($$ insert into public.saves (user_id, recipe_id)
                   values ('22222222-2222-2222-2222-222222222222', '50000000-0000-0000-0000-000000000001') $$,
  'Start-Rezept speichern');

select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.likes), 0, 'Likes anderer sind nicht lesbar');
select is((select count(*)::int from public.saves), 0, 'Gespeichertes anderer ist nicht lesbar');

select tests.login_as('22222222-2222-2222-2222-222222222222');
delete from public.likes where recipe_id = 'a0000000-0000-0000-0000-000000000002';
select is((select like_count from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'), 0,
  'like_count sinkt beim Entliken');

-- ---------- Admin-Rechte ----------
select throws_ok($$ update public.profiles set is_admin = true where id = '22222222-2222-2222-2222-222222222222' $$,
  '42501', null, 'niemand macht sich selbst zum Admin');
select throws_ok($$ select is_admin from public.profiles $$, '42501', null, 'is_admin ist nicht lesbar');
select is((select is_admin from public.get_my_profile()), false, 'eigenes Profil per RPC lesbar');
update public.profiles set display_name = 'Gehackt' where id = '11111111-1111-1111-1111-111111111111';
select tests.logout();
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Alice', 'fremdes Profil ist nicht änderbar');

-- ---------- Melden ----------
select tests.login_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.reports (reporter_id, recipe_id, reason, status)
                    values ('22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000002',
                            'spam', 'resolved') $$,
  '42501', null, 'Meldung kann nicht als erledigt angelegt werden');
select throws_ok($$ insert into public.reports (reporter_id, recipe_id, reason)
                    values ('22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000001', 'spam') $$,
  '42501', null, 'unsichtbares Rezept kann nicht gemeldet werden');
select lives_ok($$ insert into public.reports (reporter_id, recipe_id, reason)
                   values ('22222222-2222-2222-2222-222222222222', 'a0000000-0000-0000-0000-000000000002', 'offensive') $$,
  'sichtbares Rezept melden');
select is((select count(*)::int from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'), 0,
  'gemeldetes Rezept verschwindet sofort für den Meldenden');
select tests.login_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.reports), 0, 'Gemeldete sehen die Meldung nicht');
select is((select count(*)::int from public.recipes where id = 'a0000000-0000-0000-0000-000000000002'), 1,
  'Besitzerin sieht ihr Rezept weiterhin');

-- Admin sieht Meldungen
select tests.logout();
update public.profiles set is_admin = true where id = '33333333-3333-3333-3333-333333333333';
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.reports), 1, 'Admin sieht Meldungen');
select is((select count(*)::int from public.recipes where id = 'a0000000-0000-0000-0000-000000000001'), 0,
  'Admin sieht keine privaten Rezepte');

-- ---------- Blockieren ----------
select tests.login_as('11111111-1111-1111-1111-111111111111');
insert into public.blocks (blocker_id, blocked_id)
values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
select tests.logout();
select is((select count(*)::int from public.follows
           where '22222222-2222-2222-2222-222222222222' in (follower_id, followee_id)), 0,
  'Blockieren beendet das Folgen in beide Richtungen');
-- Selbst wenn ein Folgen danach noch bestünde, bleibt alles verborgen:
insert into public.follows (follower_id, followee_id)
values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111');
delete from public.reports;
select tests.login_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.recipes where owner_id = '11111111-1111-1111-1111-111111111111'), 0,
  'Blockierte sehen keine Rezepte');
select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 0,
  'Blockierte sehen das Profil nicht');
select tests.logout();
delete from public.follows where follower_id = '22222222-2222-2222-2222-222222222222';
select tests.login_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ insert into public.follows (follower_id, followee_id)
                    values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'wer blockiert wurde, kann nicht wieder folgen');

-- ---------- Gesperrte Nutzer ----------
select tests.logout();
update public.profiles set is_admin = false where id = '33333333-3333-3333-3333-333333333333';
update public.profiles set banned_at = now() where id = '44444444-4444-4444-4444-444444444444';
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.recipes where owner_id = '44444444-4444-4444-4444-444444444444'), 0,
  'Rezepte gesperrter Nutzer sind verborgen');
select tests.login_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ insert into public.recipes (owner_id, title)
                    values ('44444444-4444-4444-4444-444444444444', 'Trotzdem') $$,
  '42501', null, 'Gesperrte können nichts posten');
select tests.logout();
update public.profiles set is_admin = true where id = '33333333-3333-3333-3333-333333333333';
select tests.login_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.recipes where owner_id = '44444444-4444-4444-4444-444444444444'), 1,
  'Admin sieht Rezepte gesperrter Nutzer zur Moderation');

select tests.logout();
select * from finish();
rollback;
