#!/usr/bin/env bash
# Runs the device checklist flows against one .app on a booted iOS simulator.
# Usage: run-ios.sh LABEL APP_PATH UDID OUTDIR [FLOW...]. Runs the named flows (default: all)
# and writes OUTDIR/results.tsv like run-android.sh.
# The simulator has no passcode, so the privacy-lock flows run on Android only.
set -uo pipefail
label=$1 app_path=$2 udid=$3 out=$4
shift 4
selected=" ${*:-launch-demo entry-lifecycle settings receipt} "
app=com.wacns.financialadvisor
flows=tests/device/flows
mkdir -p "$out"
: > "$out/results.tsv"
echo "== $label: $app_path"
xcrun simctl uninstall "$udid" "$app" > /dev/null 2>&1 || true
xcrun simctl install "$udid" "$app_path" || { echo -e "install\tfail" >> "$out/results.tsv"; exit 0; }
xcrun simctl addmedia "$udid" tests/device/receipt.png || true

# The simulator reports a device credential, so the privacy lock asks to unlock at launch.
# Enroll Face ID and keep answering its prompts with a matching face while the flows run.
xcrun simctl spawn "$udid" notifyutil -s com.apple.BiometricKit.enrollmentChanged '1' || true
xcrun simctl spawn "$udid" notifyutil -p com.apple.BiometricKit.enrollmentChanged || true
( while true; do xcrun simctl spawn "$udid" notifyutil -p com.apple.BiometricKit_Sim.pearl.match > /dev/null 2>&1; sleep 2; done ) &
matcher=$!
trap 'kill "$matcher" 2> /dev/null || true' EXIT

# Runs one flow and keeps its log and screens under the given name. The app keeps its data, the
# demo's too, in the keychain, which outlives clearState and even a new install; emptying it
# gives every flow the clean start it would have on a simulator of its own.
attempt() { # flow, name for its results
  xcrun simctl terminate "$udid" "$app" > /dev/null 2>&1 || true
  xcrun simctl keychain "$udid" reset || echo "::warning::Could not empty the simulator's keychain before $1"
  maestro --device "$udid" test --test-output-dir "$out/$2" "$flows/$1.yaml" > "$out/$2.log" 2>&1 && return 0
  # Show where the flow stopped in the job log itself, not only in the uploaded results.
  grep -E "COMPLETED|FAILED|Assertion is false|Element not found|Error" "$out/$2.log" | tail -n 12 | sed "s/^/  [$2] /"
  xcrun simctl spawn "$udid" log show --last 5m --predicate 'process == "FinancialAdvisor"' > "$out/$2.syslog.txt" 2>&1 || true
  return 1
}

# A slow simulator sometimes misses a tap. Rerunning the job for that means waiting for a Mac
# again and repeating every flow, so a failed flow gets one more try, and a warning says so.
run() {
  local name=$1 result=pass
  case "$selected" in *" $name "*) ;; *) return 0;; esac
  if ! attempt "$name" "$name"; then
    if attempt "$name" "$name-retry"; then
      echo "::warning::$name passed on iOS only on its second try"
      echo "⚠️ $name passed on iOS only on its second try." >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
    else
      result=fail
    fi
  fi
  echo -e "$name\t$result" >> "$out/results.tsv"
  echo "$name: $result"
}
run launch-demo
run entry-lifecycle
run settings
run receipt
