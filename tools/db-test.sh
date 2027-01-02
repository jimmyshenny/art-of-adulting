#!/bin/bash
# 在本機的測試資料庫跑完所有 phase（每份新的都跑兩次，確認可以重複執行），再跑安全測試。
# 用法：bash tools/db-test.sh
# 只會動到本機暫存的資料庫，不會連到正式的 Supabase。
set -u
BIN=${PG_BIN:-/usr/lib/postgresql/16/bin}
DATA=${PG_DATA:-/tmp/pgdata}
PORT=${PG_PORT:-54329}   # security_tests.py 也用這個埠號
DB=aoa_test
cd "$(dirname "$0")/../supabase" || exit 1
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "cd /tmp && $*"; else (cd /tmp && eval "$*"); fi; }

if [ ! -f "$DATA/PG_VERSION" ]; then
  mkdir -p "$DATA"; [ "$(id -u)" = 0 ] && chown postgres "$DATA"; chmod 700 "$DATA"
  as_pg "$BIN/initdb -D $DATA -U postgres --auth=trust -E UTF8 --locale=C.UTF-8" >/dev/null || exit 1
fi
psql -h /tmp -p "$PORT" -U postgres -qAtc 'select 1' >/dev/null 2>&1 || as_pg "$BIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' -l /tmp/pg.log -w start" >/dev/null || exit 1

P="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -qAt"
$P -d postgres -c "drop database if exists $DB" -c "create database $DB" 2>/dev/null
# 本機沒有 pg_net，改用 push_shim.sql 裡的假的
NOPGNET=$(mktemp /tmp/phase10.XXXX.sql); grep -v 'create extension if not exists pg_net' phase10_push.sql > "$NOPGNET"
run() { $P -d $DB -f "$1" >/dev/null 2>/tmp/e.log || { echo "✗ $2"; tail -3 /tmp/e.log; exit 1; }; }

run tests/supabase_shim.sql shim; run tests/push_shim.sql shim
# 順序：1、2a、2b、…4、4b…（先看數字，再看英文字母）
for f in $(ls phase*.sql | sed -E 's/^phase([0-9]+)([a-z]?)_?(.*)$/\1 _\2 &/' | sort -k1,1n -k2,2 | awk '{print $3}'); do
  n=$(echo "$f" | sed -E 's/^phase([0-9]+).*/\1/'); src=$f; [ "$f" = phase10_push.sql ] && src=$NOPGNET
  run "$src" "$f"
  [ "$n" -ge 16 ] && run "$src" "$f（第二次）"
done
rm -f "$NOPGNET"
python3 tests/security_tests.py $DB | grep -E 'FAIL|PASS$' | grep -vE '^PASS ' | tail -40
