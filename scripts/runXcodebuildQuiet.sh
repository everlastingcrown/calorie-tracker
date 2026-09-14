#!/usr/bin/env bash

set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "usage: $0 <log-path> <xcodebuild arguments...>" >&2
  exit 2
fi

log_path=$1
shift
mkdir -p "$(dirname "$log_path")"

# -quiet keeps warnings and errors while dropping the thousands of command-detail
# lines emitted by a clean archive. Retain that diagnostic stream for the summary.
inactivity_timeout=${IOS_XCODEBUILD_INACTIVITY_TIMEOUT_SECONDS:-600}
xcodebuild_command=(
  bash scripts/runWithInactivityTimeout.sh "$inactivity_timeout" "$log_path"
  xcodebuild -quiet "$@"
)
if command -v xcbeautify >/dev/null 2>&1; then
  "${xcodebuild_command[@]}" 2>&1 | tee "$log_path" | xcbeautify
elif command -v xcpretty >/dev/null 2>&1; then
  "${xcodebuild_command[@]}" 2>&1 | tee "$log_path" | xcpretty
else
  "${xcodebuild_command[@]}" 2>&1 | tee "$log_path" | awk '
    /(^|[[:space:]])(error|warning):/ ||
    /\*\* (BUILD|ARCHIVE) (SUCCEEDED|FAILED) \*\*/ ||
    /^[[:space:]]*[\^~]+[[:space:]]*$/ { print }
  '
fi
