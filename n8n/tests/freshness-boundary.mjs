import assert from 'node:assert/strict';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const workflowPath = 'n8n/workflows/borrow-request-notification.json';
const nodeName = 'Verify Raw Event and Sign Write-back';
const workflow = JSON.parse(readFileSync(workflowPath, 'utf8'));
const verifierNode = workflow.nodes.find((node) => node.name === nodeName);
assert.ok(verifierNode, `missing exported node: ${nodeName}`);
assert.equal(verifierNode.type, 'n8n-nodes-base.code');
const exportedSource = verifierNode.parameters.jsCode;
const sourceSha256 = createHash('sha256').update(exportedSource).digest('hex');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const executeExportedNode = new AsyncFunction('$input', '$env', 'Buffer', 'require', 'Date', exportedSource);

const receiverNowUnixSeconds = 1735689600;
const secret = 'lendloop-test-secret';
const path = '/webhook/lendloop-borrow-request';
const cases = [
  { name: 'past-exact-300', receiverObservedDeltaSeconds: 300, accepted: true },
  { name: 'future-exact-300', receiverObservedDeltaSeconds: -300, accepted: true },
  { name: 'past-exact-301', receiverObservedDeltaSeconds: 301, accepted: false },
  { name: 'future-exact-301', receiverObservedDeltaSeconds: -301, accepted: false },
];

class ControlledDate extends Date {
  static now() {
    return receiverNowUnixSeconds * 1000;
  }
}

const restrictRequire = (specifier) => {
  assert.equal(specifier, 'crypto');
  return { createHash, createHmac, timingSafeEqual };
};

const results = [];
for (const testCase of cases) {
  const timestamp = receiverNowUnixSeconds - testCase.receiverObservedDeltaSeconds;
  const eventId = `borrow-event:loan-${testCase.name}:pending`;
  const envelope = {
    version: '1',
    timestamp,
    eventId,
    type: 'borrow.request.created',
    payload: {
      loanId: `loan-${testCase.name}`,
      recipientProfileId: 'profile-owner-fixture',
      toolName: 'Fixture drill',
      startDate: '2025-01-10',
      endDate: '2025-01-12',
      status: 'pending',
    },
  };
  const rawBody = Buffer.from(JSON.stringify(envelope));
  const bodySha256 = createHash('sha256').update(rawBody).digest('hex');
  const canonical = ['lendloop-v1', String(timestamp), eventId, 'POST', path, bodySha256].join('\n');
  const signature = 'v1=' + createHmac('sha256', secret).update(canonical).digest('hex');
  const item = {
    json: {
      headers: {
        'content-type': 'application/json',
        'x-lendloop-timestamp': String(timestamp),
        'x-lendloop-event-id': eventId,
        'x-lendloop-signature': signature,
      },
      query: {},
    },
  };
  const executionContext = {
    helpers: {
      async getBinaryDataBuffer(itemIndex, propertyName) {
        assert.equal(itemIndex, 0);
        assert.equal(propertyName, 'data');
        return rawBody;
      },
    },
  };

  let accepted = false;
  let rejectionCode = null;
  let downstreamEffects = 0;
  try {
    const output = await executeExportedNode.call(
      executionContext,
      { first: () => item },
      { AUTOMATION_SHARED_SECRET: secret },
      Buffer,
      restrictRequire,
      ControlledDate,
    );
    assert.ok(Array.isArray(output) && output.length === 1);
    assert.deepEqual(Object.keys(output[0].json).sort(), ['body', 'headers']);
    assert.deepEqual(Object.keys(output[0].json.headers).sort(), ['X-LendLoop-Event-Id', 'X-LendLoop-Signature', 'X-LendLoop-Timestamp']);
    assert.ok(!JSON.stringify(output).includes(secret));
    accepted = true;
    downstreamEffects += 1;
  } catch (error) {
    assert.ok(error instanceof Error);
    rejectionCode = error.message;
  }

  assert.equal(accepted, testCase.accepted, testCase.name);
  assert.equal(downstreamEffects, testCase.accepted ? 1 : 0, testCase.name);
  if (!testCase.accepted) assert.equal(rejectionCode, 'LENDLOOP_REJECTED:STALE_TIMESTAMP');
  results.push({
    name: testCase.name,
    receiverNowUnixSeconds,
    senderTimestampUnixSeconds: timestamp,
    receiverObservedDeltaSeconds: testCase.receiverObservedDeltaSeconds,
    expected: testCase.accepted ? 'accepted' : 'rejected',
    result: accepted ? 'accepted' : 'rejected',
    rejectionCode,
    downstreamEffects,
    rawBodyBytes: rawBody.length,
    rawBodySha256: bodySha256,
  });
}

const missingConfigurationItem = {
  json: {
    headers: {
      'content-type': 'application/json',
      'x-lendloop-timestamp': String(receiverNowUnixSeconds),
      'x-lendloop-event-id': 'borrow-event:missing-configuration:pending',
      'x-lendloop-signature': `v1=${'0'.repeat(64)}`,
    },
    query: {},
  },
};
let missingConfigurationBodyReads = 0;
let missingConfigurationRejection = null;
try {
  await executeExportedNode.call(
    {
      helpers: {
        async getBinaryDataBuffer() {
          missingConfigurationBodyReads += 1;
          throw new Error('FAIL_IF_CALLED_RAW_BODY_SENTINEL');
        },
      },
    },
    { first: () => missingConfigurationItem },
    {},
    Buffer,
    restrictRequire,
    ControlledDate,
  );
  assert.fail('missing configuration unexpectedly accepted');
} catch (error) {
  assert.ok(error instanceof Error);
  missingConfigurationRejection = error.message;
}
assert.equal(missingConfigurationRejection, 'LENDLOOP_REJECTED:AUTOMATION_NOT_CONFIGURED');
assert.equal(missingConfigurationBodyReads, 0);

const summary = {
  workflowPath,
  nodeName,
  exportedNodeSourceSha256: sourceSha256,
  controlledVerifierClock: true,
  missingConfigurationBoundary: {
    result: 'rejected',
    rejectionCode: missingConfigurationRejection,
    rawBodyAccessor: 'independent fail-if-called sentinel',
    rawBodyReads: missingConfigurationBodyReads,
  },
  cases: results,
};
const outputIndex = process.argv.indexOf('--output');
if (outputIndex !== -1) {
  const outputPath = process.argv[outputIndex + 1];
  assert.ok(outputPath, '--output requires a path');
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(summary, null, 2) + '\n');
}
console.log(JSON.stringify(summary, null, 2));
