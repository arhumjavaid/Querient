#!/usr/bin/env bash
# Applies the migrations to a throwaway Postgres 16 + pgvector with Supabase stubbed, then runs the RLS checks.
# Usage: supabase/tests/run.sh   (needs Docker)
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="shopify-chat-pgtest-$$"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=test -v "$PWD:/sb:ro" pgvector/pgvector:pg16 >/dev/null
# TCP only comes up after the image's init restart, so wait on it rather than the socket.
for _ in $(seq 60); do docker exec "$NAME" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep 1; done
psql() { docker exec "$NAME" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
psql -f /sb/tests/supabase_stub.sql
for f in migrations/*.sql; do echo "== applying $f"; psql -f "/sb/$f"; done
psql -o /dev/null -f /sb/tests/dashboard_tabs_rls.sql 2>&1 | sed "s/^psql:[^ ]* NOTICE:  //"
psql -o /dev/null -f /sb/tests/tickets_rls.sql 2>&1 | sed "s/^psql:[^ ]* NOTICE:  //"
echo "ALL CHECKS PASSED"
