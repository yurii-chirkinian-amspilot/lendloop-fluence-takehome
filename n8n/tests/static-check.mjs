import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const parse = (path) => JSON.parse(readFileSync(path, 'utf8'));
const borrow = parse('n8n/workflows/borrow-request-notification.json');
const daily = parse('n8n/workflows/daily-overdue-reminder.json');
const compose = readFileSync('docker-compose.yml', 'utf8');
const contract = readFileSync('orchestration/handoffs/developer-phase4-automation-contract.md');
const focusedEvidence = parse('n8n/evidence/freshness-boundary-summary.json');
const integrationEvidence = parse('n8n/evidence/phase4-integration-summary.json');
const focusedFreshnessTest = readFileSync('n8n/tests/freshness-boundary.mjs', 'utf8');
const dockerBorrowCases = readFileSync('n8n/tests/borrow-cases.mjs', 'utf8');

assert.equal(createHash('sha256').update(contract).digest('hex'), '197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32');
assert.match(contract.toString('utf8'), /no `Content-Encoding` header/);
assert.match(contract.toString('utf8'), /1 through 65,536 raw bytes inclusive/);
assert.match(compose, /n8n:3\.5\.6@sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03/);
assert.match(compose, /N8N_BLOCK_ENV_ACCESS_IN_NODE: "false"/);
assert.match(compose, /NODE_FUNCTION_ALLOW_BUILTIN: "crypto"/);

for (const workflow of [borrow, daily]) {
  assert.equal(workflow.active, true);
  assert.equal(workflow.settings.timezone, 'UTC');
  assert.equal(workflow.settings.saveDataErrorExecution, 'none');
  assert.equal(workflow.settings.saveDataSuccessExecution, 'none');
  assert.equal(workflow.settings.saveManualExecutions, false);
  assert.deepEqual(workflow.tags, []);
  const serialized = JSON.stringify(workflow);
  assert.doesNotMatch(serialized, /lendloop-test-secret|replace-with|https:\/\/replace-me|credentials\s*:/i);
  assert.ok(!serialized.includes('_automationSecret'));
  assert.equal(workflow.nodes.some((node) => node.type === 'n8n-nodes-base.set'), false);
  for (const codeNode of workflow.nodes.filter((node) => node.type === 'n8n-nodes-base.code' && node.parameters.jsCode.includes('createHmac'))) {
    assert.ok(codeNode.parameters.jsCode.includes('const secret = $env.AUTOMATION_SHARED_SECRET;'));
    assert.ok(!codeNode.parameters.jsCode.includes('$json._automationSecret'));
    assert.ok(!codeNode.parameters.jsCode.includes('item.json?._automationSecret'));
  }
  for (const node of workflow.nodes.filter((candidate) => candidate.type === 'n8n-nodes-base.httpRequest')) {
    assert.equal(node.typeVersion, 4.5);
    assert.equal(node.parameters.method, 'POST');
    assert.equal(node.parameters.contentType, 'raw');
    assert.equal(node.parameters.rawContentType, 'application/json');
    assert.equal(node.parameters.body, '={{ $json.body }}');
    assert.deepEqual(
      node.parameters.headerParameters.parameters.map(({ name, value }) => ({ name, value })),
      [
        { name: 'X-LendLoop-Timestamp', value: "={{ $json.headers['X-LendLoop-Timestamp'] }}" },
        { name: 'X-LendLoop-Event-Id', value: "={{ $json.headers['X-LendLoop-Event-Id'] }}" },
        { name: 'X-LendLoop-Signature', value: "={{ $json.headers['X-LendLoop-Signature'] }}" },
      ],
    );
    assert.equal(node.retryOnFail, true);
    assert.equal(node.maxTries, 3);
    assert.equal(node.waitBetweenTries, 1000);
    assert.equal(node.onError, 'stopWorkflow');
    assert.notEqual(node.parameters.options?.response?.response?.neverError, true);
  }
}

const webhook = borrow.nodes.find((node) => node.type === 'n8n-nodes-base.webhook');
assert.equal(webhook.typeVersion, 2.3);
assert.equal(webhook.parameters.httpMethod, 'POST');
assert.equal(webhook.parameters.path, 'lendloop-borrow-request');
assert.equal(webhook.parameters.responseMode, 'lastNode');
assert.equal(webhook.parameters.options.rawBody, true);
const borrowCode = borrow.nodes.find((node) => node.type === 'n8n-nodes-base.code').parameters.jsCode;
for (const seam of ['getBinaryDataBuffer', "headers['content-type'] !== 'application/json'", 'Math.abs(now - timestamp) > 300', 'rawBody.length > 65536', "'/webhook/lendloop-borrow-request'", 'timingSafeEqual', "signatureHeader.slice(3), 'hex'", 'JSON.parse(rawText)', "['version', 'timestamp', 'eventId', 'type', 'payload']", "['loanId', 'recipientProfileId', 'toolName', 'startDate', 'endDate', 'status']", 'borrow-notification:']) assert.ok(borrowCode.includes(seam), seam);
const borrowVerificationOffsets = {
  headers: borrowCode.indexOf("if (typeof signatureHeader !== 'string'"),
  freshness: borrowCode.indexOf('if (Math.abs(now - timestamp) > 300)'),
  configuration: borrowCode.indexOf('const secret = $env.AUTOMATION_SHARED_SECRET;'),
  bodyRead: borrowCode.indexOf("getBinaryDataBuffer(0, 'data')"),
  bodyLimit: borrowCode.indexOf('rawBody.length > 65536'),
  hash: borrowCode.indexOf("const bodyHash = createHash('sha256').update(rawBody)"),
};
assert.ok(Object.values(borrowVerificationOffsets).every((offset) => offset >= 0), JSON.stringify(borrowVerificationOffsets));
const orderedBorrowOffsets = Object.values(borrowVerificationOffsets);
assert.ok(orderedBorrowOffsets.every((offset, index) => index === 0 || orderedBorrowOffsets[index - 1] < offset), `borrow verification order: ${JSON.stringify(borrowVerificationOffsets)}`);
assert.ok(borrowCode.indexOf('timingSafeEqual') < borrowCode.indexOf('JSON.parse(rawText)'), 'signature check must precede workflow JSON parsing');
assert.equal(focusedEvidence.exportedNodeSourceSha256, createHash('sha256').update(borrowCode).digest('hex'));
assert.deepEqual(focusedEvidence.missingConfigurationBoundary, {
  result: 'rejected',
  rejectionCode: 'LENDLOOP_REJECTED:AUTOMATION_NOT_CONFIGURED',
  rawBodyAccessor: 'independent fail-if-called sentinel',
  rawBodyReads: 0,
});
assert.deepEqual(
  focusedEvidence.cases.map(({ receiverObservedDeltaSeconds, result, downstreamEffects }) => ({ receiverObservedDeltaSeconds, result, downstreamEffects })),
  [
    { receiverObservedDeltaSeconds: 300, result: 'accepted', downstreamEffects: 1 },
    { receiverObservedDeltaSeconds: -300, result: 'accepted', downstreamEffects: 1 },
    { receiverObservedDeltaSeconds: 301, result: 'rejected', downstreamEffects: 0 },
    { receiverObservedDeltaSeconds: -301, result: 'rejected', downstreamEffects: 0 },
  ],
);
assert.deepEqual(integrationEvidence.contract, {
  candidateReviewBase: 'f9d74e5ce96493596e56082cf0a89a63191ed2f1',
  sha256: '197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32',
  approvalStatus: 'pending PM reapproval',
  contentEncodingRule: 'Content-Encoding must be absent in both directions',
  bodyBytesInclusive: [1, 65536],
  verificationOrder: ['metadata', 'headers', 'freshness', 'configuration', 'body acquisition', 'body limit', 'hash and HMAC'],
});
assert.deepEqual(integrationEvidence.dockerBorrowCases.pastBeyondWindow, { status: 500, senderTimestampOffsetSeconds: -3600, receiverObservedOffsetClaimed: false });
assert.deepEqual(integrationEvidence.dockerBorrowCases.futureBeyondWindow, { status: 500, senderTimestampOffsetSeconds: 3600, receiverObservedOffsetClaimed: false });
assert.equal(integrationEvidence.dockerBorrowCases.unintendedPastEffectCount, 0);
assert.equal(integrationEvidence.dockerBorrowCases.unintendedFutureEffectCount, 0);
assert.deepEqual(integrationEvidence.cleanup, { composeContainers: 0, composeVolumes: 0, composeNetworks: 0, mockListeners: 0, activeEnvFiles: 0, sensitiveCliOutputs: 0 });
assert.deepEqual(
  {
    rawCliOutputRetained: integrationEvidence.visibility.rawCliOutputRetained,
    generatedSecretFound: integrationEvidence.visibility.generatedSecretFound,
    generatedSignatureFound: integrationEvidence.visibility.generatedSignatureFound,
  },
  { rawCliOutputRetained: false, generatedSecretFound: false, generatedSignatureFound: false },
);
for (const seam of [
  "readFileSync(workflowPath, 'utf8')",
  "nodeName = 'Verify Raw Event and Sign Write-back'",
  'new AsyncFunction',
  "'$env'",
  '{ AUTOMATION_SHARED_SECRET: secret }',
  'FAIL_IF_CALLED_RAW_BODY_SENTINEL',
  "missingConfigurationRejection, 'LENDLOOP_REJECTED:AUTOMATION_NOT_CONFIGURED'",
  'missingConfigurationBodyReads, 0',
  'ControlledDate',
  "receiverObservedDeltaSeconds: 300",
  "receiverObservedDeltaSeconds: -300",
  "receiverObservedDeltaSeconds: 301",
  "receiverObservedDeltaSeconds: -301",
  "downstreamEffects, testCase.accepted ? 1 : 0",
]) assert.ok(focusedFreshnessTest.includes(seam), `focused freshness seam: ${seam}`);
assert.match(dockerBorrowCases, /safelyBeyondWindowSeconds = 3600/);
assert.match(dockerBorrowCases, /receiverObservedOffsetsClaimed: false/);
assert.doesNotMatch(dockerBorrowCases, /now\s*[+-]\s*301|name: 'stale'|name: 'future'/);

const schedule = daily.nodes.find((node) => node.type === 'n8n-nodes-base.scheduleTrigger');
assert.equal(schedule.typeVersion, 1.4);
assert.deepEqual(schedule.parameters.rule.interval, [{ field: 'cronExpression', expression: '0 0 * * *' }]);
const dailyCode = daily.nodes.filter((node) => node.type === 'n8n-nodes-base.code').map((node) => node.parameters.jsCode).join('\n');
assert.equal((dailyCode.match(/const secret = \$env\.AUTOMATION_SHARED_SECRET;/g) ?? []).length, 2);
assert.ok(borrowCode.includes("body: outboundRawBody") && borrowCode.includes("'X-LendLoop-Signature': outboundSignature"));
assert.ok(dailyCode.includes("body: rawBody") && dailyCode.includes("'X-LendLoop-Signature': signature"));
for (const seam of ['overdue-scan:', "type: 'overdue.scan.request'", "payload: {}", "['loanId', 'recipientProfileId', 'toolName', 'endDate']", 'overdue-reminder:', "type: 'overdue.reminder.persist'"]) assert.ok(dailyCode.includes(seam), seam);

const fixedBody = Buffer.from('{"version":"1","timestamp":1735689600,"eventId":"overdue-scan:2025-01-01","type":"overdue.scan.request","payload":{}}');
assert.equal(fixedBody.length, 117);
const fixedHash = createHash('sha256').update(fixedBody).digest('hex');
assert.equal(fixedHash, 'e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de');
const fixedCanonical = ['lendloop-v1', '1735689600', 'overdue-scan:2025-01-01', 'POST', '/automation/overdue-loans', fixedHash].join('\n');
assert.equal('v1=' + createHmac('sha256', 'lendloop-test-secret').update(fixedCanonical).digest('hex'), 'v1=8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd');

console.log('n8n static checks: candidate contract, headers/freshness/configuration/body/limit/hash order, missing-config zero-read sentinel, exact signing, and retries PASS');
