#!/usr/bin/env bash
# Clean-machine check. Run from the repo root: bash scripts/clean_start_test.sh
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose down -v --remove-orphans || true
docker compose up --build -d

echo "Waiting for the app..."
ok=0
for i in $(seq 1 60); do
  if curl -fsS http://localhost:8080/api/health >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
if [ "$ok" -ne 1 ]; then echo "FAILED: health check"; docker compose logs; docker compose down -v; exit 1; fi

curl -fsS http://localhost:8080/api/health; echo
curl -fsS http://localhost:8080/ | grep -qi "ASHA-Voice" && echo "Home page OK"

for t in \
  "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur" \
  "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai" \
  "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo"; do
  curl -fsS -X POST http://localhost:8080/api/extract \
    -H 'Content-Type: application/json' \
    -d "{\"transcript\":\"$t\",\"lang\":\"hinglish\",\"noise_level\":\"low\",\"today\":\"2026-11-28\"}" \
    | python3 -m json.tool >/dev/null && echo "extract OK: $t"
done

docker compose down -v
echo CLEAN_START_OK
