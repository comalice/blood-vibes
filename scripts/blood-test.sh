#!/usr/bin/env bash
set -euo pipefail
export PATH="$HOME/.blood/bin:$PATH"
LOCK_FILE="${BLOOD_TEST_LOCK:-/tmp/blood-vibe-blood.lock}"

exec 9>"$LOCK_FILE"
flock 9

if [ $# -eq 0 ]; then
  exec blood test --dev
else
  exec blood "$@"
fi
