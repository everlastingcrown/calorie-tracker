#!/usr/bin/env bash

set -euo pipefail

log_path=${1:-}
if [ -z "$log_path" ] || [ ! -s "$log_path" ]; then
  exit 0
fi

summary_path=${GITHUB_STEP_SUMMARY:?GITHUB_STEP_SUMMARY must be set}
error_match=$(grep -n -m 1 -E '(^|[[:space:]])error:' "$log_path" || true)
failure_match=$(grep -n -m 1 -E 'SwiftCompile.*\(in target|The following build commands failed:|\*\* (BUILD|ARCHIVE) FAILED \*\*' "$log_path" || true)
error_text=${error_match#*:}

target=$(printf '%s\n' "$failure_match" | sed -n "s/.*(in target '\([^']*\)'.*/\1/p")
if [ -z "$target" ] && [ -n "$error_match" ]; then
  source_path=${error_text%%:[0-9]*}
  target=${source_path##*/}
fi
target=${target:-unknown}

{
  echo '### Xcode archive failure'
  echo
  echo "- Failing target or source: \`$target\`"
  if [ -n "$error_match" ]; then
    echo "- First compiler error: \`$error_text\`"
  else
    echo '- No compiler `error:` line was captured; inspect the failure context below.'
  fi
  echo
  echo '<details><summary>Failure context</summary>'
  echo
} >> "$summary_path"

match=${error_match:-$failure_match}
if [ -n "$match" ]; then
  line_number=${match%%:*}
  start=$((line_number > 4 ? line_number - 4 : 1))
  end=$((line_number + 6))
  sed -n "${start},${end}p" "$log_path" | sed 's/^/    /' >> "$summary_path"
else
  tail -n 20 "$log_path" | sed 's/^/    /' >> "$summary_path"
fi

{
  echo
  echo '</details>'
} >> "$summary_path"
