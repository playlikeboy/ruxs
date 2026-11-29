#!/usr/bin/env bash
# Starts (once) a QA dev server on :3100 against the throwaway QA database.
# Idempotent: if the server already answers on the port, it exits 0.
#
#   scripts/qa/dev.sh          # start or reuse, wait until ready
#   scripts/qa/dev.sh stop     # stop the server this script started
#
# getDb() (src/db/index.ts) reads the Cloudflare HYPERDRIVE binding first and
# DATABASE_URL second. In `next dev`, initOpenNextCloudflareForDev() builds the
# HYPERDRIVE binding from CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE,
# so BOTH are pointed at the QA DB here. Process env wins over .env in Next and
# wrangler, and the other .env values (Hexclave keys etc.) still load from .env.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
QA_DIR="$ROOT/.qa"
PORT="${QA_PORT:-3100}"
QA_DB="${QA_DATABASE_URL:-postgres://postgres:postgres@localhost:55440/postgres}"
PID_FILE="$QA_DIR/dev.pid"
LOG="$QA_DIR/dev.log"
mkdir -p "$QA_DIR"

ready() { curl -s -o /dev/null --max-time 5 "http://localhost:$PORT/" ; }

if [[ "${1:-}" == "stop" ]]; then
  if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
    # next dev forks workers; stop the whole process group.
    kill -- "-$(cat "$PID_FILE")" 2>/dev/null || kill "$(cat "$PID_FILE")"
    echo "stopped QA dev server"
  fi
  rm -f "$PID_FILE"
  exit 0
fi

case "$QA_DB" in
  *@localhost:*|*@127.0.0.1:*) ;;
  *) echo "Refusing: QA_DATABASE_URL must point at a local database" >&2; exit 1 ;;
esac

if ready; then
  echo "QA dev server already running on http://localhost:$PORT"
  exit 0
fi

cd "$ROOT"
export DATABASE_URL="$QA_DB"
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="$QA_DB"
export NEXT_PUBLIC_APP_URL="http://localhost:$PORT"
export APP_URL="http://localhost:$PORT"
export NEXT_TELEMETRY_DISABLED=1

: > "$LOG"
setsid nohup node_modules/.bin/next dev --webpack -p "$PORT" >>"$LOG" 2>&1 < /dev/null &
echo $! > "$PID_FILE"
echo "starting QA dev server (pid $(cat "$PID_FILE")), log: $LOG"

for _ in $(seq 1 180); do
  if ! kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
    echo "QA dev server exited; last log lines:" >&2
    tail -n 30 "$LOG" >&2
    exit 1
  fi
  if grep -q "Ready in" "$LOG" && ready; then
    # Warm the app shell so the first screenshot does not time out on compile.
    curl -s -o /dev/null --max-time 180 "http://localhost:$PORT/app" || true
    echo "QA dev server ready on http://localhost:$PORT"
    exit 0
  fi
  sleep 1
done
echo "QA dev server did not become ready in 180s; see $LOG" >&2
exit 1
