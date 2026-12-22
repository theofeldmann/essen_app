-- Tageslimit des Rezept-Scans: nur der Server darf buchen, und nie über das Limit.
begin;
select plan(10);

select ok((select relrowsecurity from pg_class where oid = 'private.scan_usage'::regclass), 'scan_usage hat RLS');
select ok(not has_table_privilege('anon', 'private.scan_usage', 'select, insert, update, delete')
          and not has_table_privilege('authenticated', 'private.scan_usage', 'select, insert, update, delete'),
  'scan_usage ist über die API nicht erreichbar');
select ok(not has_function_privilege('anon', 'public.reserve_scan(integer)', 'execute'), 'anon darf nicht buchen');
select ok(not has_function_privilege('authenticated', 'public.reserve_scan(integer)', 'execute'),
  'angemeldete Nutzer dürfen nicht buchen');

insert into private.scan_usage (day, scans) values (current_date - 200, 5);

set local role service_role;
select ok(not public.reserve_scan(0), 'Limit 0 sperrt den Scan');
select ok(not public.reserve_scan(null), 'fehlendes Limit sperrt den Scan');
select ok(public.reserve_scan(2), 'erster Scan des Tages');
select ok(public.reserve_scan(2), 'zweiter Scan des Tages');
select ok(not public.reserve_scan(2), 'dritter Scan ist über dem Limit');
reset role;

select results_eq('select scans from private.scan_usage', array[2], 'gezählt wird bis zum Limit, alte Tage sind weg');

select * from finish();
rollback;
