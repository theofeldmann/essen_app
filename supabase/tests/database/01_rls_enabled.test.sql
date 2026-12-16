-- Jede Tabelle hat RLS, und anonyme Nutzer haben keinen Zugriff auf Social-Daten.
begin;
select plan(12);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity $$,
  'keine Tabelle in public ohne Row Level Security');

select ok((select relrowsecurity from pg_class where oid = 'storage.objects'::regclass),
  'storage.objects hat RLS');

select ok(not has_table_privilege('anon', 'public.profiles', 'select'), 'anon darf profiles nicht lesen');
select ok(not has_table_privilege('anon', 'public.follows', 'select'), 'anon darf follows nicht lesen');
select ok(not has_table_privilege('anon', 'public.likes', 'select'), 'anon darf likes nicht lesen');
select ok(not has_table_privilege('anon', 'public.reports', 'select'), 'anon darf reports nicht lesen');
select ok(not has_table_privilege('anon', 'public.recipes', 'insert'), 'anon darf keine Rezepte anlegen');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'is_admin', 'update'),
  'is_admin ist nicht selbst änderbar');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'is_admin', 'select'),
  'is_admin anderer ist nicht lesbar');
select ok(not has_column_privilege('authenticated', 'public.recipes', 'source_type', 'update'),
  'source_type ist nicht änderbar');
select ok(not has_column_privilege('authenticated', 'public.recipes', 'like_count', 'insert')
          and not has_column_privilege('authenticated', 'public.recipes', 'like_count', 'update'),
  'like_count ist nicht direkt schreibbar');
select ok(not has_schema_privilege('anon', 'private', 'create')
          and not has_schema_privilege('authenticated', 'private', 'create'),
  'niemand außer postgres darf im private-Schema Objekte anlegen');

select * from finish();
rollback;
