#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: generate-signing-request.sh --common-name NAME --email EMAIL [--output-dir DIR]

Generate the encrypted private key and certificate signing request (CSR) used to
request an Apple Distribution certificate. Set IOS_SIGNING_CERTIFICATE_PASSWORD
or enter the password when prompted. The default output directory is
build/ios-release/signing-request.
EOF
}

die() {
  echo "error: $*" >&2
  exit 1
}

common_name=''
email=''
output_dir='build/ios-release/signing-request'

while [[ $# -gt 0 ]]; do
  case "$1" in
    --common-name)
      [[ $# -ge 2 ]] || die '--common-name requires a value'
      common_name="$2"
      shift 2
      ;;
    --email)
      [[ $# -ge 2 ]] || die '--email requires a value'
      email="$2"
      shift 2
      ;;
    --output-dir)
      [[ $# -ge 2 ]] || die '--output-dir requires a value'
      output_dir="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown argument: $1"
      ;;
  esac
done

command -v openssl >/dev/null 2>&1 || die 'openssl is required'
[[ -n "$common_name" ]] || die '--common-name is required'
[[ -n "$email" ]] || die '--email is required'
[[ "$common_name" != *'/'* && "$common_name" != *$'\n'* && "$common_name" != *$'\r'* ]] || \
  die '--common-name cannot contain / or a newline'
[[ "$email" != *'/'* && "$email" != *$'\n'* && "$email" != *$'\r'* ]] || \
  die '--email cannot contain / or a newline'
[[ "$email" == *@* ]] || die '--email must look like an email address'

if [[ -z "${IOS_SIGNING_CERTIFICATE_PASSWORD:-}" ]]; then
  [[ -t 0 ]] || die 'set IOS_SIGNING_CERTIFICATE_PASSWORD when running non-interactively'
  read -r -s -p 'Password for the signing private key and eventual .p12: ' IOS_SIGNING_CERTIFICATE_PASSWORD
  echo >&2
  read -r -s -p 'Confirm password: ' password_confirmation
  echo >&2
  [[ "$IOS_SIGNING_CERTIFICATE_PASSWORD" == "$password_confirmation" ]] || die 'passwords do not match'
fi
[[ -n "$IOS_SIGNING_CERTIFICATE_PASSWORD" ]] || die 'the signing password cannot be empty'
export IOS_SIGNING_CERTIFICATE_PASSWORD

umask 077
mkdir -p "$output_dir"
chmod 700 "$output_dir"
private_key="$output_dir/apple-distribution-private-key.pem"
csr="$output_dir/apple-distribution.csr"
[[ ! -e "$private_key" && ! -e "$csr" ]] || die "refusing to overwrite files in $output_dir"

openssl genpkey \
  -algorithm RSA \
  -pkeyopt rsa_keygen_bits:2048 \
  -aes-256-cbc \
  -pass env:IOS_SIGNING_CERTIFICATE_PASSWORD \
  -out "$private_key"
openssl req \
  -new \
  -sha256 \
  -key "$private_key" \
  -passin env:IOS_SIGNING_CERTIFICATE_PASSWORD \
  -subj "/CN=$common_name/emailAddress=$email" \
  -out "$csr"
openssl req -in "$csr" -noout -verify >/dev/null

chmod 600 "$private_key" "$csr"
cat <<EOF
Created:
  CSR:         $csr
  Private key: $private_key

Upload only the CSR when creating the Apple Distribution certificate. Keep the
private key and its password secure; the packaging script needs both later.
EOF
