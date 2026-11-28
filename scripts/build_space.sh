#!/usr/bin/env bash
#
# Assemble build/space/ — the exact tree uploaded to the Hugging Face Space.
#
#   bash scripts/build_space.sh
#   docker build -t asha-space build/space
#   docker run --rm -p 7860:7860 asha-space        # http://localhost:7860
#
# build/ is gitignored. Nothing secret is copied: the script only takes source.

set -euo pipefail

cd "$(dirname "$0")/.."

OUT="build/space"

rm -rf "$OUT"
mkdir -p "$OUT/backend" "$OUT/frontend"

cp hf-space/Dockerfile "$OUT/Dockerfile"
cp hf-space/README.header.md "$OUT/README.md"
cp backend/requirements.txt "$OUT/backend/"

# Backend: the app only. Tests and the eval harness are not needed to run a demo.
tar -C backend -cf - --exclude='__pycache__' --exclude='*.pyc' app | tar -C "$OUT/backend" -xf -

# Frontend: source and build files, never installed dependencies or a stale build.
tar -C frontend -cf - \
  --exclude='node_modules' \
  --exclude='dist' \
  --exclude='.vite' \
  --exclude='coverage' \
  . | tar -C "$OUT/frontend" -xf -

if grep -rIEl "(hf_[A-Za-z0-9]{20,}|api[_-]?key\s*[:=]\s*['\"][A-Za-z0-9]{12,})" "$OUT" >/dev/null 2>&1; then
  echo "REFUSING: the assembled tree looks like it contains a token" >&2
  exit 1
fi

echo "assembled $OUT"
echo "files: $(find "$OUT" -type f | wc -l | tr -d ' ')  size: $(du -sh "$OUT" | cut -f1)"
