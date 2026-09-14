#!/usr/bin/env bash

# Reproduce the device archive portions of .github/workflows/release-ios.yml on macOS.
# This intentionally does not validate or upload the resulting IPA to App Store Connect.

set -euo pipefail

usage() {
  cat <<'USAGE'
usage:
  scripts/ios-release/build-local-archive.sh --unsigned --version <version> --build-number <number> [--output-dir <path>]
  scripts/ios-release/build-local-archive.sh --signed --version <version> --build-number <number> --team-id <team-id> --certificate <distribution.p12> --profile <profile.mobileprovision> [--output-dir <path>]

For --signed, set IOS_SIGNING_CERTIFICATE_PASSWORD in the environment. The
certificate and profile are installed only for this script's lifetime.
USAGE
}

mode=''
version=''
build_number=''
team_id=''
certificate=''
profile=''
output_dir=''

while [ "$#" -gt 0 ]; do
  case "$1" in
    --unsigned) mode='unsigned' ;;
    --signed) mode='signed' ;;
    --version) version=${2:?missing value for --version}; shift ;;
    --build-number) build_number=${2:?missing value for --build-number}; shift ;;
    --team-id) team_id=${2:?missing value for --team-id}; shift ;;
    --certificate) certificate=${2:?missing value for --certificate}; shift ;;
    --profile) profile=${2:?missing value for --profile}; shift ;;
    --output-dir) output_dir=${2:?missing value for --output-dir}; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if [ -z "$mode" ] || [ -z "$version" ] || [ -z "$build_number" ]; then
  usage >&2
  exit 2
fi

if [ "$mode" = signed ]; then
  : "${IOS_SIGNING_CERTIFICATE_PASSWORD:?Set IOS_SIGNING_CERTIFICATE_PASSWORD for --signed}"
  [ -n "$team_id" ] && [ -f "$certificate" ] && [ -f "$profile" ] || {
    echo '--signed requires --team-id, --certificate, and --profile.' >&2
    exit 2
  }
fi

command -v xcodebuild >/dev/null || { echo 'Xcode is required.' >&2; exit 1; }
command -v security >/dev/null || { echo 'macOS security tooling is required.' >&2; exit 1; }

if [ -z "$output_dir" ]; then
  output_dir="$(mktemp -d "${TMPDIR:-/tmp}/calorie-tracker-ios.XXXXXX")"
else
  mkdir -p "$output_dir"
  output_dir="$(cd "$output_dir" && pwd)"
fi

keychain=''
profile_path=''
installed_profile=false
previous_keychains=()

cleanup() {
  if [ "$installed_profile" = true ]; then rm -f "$profile_path"; fi
  if [ -n "$keychain" ]; then
    security delete-keychain "$keychain" >/dev/null 2>&1 || true
    if [ "${#previous_keychains[@]}" -gt 0 ]; then
      security list-keychains -d user -s "${previous_keychains[@]}" >/dev/null 2>&1 || true
    fi
  fi
}
trap cleanup EXIT

echo "Output directory: $output_dir"
npm ci --include=dev
npx expo prebuild --platform ios --clean
bash scripts/manageIosBundleVersion.sh stamp ios/CalorieTracker/Info.plist "$version" "$build_number"

workspace="$(find ios -maxdepth 1 -name '*.xcworkspace' -print -quit)"
test -n "$workspace" || { echo 'No iOS workspace was generated.' >&2; exit 1; }

verify_archive_version() {
  local app
  app="$(find "$output_dir/CalorieTracker.xcarchive/Products/Applications" -maxdepth 1 -name '*.app' -print -quit)"
  test -n "$app" || { echo 'The archive does not contain an iOS application.' >&2; exit 1; }
  bash scripts/manageIosBundleVersion.sh verify "$app/Info.plist" "$version" "$build_number"
}

if [ "$mode" = unsigned ]; then
  bash scripts/runXcodebuildQuiet.sh "$output_dir/xcodebuild-archive.log" \
    -workspace "$workspace" -scheme CalorieTracker -configuration Release \
    -sdk iphoneos -destination 'generic/platform=iOS' \
    -archivePath "$output_dir/CalorieTracker.xcarchive" clean archive \
    CODE_SIGNING_ALLOWED=NO MARKETING_VERSION="$version" \
    CURRENT_PROJECT_VERSION="$build_number"
  verify_archive_version
  echo "Unsigned archive: $output_dir/CalorieTracker.xcarchive"
  exit 0
fi

while IFS= read -r listed_keychain; do
  listed_keychain=${listed_keychain#\"}
  listed_keychain=${listed_keychain%\"}
  previous_keychains+=("$listed_keychain")
done < <(security list-keychains -d user)

keychain="$output_dir/release.keychain-db"
security create-keychain -p "$build_number" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security unlock-keychain -p "$build_number" "$keychain"
security import "$certificate" -k "$keychain" -P "$IOS_SIGNING_CERTIFICATE_PASSWORD" \
  -T /usr/bin/codesign -T /usr/bin/security
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$build_number" "$keychain"
security list-keychains -d user -s "$keychain" "${previous_keychains[@]}"

profile_plist="$output_dir/profile.plist"
security cms -D -i "$profile" > "$profile_plist"
profile_uuid="$(/usr/libexec/PlistBuddy -c 'Print UUID' "$profile_plist")"
profile_name="$(/usr/libexec/PlistBuddy -c 'Print Name' "$profile_plist")"
profile_dir="$HOME/Library/MobileDevice/Provisioning Profiles"
profile_path="$profile_dir/$profile_uuid.mobileprovision"
mkdir -p "$profile_dir"
if [ ! -e "$profile_path" ]; then
  cp "$profile" "$profile_path"
  installed_profile=true
fi

bash scripts/runXcodebuildQuiet.sh "$output_dir/xcodebuild-archive.log" \
  -workspace "$workspace" -scheme CalorieTracker -configuration Release \
  -sdk iphoneos -destination 'generic/platform=iOS' \
  -archivePath "$output_dir/CalorieTracker.xcarchive" clean archive \
  DEVELOPMENT_TEAM="$team_id" CODE_SIGN_STYLE=Manual \
  PROVISIONING_PROFILE_SPECIFIER="$profile_name" \
  CODE_SIGN_IDENTITY='Apple Distribution' MARKETING_VERSION="$version" \
  CURRENT_PROJECT_VERSION="$build_number"

verify_archive_version

export_options="$output_dir/ExportOptions.plist"
cat > "$export_options" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>signingStyle</key><string>manual</string>
  <key>teamID</key><string>$team_id</string>
  <key>provisioningProfiles</key><dict>
    <key>com.github.everlastingcrown.calorietracker</key><string>$profile_name</string>
  </dict>
  <key>uploadSymbols</key><true/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$output_dir/CalorieTracker.xcarchive" \
  -exportPath "$output_dir/export" -exportOptionsPlist "$export_options"

echo "Signed archive: $output_dir/CalorieTracker.xcarchive"
echo "Signed IPA: $(find "$output_dir/export" -maxdepth 1 -name '*.ipa' -print -quit)"
