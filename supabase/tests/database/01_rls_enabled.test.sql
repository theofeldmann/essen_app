-- Jede Tabelle hat RLS, und anonyme Nutzer haben keinen Zugriff auf Social-Daten.
begin;
select plan(15);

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

-- Schutz gegen versehentlich vergebene Rechte (z. B. durch Supabase-Standardrechte bei neuen Tabellen)
select results_eq(
  $$ select table_name::text collate "default", privilege_type::text collate "default" from information_schema.table_privileges
     where grantee = 'anon' and table_schema = 'public' order by 1, 2 $$,
  $$ values ('ingredients', 'SELECT'), ('recipes', 'SELECT'), ('step_ingredients', 'SELECT'), ('steps', 'SELECT') $$,
  'anon hat nur Leserechte auf Rezepte, Zutaten und Schritte');
select results_eq(
  $$ select table_name::text collate "default", string_agg(privilege_type::text collate "default", ',' order by privilege_type) from information_schema.table_privileges
     where grantee = 'authenticated' and table_schema = 'public' group by 1 order by 1 $$,
  $$ values ('blocks', 'DELETE,INSERT,SELECT'), ('follows', 'DELETE,INSERT,SELECT'),
            ('ingredients', 'DELETE,INSERT,SELECT,UPDATE'), ('likes', 'DELETE,INSERT,SELECT'),
            ('recipes', 'DELETE,SELECT'), ('reports', 'INSERT,SELECT'), ('saves', 'DELETE,INSERT,SELECT'),
            ('step_ingredients', 'DELETE,INSERT,SELECT,UPDATE'), ('steps', 'DELETE,INSERT,SELECT,UPDATE') $$,
  'authenticated hat nur die vorgesehenen Tabellenrechte (Rest pro Spalte)');
select results_eq(
  $$ select p.proname::text collate "default" from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
       and (has_function_privilege('anon', p.oid, 'execute')
            or has_function_privilege('authenticated', p.oid, 'execute'))
     order by 1 $$,
  $$ values ('get_my_profile') $$,
  'über die API ist nur get_my_profile aufrufbar');

select * from finish();
rollback;
