-- Tageszähler für den Rezept-Scan (Edge Function "scan-recipe").
-- Eigenständig: läuft auch in einem leeren Projekt ohne die übrigen Migrationen.
-- Gespeichert wird nur eine Zahl pro Tag, keine Fotos, Texte oder Zugangscodes.

create schema if not exists private;
revoke all on schema private from public;

create table private.scan_usage (
  day   date primary key,
  scans integer not null check (scans > 0)
);
alter table private.scan_usage enable row level security;
revoke all on private.scan_usage from public, anon, authenticated;

-- Bucht einen Scan, solange das Tageslimit nicht erreicht ist (true = darf scannen).
-- Ein einziges Upsert: gleichzeitige Anfragen warten auf die Zeile und überlisten das Limit nicht.
create function public.reserve_scan(daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if daily_limit is null or daily_limit < 1 then
    return false;
  end if;

  insert into private.scan_usage as u (day, scans)
  values (today, 1)
  on conflict (day) do update set scans = u.scans + 1
    where u.scans < daily_limit;
  if not found then
    return false;
  end if;

  delete from private.scan_usage where day < today - 90;
  return true;
end;
$$;

revoke all on function public.reserve_scan(integer) from public, anon, authenticated;
grant execute on function public.reserve_scan(integer) to service_role;
