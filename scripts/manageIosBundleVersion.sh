#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 4 ]; then
  echo "Usage: $0 <stamp|verify> <Info.plist> <version> <build-number>" >&2
  exit 2
fi

action="$1"
plist_path="$2"
expected_version="$3"
expected_build_number="$4"
plist_buddy="${IOS_PLIST_BUDDY:-/usr/libexec/PlistBuddy}"

if [[ ! "$expected_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "::error::Invalid iOS release version: $expected_version"
  exit 1
fi

if [[ ! "$expected_build_number" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]]; then
  echo "::error::Invalid iOS build number: $expected_build_number"
  exit 1
fi

test -f "$plist_path"
test -x "$plist_buddy"

if [ "$action" = stamp ]; then
  "$plist_buddy" -c "Set :CFBundleShortVersionString $expected_version" "$plist_path"
  "$plist_buddy" -c "Set :CFBundleVersion $expected_build_number" "$plist_path"
elif [ "$action" != verify ]; then
  echo "::error::Unknown iOS bundle version action: $action"
  exit 1
fi

actual_version=$("$plist_buddy" -c 'Print :CFBundleShortVersionString' "$plist_path")
actual_build_number=$("$plist_buddy" -c 'Print :CFBundleVersion' "$plist_path")

if [ "$actual_version" != "$expected_version" ]; then
  echo "::error::Expected CFBundleShortVersionString $expected_version, found $actual_version in $plist_path"
  exit 1
fi

if [ "$actual_build_number" != "$expected_build_number" ]; then
  echo "::error::Expected CFBundleVersion $expected_build_number, found $actual_build_number in $plist_path"
  exit 1
fi

echo "Verified iOS bundle version $actual_version ($actual_build_number) in $plist_path"
