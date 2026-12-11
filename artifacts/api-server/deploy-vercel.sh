#!/usr/bin/env bash
# Publishes the API to Vercel (project breadhouse-api) as a prebuilt function,
# the same way production has always been deployed.
# Usage: VERCEL_TOKEN=... ./deploy-vercel.sh [--prod]
set -euo pipefail
cd "$(dirname "$0")"

pnpm run build

OUT=.vercel/output
FUNC=$OUT/functions/api/index.func
rm -rf "$OUT"
mkdir -p "$FUNC"
cp dist/* "$FUNC/"
cat > "$FUNC/.vc-config.json" <<'JSON'
{
  "runtime": "nodejs22.x",
  "handler": "index.mjs",
  "launchWorker": false
}
JSON
cat > "$OUT/config.json" <<'JSON'
{
  "version": 3,
  "routes": [
    { "src": "/(.*)", "dest": "/api/index" }
  ]
}
JSON
cat > .vercel/project.json <<'JSON'
{"projectId":"prj_yRafvJju2ifqBhD6iNTa2BMMOj32","orgId":"team_HHbzDFoGYwYWI6caVAjP2sQJ","settings":{"framework":"express"}}
JSON

npx vercel@68.7.0 deploy --prebuilt --yes ${VERCEL_TOKEN:+--token "$VERCEL_TOKEN"} "$@"
