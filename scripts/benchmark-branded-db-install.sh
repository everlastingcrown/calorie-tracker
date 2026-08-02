#!/usr/bin/env bash
set -euo pipefail

PACKAGE_NAME="${1:-com.github.everlastingcrown.calorietracker}"
OUTPUT_DIR="${2:-benchmark-output}"
TIMEOUT_SECONDS="${3:-1800}"

mkdir -p "$OUTPUT_DIR"
adb get-state >/dev/null
adb logcat -c
adb shell dumpsys thermalservice >"$OUTPUT_DIR/thermal-before.txt"

started_at="$(date +%s)"
deadline=$((started_at + TIMEOUT_SECONDS))
found_diagnostic=0
: >"$OUTPUT_DIR/memory.tsv"

echo "Trigger one branded database install in the app now."
while (( "$(date +%s)" < deadline )); do
  sampled_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  meminfo="$(adb shell dumpsys meminfo --local "$PACKAGE_NAME" 2>/dev/null || true)"
  totals="$(printf '%s\n' "$meminfo" | awk '
    /TOTAL PSS:/ {
      line = $0
      sub(/^.*TOTAL PSS:[[:space:]]*/, "", line)
      sub(/[[:space:]].*$/, "", line)
      pss = line
      line = $0
      sub(/^.*TOTAL RSS:[[:space:]]*/, "", line)
      sub(/[[:space:]].*$/, "", line)
      rss = line
    }
    /^ *TOTAL +[0-9]/ && pss == "" { pss = $2; rss = $8 }
    END { if (pss != "") printf "%s\t%s", pss, rss }
  ')"
  if [[ -n "$totals" ]]; then
    printf '%s\t%s\n' "$sampled_at" "$totals" >>"$OUTPUT_DIR/memory.tsv"
  fi

  adb logcat -d -v epoch ReactNativeJS:I '*:S' \
    | grep -F '[BrandedFoodDatabaseInstall]' >"$OUTPUT_DIR/install-diagnostics.log" || true
  if grep -q '"result":"complete"\|"result":"cancelled"\|"result":"failed"' \
    "$OUTPUT_DIR/install-diagnostics.log"; then
    found_diagnostic=1
    break
  fi
  sleep 1
done

adb shell dumpsys thermalservice >"$OUTPUT_DIR/thermal-after.txt"
adb shell dumpsys meminfo --local "$PACKAGE_NAME" >"$OUTPUT_DIR/meminfo-after.txt" || true

if (( found_diagnostic == 0 )); then
  echo "No completed diagnostic was found within ${TIMEOUT_SECONDS}s." >&2
  exit 1
fi

awk -F '\t' '
  NR == 1 || $2 + 0 > peak_pss { peak_pss = $2 + 0 }
  NR == 1 || $3 + 0 > peak_rss { peak_rss = $3 + 0 }
  END { printf "peak_pss_kb\t%d\npeak_rss_kb\t%d\n", peak_pss, peak_rss }
' "$OUTPUT_DIR/memory.tsv" >"$OUTPUT_DIR/memory-summary.tsv"

echo "Benchmark artifacts written to $OUTPUT_DIR"
