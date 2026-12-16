#!/usr/bin/env bash
# Führt die Datenbank-Tests (pgTAP) gegen ein frisches, temporäres Postgres aus.
# Voraussetzungen: Postgres 15+ mit pgTAP und pg_prove (Debian/Ubuntu: postgresql-16-pgtap).
# Es wird nichts an einem echten Supabase-Projekt verändert.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${TEST_DB_PORT:-54329}"

BIN="$(pg_config --bindir 2>/dev/null || true)"
if [[ -z "$BIN" || ! -x "$BIN/initdb" ]]; then
  BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -n1)"
fi
[[ -x "$BIN/initdb" ]] || { echo "initdb nicht gefunden – ist Postgres installiert?" >&2; exit 1; }
command -v pg_prove >/dev/null || { echo "pg_prove nicht gefunden (Paket postgresql-XX-pgtap)" >&2; exit 1; }

WORK="$(mktemp -d)"
# initdb darf nicht als root laufen: dann als Nutzer postgres
if [[ "$(id -u)" == "0" ]]; then
  RUN=(runuser -u postgres --)
  chown -R postgres "$WORK"
else
  RUN=()
fi

cleanup() {
  "${RUN[@]}" "$BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

cp -r "$ROOT/supabase" "$WORK/supabase"
[[ "$(id -u)" == "0" ]] && chown -R postgres "$WORK/supabase"

"${RUN[@]}" "$BIN/initdb" -D "$WORK/data" -U postgres --auth=trust -E UTF8 >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/pg.log" -w start >/dev/null

PSQL=("${RUN[@]}" psql -X -q -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1)

echo "▸ Supabase-Nachbildung + Migrationen anwenden"
"${PSQL[@]}" -f "$WORK/supabase/tests/local/00_supabase_stub.sql"
for f in "$WORK"/supabase/migrations/*.sql; do
  echo "  $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
"${PSQL[@]}" -f "$WORK/supabase/tests/local/01_test_helpers.sql"

echo "▸ pgTAP-Tests"
"${RUN[@]}" pg_prove -h "$WORK" -p "$PORT" -U postgres -d postgres "$WORK"/supabase/tests/database/*.test.sql || exit 1

echo "▸ Gleichzeitigkeit: zwei Sitzungen parallel am Limit"
P=77777777-7777-7777-7777-777777777777
"${PSQL[@]}" -o /dev/null -c "
  select tests.create_user('$P', 'Paula');
  select tests.create_user('88888888-8888-8888-8888-888888888888', 'Ziel A');
  select tests.create_user('99999999-9999-9999-9999-999999999999', 'Ziel B');
  insert into private.upload_log (owner_id) select '$P' from generate_series(1, 49);
  insert into public.recipes (id, owner_id, title)
    select ('f0000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, '88888888-8888-8888-8888-888888888888', 'R' || g
    from generate_series(1, 19) g;
  insert into public.reports (reporter_id, recipe_id, reason)
    select '$P', ('f0000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'spam' from generate_series(1, 19) g;"

race() { "${PSQL[@]}" -c "begin; $1; select pg_sleep($2); commit;" >/dev/null 2>&1 || true; }
AS_PAULA="select set_config('request.jwt.claims', '{\"sub\":\"$P\"}', true); set local role authenticated"

race "insert into storage.objects (bucket_id, name, owner_id, version) values ('images', '$P/a.jpg', '$P', 'v')" 1 &
sleep 0.3
race "insert into storage.objects (bucket_id, name, owner_id, version) values ('images', '$P/b.jpg', '$P', 'v')" 0 &
wait
race "$AS_PAULA; insert into public.reports (reporter_id, reported_user_id, reason) values ('$P', '88888888-8888-8888-8888-888888888888', 'spam')" 1 &
sleep 0.3
race "$AS_PAULA; insert into public.reports (reporter_id, reported_user_id, reason) values ('$P', '99999999-9999-9999-9999-999999999999', 'spam')" 0 &
wait

UPLOADS=$("${PSQL[@]}" -tA -c "select count(*) from storage.objects where owner_id = '$P'")
REPORTS=$("${PSQL[@]}" -tA -c "select count(*) from public.reports where reporter_id = '$P'")
FAIL=0
[[ "$UPLOADS" == "1" ]] && echo "ok – gleichzeitige Uploads: genau einer passt noch unter das Limit" \
  || { echo "FEHLER – gleichzeitige Uploads überschreiten das Limit ($UPLOADS statt 1)"; FAIL=1; }
[[ "$REPORTS" == "20" ]] && echo "ok – gleichzeitige Meldungen: genau eine passt noch unter das Limit" \
  || { echo "FEHLER – gleichzeitige Meldungen überschreiten das Limit ($REPORTS statt 20)"; FAIL=1; }
exit $FAIL
