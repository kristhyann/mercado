#!/usr/bin/env bash
# Teste de navegação: compila com o emulador de Auth e roda o fluxo completo no navegador.
set -euo pipefail
cd "$(dirname "$0")/.."
export NEXT_PUBLIC_FIREBASE_API_KEY=fake-api-key NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=localhost NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-pack3d
export NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099 APP_URL=http://localhost:3100 NEXT_TELEMETRY_DISABLED=1
npx next build
${FIREBASE_BIN:-npx -y firebase-tools@14} emulators:exec --only firestore,auth --project demo-pack3d "npx vitest run -c vitest.e2e.config.mts"
