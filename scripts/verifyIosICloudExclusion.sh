#!/usr/bin/env bash
set -euo pipefail

app_path="${1:-}"
generated_entitlements="${2:-}"

check_plist() {
  local label="$1"
  local plist="$2"
  local key
  for key in \
    com.apple.developer.icloud-container-identifiers \
    com.apple.developer.ubiquity-container-identifiers \
    com.apple.developer.icloud-services \
    com.apple.developer.ubiquity-kvstore-identifier; do
    if /usr/libexec/PlistBuddy -c "Print :$key" "$plist" >/dev/null 2>&1; then
      echo "::error::$label contains prohibited iCloud entitlement: $key"
      exit 1
    fi
  done
}

if [ -n "$generated_entitlements" ]; then
  test -f "$generated_entitlements"
  check_plist 'Generated entitlements' "$generated_entitlements"
fi

if [ -z "$app_path" ]; then
  exit 0
fi

test -d "$app_path"
if /usr/libexec/PlistBuddy -c 'Print :NSUbiquitousContainers' "$app_path/Info.plist" >/dev/null 2>&1; then
  echo '::error::Built app declares prohibited NSUbiquitousContainers.'
  exit 1
fi

icloud_artifact=$(find "$app_path" -iname '*icloudbackup*' -print -quit)
if [ -n "$icloud_artifact" ]; then
  echo "::error::Built app contains former iCloud backup artifact: $icloud_artifact"
  exit 1
fi

embedded_entitlements=$(mktemp)
trap 'rm -f "$embedded_entitlements"' EXIT
if codesign -d --entitlements :- "$app_path" >"$embedded_entitlements" 2>/dev/null; then
  check_plist 'Signed app' "$embedded_entitlements"
fi
