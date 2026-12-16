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
"${RUN[@]}" pg_prove -h "$WORK" -p "$PORT" -U postgres -d postgres "$WORK"/supabase/tests/database/*.test.sql
