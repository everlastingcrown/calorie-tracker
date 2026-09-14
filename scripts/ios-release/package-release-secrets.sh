#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: package-release-secrets.sh \
  --private-key FILE --certificate FILE --profile FILE --api-key FILE \
  --team-id ID --bundle-id ID [--output-dir DIR]

Validate Apple-downloaded release material and produce the base64 files expected
by the iOS GitHub Actions workflow. Set IOS_SIGNING_CERTIFICATE_PASSWORD or enter
it when prompted. The default output directory is build/ios-release/secrets.

The certificate may be PEM or DER encoded. The provisioning profile must be the
CMS-encoded .mobileprovision downloaded from Apple, and the API key must be the
AuthKey_<key-id>.p8 private key downloaded from App Store Connect.
EOF
}

die() {
  echo "error: $*" >&2
  exit 1
}

require_file() {
  [[ -f "$2" && -s "$2" ]] || die "$1 does not exist or is empty: $2"
}

private_key=''
certificate=''
profile=''
api_key=''
team_id=''
bundle_id=''
output_dir='build/ios-release/secrets'

while [[ $# -gt 0 ]]; do
  case "$1" in
    --private-key|--certificate|--profile|--api-key|--team-id|--bundle-id|--output-dir)
      [[ $# -ge 2 ]] || die "$1 requires a value"
      case "$1" in
        --private-key) private_key="$2" ;;
        --certificate) certificate="$2" ;;
        --profile) profile="$2" ;;
        --api-key) api_key="$2" ;;
        --team-id) team_id="$2" ;;
        --bundle-id) bundle_id="$2" ;;
        --output-dir) output_dir="$2" ;;
      esac
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *) die "unknown argument: $1" ;;
  esac
done

command -v openssl >/dev/null 2>&1 || die 'openssl is required'
command -v base64 >/dev/null 2>&1 || die 'GNU base64 is required'
[[ -n "$private_key" && -n "$certificate" && -n "$profile" && -n "$api_key" ]] || {
  usage >&2
  die 'all four input files are required'
}
[[ -n "$team_id" ]] || die '--team-id is required'
[[ -n "$bundle_id" ]] || die '--bundle-id is required'
require_file 'private key' "$private_key"
require_file 'certificate' "$certificate"
require_file 'provisioning profile' "$profile"
require_file 'App Store Connect API key' "$api_key"

if [[ -z "${IOS_SIGNING_CERTIFICATE_PASSWORD:-}" ]]; then
  [[ -t 0 ]] || die 'set IOS_SIGNING_CERTIFICATE_PASSWORD when running non-interactively'
  read -r -s -p 'Password used when generating the signing private key: ' IOS_SIGNING_CERTIFICATE_PASSWORD
  echo >&2
fi
[[ -n "$IOS_SIGNING_CERTIFICATE_PASSWORD" ]] || die 'the signing password cannot be empty'
export IOS_SIGNING_CERTIFICATE_PASSWORD

umask 077
mkdir -p "$output_dir"
chmod 700 "$output_dir"
[[ -z "$(find "$output_dir" -mindepth 1 -maxdepth 1 -print -quit)" ]] || \
  die "refusing to write into non-empty directory: $output_dir"

temporary_dir=$(mktemp -d)
trap 'rm -rf "$temporary_dir"' EXIT
certificate_pem="$temporary_dir/apple-distribution.pem"
profile_plist="$temporary_dir/profile.plist"

if ! openssl x509 -in "$certificate" -out "$certificate_pem" 2>/dev/null; then
  openssl x509 -inform DER -in "$certificate" -out "$certificate_pem" 2>/dev/null || \
    die 'certificate is not a valid PEM or DER X.509 certificate'
fi

certificate_subject=$(openssl x509 -in "$certificate_pem" -noout -subject)
if [[ "$certificate_subject" != *'Apple Distribution'* && "$certificate_subject" != *'iPhone Distribution'* ]]; then
  die "certificate is not an Apple Distribution certificate: $certificate_subject"
fi

openssl pkey \
  -in "$private_key" \
  -passin env:IOS_SIGNING_CERTIFICATE_PASSWORD \
  -pubout \
  -out "$temporary_dir/private-public.pem" 2>/dev/null || \
  die 'cannot decrypt the private key with IOS_SIGNING_CERTIFICATE_PASSWORD'
openssl x509 -in "$certificate_pem" -pubkey -noout > "$temporary_dir/certificate-public.pem"
cmp -s "$temporary_dir/private-public.pem" "$temporary_dir/certificate-public.pem" || \
  die 'certificate does not match the generated private key'

openssl cms \
  -verify \
  -verify_retcode \
  -inform DER \
  -in "$profile" \
  -noverify \
  -out "$profile_plist" >/dev/null 2>&1 || \
  die 'provisioning profile is not a valid signed CMS document'
grep -Fq "$team_id" "$profile_plist" || die "provisioning profile does not contain team ID $team_id"
grep -Fq "$team_id.$bundle_id" "$profile_plist" || \
  die "provisioning profile does not authorize $bundle_id for team $team_id"

openssl pkey -in "$api_key" -noout >/dev/null 2>&1 || \
  die 'App Store Connect API key is not a valid unencrypted private key'

p12="$temporary_dir/apple-distribution.p12"
# OpenSSL 3 defaults to a SHA-256 MAC and PBES2/AES encryption. Apple's Security
# framework can reject that otherwise-valid PKCS#12 encoding with
# errSecPkcs12VerifyFailure. Use OpenSSL's interoperability format because this
# bundle is consumed by `security import` on the macOS release runner.
openssl pkcs12 \
  -export \
  -legacy \
  -inkey "$private_key" \
  -passin env:IOS_SIGNING_CERTIFICATE_PASSWORD \
  -in "$certificate_pem" \
  -name 'Apple Distribution' \
  -passout env:IOS_SIGNING_CERTIFICATE_PASSWORD \
  -out "$p12"
openssl pkcs12 \
  -legacy \
  -in "$p12" \
  -passin env:IOS_SIGNING_CERTIFICATE_PASSWORD \
  -noout >/dev/null

base64 -w 0 "$p12" > "$output_dir/IOS_SIGNING_CERTIFICATE_BASE64.txt"
base64 -w 0 "$profile" > "$output_dir/IOS_PROVISIONING_PROFILE_BASE64.txt"
base64 -w 0 "$api_key" > "$output_dir/APP_STORE_CONNECT_API_KEY_BASE64.txt"
chmod 600 "$output_dir"/*

cat <<EOF
Validated the certificate/key pair, provisioning profile, and API private key.
Created secret values in $output_dir:
  IOS_SIGNING_CERTIFICATE_BASE64.txt
  IOS_PROVISIONING_PROFILE_BASE64.txt
  APP_STORE_CONNECT_API_KEY_BASE64.txt

Set IOS_SIGNING_CERTIFICATE_PASSWORD to the password supplied to this script.
Set the remaining IDs and all GitHub environment secrets manually as documented.
Delete this output directory after configuring and verifying the environments.
EOF
