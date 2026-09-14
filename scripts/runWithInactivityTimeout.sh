#!/usr/bin/env bash

set -euo pipefail

if [ "$#" -lt 3 ]; then
  echo "usage: $0 <inactivity-seconds> <activity-log> <command> [arguments...]" >&2
  exit 2
fi

inactivity_seconds=$1
activity_log=$2
shift 2

case "$inactivity_seconds" in
  ''|*[!0-9]*|0)
    echo "inactivity timeout must be a positive integer" >&2
    exit 2
    ;;
esac

poll_seconds=${COMMAND_WATCHDOG_POLL_SECONDS:-15}
case "$poll_seconds" in
  ''|*[!0-9]*|0)
    echo "watchdog poll interval must be a positive integer" >&2
    exit 2
    ;;
esac

mkdir -p "$(dirname "$activity_log")"
touch "$activity_log"

"$@" &
command_pid=$!
last_size=$(wc -c < "$activity_log" | tr -d ' ')
last_activity=$(date +%s)
timed_out=false

while kill -0 "$command_pid" 2>/dev/null; do
  sleep "$poll_seconds"

  current_size=$(wc -c < "$activity_log" | tr -d ' ')
  now=$(date +%s)
  if [ "$current_size" != "$last_size" ]; then
    last_size=$current_size
    last_activity=$now
  elif [ $((now - last_activity)) -ge "$inactivity_seconds" ]; then
    echo "error: command produced no new output for ${inactivity_seconds}s; terminating it" >&2
    timed_out=true
    pkill -TERM -P "$command_pid" 2>/dev/null || true
    kill -TERM "$command_pid" 2>/dev/null || true
    sleep 2
    pkill -KILL -P "$command_pid" 2>/dev/null || true
    kill -KILL "$command_pid" 2>/dev/null || true
    break
  fi
done

set +e
wait "$command_pid"
status=$?
set -e

if [ "$timed_out" = true ]; then
  exit 124
fi
exit "$status"
