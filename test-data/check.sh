#!/usr/bin/env bash
# Fails when this copy of test-data/ no longer matches MANIFEST.sha256.
#
# The same sample files live in lendflow-services and lendflow-web: the Java persona simulator and
# the smoke scripts read them, and so does the Playwright upload. Editing them on one side only is
# the drift this catches. Change a file deliberately, regenerate the manifest, and copy it to the
# other repository in the same change.
#
#   bash test-data/check.sh            verify
#   bash test-data/check.sh --update   regenerate after a deliberate change
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
if [ "${1:-}" = "--update" ]; then
  find . -type f ! -name MANIFEST.sha256 ! -name check.sh -print0 | sort -z \
    | xargs -0 shasum -a 256 > MANIFEST.sha256
  echo "manifest regenerated — copy it to the other repository in the same change"
  exit 0
fi
find . -type f ! -name MANIFEST.sha256 ! -name check.sh -print0 | sort -z \
  | xargs -0 shasum -a 256 > /tmp/test-data-now.sha256
if diff -q MANIFEST.sha256 /tmp/test-data-now.sha256 >/dev/null; then
  echo "test-data matches the manifest ($(wc -l < MANIFEST.sha256 | tr -d ' ') files)"
else
  echo "test-data has drifted from the manifest:" >&2
  diff MANIFEST.sha256 /tmp/test-data-now.sha256 >&2 || true
  exit 1
fi
