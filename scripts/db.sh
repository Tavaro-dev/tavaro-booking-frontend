#!/usr/bin/env bash
# This project's own local Postgres (port 5544, data in .postgres/). Local development only: it has no password
# and listens on this computer alone.   npm run db   |   npm run db stop
set -euo pipefail
cd "$(dirname "$0")/.."
for v in 18 17; do [ -d "/opt/homebrew/opt/postgresql@$v/bin" ] && PATH="/opt/homebrew/opt/postgresql@$v/bin:$PATH" && break; done
command -v pg_ctl >/dev/null || { echo "Postgres is not installed (brew install postgresql@18)"; exit 1; }
export LC_ALL=en_US.UTF-8 # macOS: Postgres refuses to start without a locale
data="$PWD/.postgres"
if [ "${1:-start}" = stop ]; then pg_ctl -D "$data" stop; exit; fi

[ -d "$data" ] || initdb -D "$data" -U tavaro --auth=trust -E UTF8 >/dev/null
pg_ctl -D "$data" status >/dev/null || pg_ctl -D "$data" -w -l "$data/server.log" \
  -o "-p 5544 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null
for db in tavaro_booking tavaro_booking_test; do
  psql -h 127.0.0.1 -p 5544 -U tavaro -d postgres -tAc "select 1 from pg_database where datname='$db'" | grep -q 1 ||
    createdb -h 127.0.0.1 -p 5544 -U tavaro "$db"
  DATABASE_URL="postgres://tavaro@127.0.0.1:5544/$db" npm run --silent migrate -w @tavaro/core
done
DATABASE_URL="postgres://tavaro@127.0.0.1:5544/tavaro_booking" npm run --silent seed -w @tavaro/core
echo "Database ready on 127.0.0.1:5544"
