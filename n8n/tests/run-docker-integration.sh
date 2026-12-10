#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
project='lendloop_n8n_phase4_test'
evidence="$root/.tmp/n8n-integration"
env_file="$root/.tmp/n8n-integration.env"
mock_port=39001
mock_pid=''

cleanup() {
  COMPOSE_PROJECT_NAME="$project" docker compose --env-file "$env_file" down -v --remove-orphans >/dev/null 2>&1 || true
  if [[ -n "$mock_pid" ]]; then
    kill "$mock_pid" >/dev/null 2>&1 || true
    wait "$mock_pid" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

mkdir -p "$root/.tmp"
rm -rf "$evidence"
mkdir -p "$evidence"
if lsof -nP -iTCP:"$mock_port" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "port $mock_port is already in use" >&2
  exit 1
fi
secret=$(openssl rand -hex 32)
encryption_key=$(openssl rand -hex 32)
printf 'AUTOMATION_SHARED_SECRET=%s\nN8N_ENCRYPTION_KEY=%s\nCONVEX_AUTOMATION_BASE_URL=http://host.docker.internal:%s\nN8N_PORT=5678\nN8N_HOST=localhost\nN8N_PROTOCOL=http\nN8N_WEBHOOK_BASE_URL=http://localhost:5678\nGENERIC_TIMEZONE=UTC\n' "$secret" "$encryption_key" "$mock_port" > "$env_file"
set -a
# shellcheck disable=SC1090
. "$env_file"
set +a

MOCK_CONVEX_PORT="$mock_port" LENDLOOP_EVIDENCE_DIR="$evidence" node n8n/tests/mock-convex.mjs > "$evidence/mock-convex.log" 2>&1 &
mock_pid=$!
for _ in $(seq 1 50); do
  curl -fsS "http://127.0.0.1:$mock_port/test/state" >/dev/null 2>&1 && break
  sleep 0.1
done
curl -fsS "http://127.0.0.1:$mock_port/test/state" >/dev/null

node n8n/tests/static-check.mjs | tee "$evidence/static-check.log"
node n8n/tests/freshness-boundary.mjs --output "$evidence/freshness-boundary-summary.json" > "$evidence/freshness-boundary.log"
bash n8n/tests/version-check.sh | tee "$evidence/version-check.log"
AUTOMATION_SHARED_SECRET=compose-placeholder CONVEX_AUTOMATION_BASE_URL=http://host.docker.internal:"$mock_port" N8N_ENCRYPTION_KEY=compose-placeholder docker compose config --quiet

export COMPOSE_PROJECT_NAME="$project"
docker compose --env-file "$env_file" run --rm n8n import:workflow --separate --input=/workflows > "$evidence/import.log"
docker compose --env-file "$env_file" run --rm n8n list:workflow > "$evidence/workflows-imported.txt"
grep -F 'LendLoop - Borrow Request Notification' "$evidence/workflows-imported.txt" >/dev/null
grep -F 'LendLoop - Daily Overdue Reminder' "$evidence/workflows-imported.txt" >/dev/null
docker compose --env-file "$env_file" run --rm n8n publish:workflow --id=f0c7f4a8-295b-45d0-b0fd-0e8ccf786e3c >> "$evidence/import.log"
docker compose --env-file "$env_file" run --rm n8n publish:workflow --id=5a34d8bf-3eb9-461a-ac34-9d04fca7caf0 >> "$evidence/import.log"
docker compose --env-file "$env_file" run --rm n8n list:workflow --active=true > "$evidence/workflows-published.txt"
[[ $(wc -l < "$evidence/workflows-published.txt" | tr -d ' ') -eq 2 ]]

# Daily success includes one scan retry and two reminder retries. The second run proves duplicate safety.
docker compose --env-file "$env_file" run --rm n8n execute --id=5a34d8bf-3eb9-461a-ac34-9d04fca7caf0 --rawOutput > "$evidence/daily-success.json"
docker compose --env-file "$env_file" run --rm n8n execute --id=5a34d8bf-3eb9-461a-ac34-9d04fca7caf0 --rawOutput > "$evidence/daily-duplicate.json"
curl -fsS -X POST "http://127.0.0.1:$mock_port/test/mode/reminder-terminal" >/dev/null
set +e
docker compose --env-file "$env_file" run --rm n8n execute --id=5a34d8bf-3eb9-461a-ac34-9d04fca7caf0 --rawOutput > "$evidence/daily-terminal.json" 2>&1
daily_terminal_rc=$?
set -e
[[ $daily_terminal_rc -ne 0 ]]
grep -F '"status": "error"' "$evidence/daily-terminal.json" >/dev/null

# Production webhook execution and rejection cases.
docker compose --env-file "$env_file" up -d n8n >/dev/null
for _ in $(seq 1 90); do
  cid=$(docker compose --env-file "$env_file" ps -q n8n)
  status=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || true)
  [[ "$status" == 'healthy' ]] && break
  sleep 1
done
[[ "${status:-}" == 'healthy' ]]
# Health can turn green just before published webhooks finish registering.
webhook_status=404
for _ in $(seq 1 30); do
  webhook_status=$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' --data '{}' http://127.0.0.1:5678/webhook/lendloop-borrow-request || true)
  [[ "$webhook_status" != '404' && "$webhook_status" != '000' ]] && break
  sleep 1
done
[[ "$webhook_status" != '404' && "$webhook_status" != '000' ]]
LENDLOOP_EVIDENCE_DIR="$evidence" MOCK_CONVEX_TEST_BASE_URL="http://127.0.0.1:$mock_port" node n8n/tests/borrow-cases.mjs > "$evidence/borrow-cases.log"

cid=$(docker compose --env-file "$env_file" ps -q n8n)
docker compose --env-file "$env_file" logs --no-color n8n > "$evidence/n8n.log"
docker compose --env-file "$env_file" stop -t 20 n8n >/dev/null
docker cp "$cid:/home/node/.n8n/database.sqlite" "$evidence/database.sqlite" >/dev/null
curl -fsS "http://127.0.0.1:$mock_port/test/state" > "$evidence/mock-state.json"

# Failed CLI execution remains visible without execution payload data. Webhook terminal failures remain visible in service logs.
sqlite3 -header -csv "$evidence/database.sqlite" 'select workflowId,status,count(*) as count from execution_entity group by workflowId,status order by workflowId,status;' > "$evidence/execution-status.csv"
grep -F '5a34d8bf-3eb9-461a-ac34-9d04fca7caf0,error,1' "$evidence/execution-status.csv" >/dev/null
[[ $(sqlite3 "$evidence/database.sqlite" 'select count(*) from execution_data where data != '\''[]'\'';') -eq 0 ]]
grep -F 'TEST_TERMINAL_FAILURE' "$evidence/n8n.log" >/dev/null
grep -F 'Webhook execution failed before a response was sent' "$evidence/n8n.log" >/dev/null
! grep -Fq "$secret" "$evidence/n8n.log"
! sqlite3 "$evidence/database.sqlite" 'select data from execution_data;' | grep -Fq "$secret"
! grep -Eq 'v1=[0-9a-f]{64}' "$evidence/n8n.log"

node - "$evidence" "$daily_terminal_rc" <<'NODE'
const [evidence, dailyTerminalRc] = process.argv.slice(2);
const { readFileSync, writeFileSync } = require('node:fs');
const state = JSON.parse(readFileSync(`${evidence}/mock-state.json`, 'utf8'));
const borrow = JSON.parse(readFileSync(`${evidence}/borrow-summary.json`, 'utf8'));
const requests = state.requests;
const byPath = (path) => requests.filter((entry) => entry.path === path);
const summary = {
  n8n: { version: '3.5.6', imageDigest: 'sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03' },
  import: { freshVolume: true, workflowsImported: 2, workflowsPublished: 2 },
  daily: {
    success: true,
    duplicateSuccess: true,
    terminalExitCode: Number(dailyTerminalRc),
    reminderEffects: state.reminderEffects,
    scanRequests: byPath('/automation/overdue-loans'),
    reminderRequests: byPath('/automation/overdue-reminders'),
  },
  borrow,
  rejectionEffects: 0,
  logs: { terminalFailureVisible: true, secretAbsent: true, signaturesAbsent: true },
  claims: { liveConvex: false, liveClerk: false, productionDeployment: false, harness: 'test-only mock Convex HTTP boundary' },
};
writeFileSync(`${evidence}/integration-summary.json`, JSON.stringify(summary, null, 2) + '\n');
NODE

cleanup
mock_pid=''
trap - EXIT
[[ $(docker ps -aq --filter "label=com.docker.compose.project=$project" | wc -l | tr -d ' ') -eq 0 ]]
[[ $(docker volume ls -q --filter "label=com.docker.compose.project=$project" | wc -l | tr -d ' ') -eq 0 ]]
[[ $(docker network ls -q --filter "label=com.docker.compose.project=$project" | wc -l | tr -d ' ') -eq 0 ]]
for _ in $(seq 1 30); do
  if ! lsof -nP -iTCP:"$mock_port" -sTCP:LISTEN >/dev/null 2>&1; then break; fi
  sleep 0.1
done
! lsof -nP -iTCP:"$mock_port" -sTCP:LISTEN >/dev/null 2>&1

sanitized_target="$evidence/sanitized"
if [[ "${LENDLOOP_UPDATE_COMMITTED_EVIDENCE:-0}" == '1' ]]; then
  sanitized_target="$root/n8n/evidence"
fi
node n8n/tests/sanitize-integration-evidence.mjs "$evidence" "$sanitized_target" | tee "$evidence/sanitized-evidence.log"
printf 'n8n Docker integration PASS; evidence=%s; cleanup=PASS\n' "$evidence"
