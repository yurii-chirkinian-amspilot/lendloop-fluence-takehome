#!/usr/bin/env bash
set -euo pipefail

image='docker.n8n.io/n8nio/n8n:3.5.6@sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03'
expected_digest='docker.n8n.io/n8nio/n8n@sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03'

version=$(docker run --rm --entrypoint n8n "$image" --version)
[[ "$version" == '3.5.6' ]]
docker image inspect "$image" --format '{{join .RepoDigests "\n"}}' | grep -Fx "$expected_digest" >/dev/null

docker run --rm --entrypoint sh "$image" -lc '
  base=/usr/local/lib/node_modules/n8n/node_modules/.pnpm/n8n-nodes-base@file++++home+runner+_work+n8n+n8n+packages+nodes-base/node_modules/n8n-nodes-base/dist/nodes
  grep -F "defaultVersion: 2.3" "$base/Webhook/Webhook.node.js" >/dev/null
  grep -F "if (options.rawBody && !req.rawBody)" "$base/Webhook/Webhook.node.js" >/dev/null
  grep -F "data: (req.rawBody ?? '\''\'').toString" "$base/Webhook/Webhook.node.js" >/dev/null
  grep -F "requestOptions.body = body" "$base/HttpRequest/V3/HttpRequestV3.node.js" >/dev/null
  grep -F "requestOptions.headers['\''content-type'\''] = rawContentType" "$base/HttpRequest/V3/HttpRequestV3.node.js" >/dev/null
  runner=/usr/local/lib/node_modules/n8n/node_modules/.pnpm/@n8n+task-runner@file++++home+runner+_work+n8n+n8n+packages+@n8n+task-runner/node_modules/@n8n/task-runner/dist/js-task-runner/built-ins-parser
  grep -F "markEnvAsNeeded" "$runner/built-ins-parser.js" >/dev/null
  grep -F "env: this.needs" "$runner/built-ins-parser-state.js" >/dev/null
'

printf 'n8n version/raw-body check: version=%s digest=%s PASS\n' "$version" "${expected_digest#*@}"
