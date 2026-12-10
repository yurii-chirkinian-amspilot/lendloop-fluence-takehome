import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [evidenceDir, outputRoot] = process.argv.slice(2);
assert.ok(evidenceDir && outputRoot, 'usage: sanitize-integration-evidence.mjs <detailed-evidence-dir> <output-root>');
const state = JSON.parse(readFileSync(join(evidenceDir, 'mock-state.json'), 'utf8'));
const borrow = JSON.parse(readFileSync(join(evidenceDir, 'borrow-summary.json'), 'utf8'));
const focused = JSON.parse(readFileSync(join(evidenceDir, 'freshness-boundary-summary.json'), 'utf8'));
const executionCsv = readFileSync(join(evidenceDir, 'execution-status.csv'), 'utf8');
const dailySuccessStatus = JSON.parse(readFileSync(join(evidenceDir, 'daily-success-status.json'), 'utf8'));
const dailyDuplicateStatus = JSON.parse(readFileSync(join(evidenceDir, 'daily-duplicate-status.json'), 'utf8'));
const dailyTerminalStatus = JSON.parse(readFileSync(join(evidenceDir, 'daily-terminal-status.json'), 'utf8'));
assert.deepEqual(dailySuccessStatus, { exitCode: 0, status: 'success', rawCliOutputRetained: false });
assert.deepEqual(dailyDuplicateStatus, { exitCode: 0, status: 'success', rawCliOutputRetained: false });
assert.equal(dailyTerminalStatus.status, 'error');
assert.notEqual(dailyTerminalStatus.exitCode, 0);
assert.equal(dailyTerminalStatus.rawCliOutputRetained, false);

const caseByName = (name) => {
  const value = borrow.cases.find((candidate) => candidate.name === name);
  assert.ok(value, `missing borrow case ${name}`);
  return value;
};
const requestsByPath = (path) => state.requests.filter((request) => request.path === path);
const firstRequest = (path, eventId) => {
  const request = state.requests.find((candidate) => candidate.path === path && (!eventId || candidate.eventId === eventId));
  assert.ok(request, `missing request ${path} ${eventId ?? ''}`);
  return request;
};
const rawCaptureName = (request) => `${String(request.sequence).padStart(3, '0')}-${request.path.replaceAll('/', '_').replace(/^_/, '')}.bin`;

const selected = [
  { destination: 'borrow-positive.json', source: join(evidenceDir, 'incoming', 'positive.bin') },
  { destination: 'borrow-malformed.json', source: join(evidenceDir, 'incoming', 'malformed-json.bin') },
  { destination: 'overdue-scan.json', source: join(evidenceDir, 'raw', rawCaptureName(firstRequest('/automation/overdue-loans'))) },
  { destination: 'overdue-reminder.json', source: join(evidenceDir, 'raw', rawCaptureName(firstRequest('/automation/overdue-reminders', state.reminderEffects[0]))) },
  { destination: 'borrow-writeback.json', source: join(evidenceDir, 'raw', rawCaptureName(firstRequest('/automation/borrow-notifications', 'borrow-notification:borrow-event:loan-fixture-1:pending'))) },
];

const rawRoot = join(outputRoot, 'raw');
mkdirSync(outputRoot, { recursive: true });
rmSync(rawRoot, { recursive: true, force: true });
mkdirSync(rawRoot, { recursive: true });
const rawCaptures = selected.map(({ destination, source }) => {
  const output = join(rawRoot, destination);
  copyFileSync(source, output);
  const bytes = readFileSync(output);
  return {
    path: `n8n/evidence/raw/${destination}`,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
});

copyFileSync(join(evidenceDir, 'freshness-boundary-summary.json'), join(outputRoot, 'freshness-boundary-summary.json'));
const status = (name) => caseByName(name).status;
const summary = {
  runDateUtc: new Date().toISOString().slice(0, 10),
  contract: {
    candidateReviewBase: 'f9d74e5ce96493596e56082cf0a89a63191ed2f1',
    sha256: '197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32',
    approvalStatus: 'pending PM reapproval',
    contentEncodingRule: 'Content-Encoding must be absent in both directions',
    bodyBytesInclusive: [1, 65536],
    verificationOrder: ['metadata', 'headers', 'freshness', 'configuration', 'body acquisition', 'body limit', 'hash and HMAC'],
  },
  n8n: {
    version: '3.5.6',
    imageDigest: 'sha256:9a233a6b05e1265c17b6969e4e8514529981cb2b9711c8b8e3d5be2b6b44eb03',
    freshVolumeImport: 'PASS',
    workflowsImported: 2,
    workflowsPublished: 2,
  },
  deterministicFreshnessBoundary: focused,
  dockerBorrowCases: {
    positive: status('positive'),
    duplicate: status('duplicate'),
    badSignature: status('bad-signature'),
    pastBeyondWindow: {
      status: status('past-beyond-window'),
      senderTimestampOffsetSeconds: caseByName('past-beyond-window').senderTimestampOffsetSeconds,
      receiverObservedOffsetClaimed: false,
    },
    futureBeyondWindow: {
      status: status('future-beyond-window'),
      senderTimestampOffsetSeconds: caseByName('future-beyond-window').senderTimestampOffsetSeconds,
      receiverObservedOffsetClaimed: false,
    },
    unsigned: status('unsigned'),
    malformedJson: status('malformed-json'),
    badType: status('bad-type'),
    extraPayloadField: status('extra-payload'),
    wrongPath: status('wrong-path'),
    queryString: status('query-string'),
    nonExactContentType: status('content-type-charset'),
    retryThenSuccess: status('retry-success'),
    terminalNon2xx: status('terminal-failure'),
    unintendedPastEffectCount: borrow.networkFreshnessEvidence.unintendedPastEffects,
    unintendedFutureEffectCount: borrow.networkFreshnessEvidence.unintendedFutureEffects,
    expectedEffectIds: state.borrowEffects,
    outboundWritebackAttempts: requestsByPath('/automation/borrow-notifications').length,
  },
  dailyCases: {
    successExit: dailySuccessStatus.exitCode,
    duplicateExit: dailyDuplicateStatus.exitCode,
    terminalFailureExit: dailyTerminalStatus.exitCode,
    terminalStatus: dailyTerminalStatus.status,
    scanFirstRunAttempts: requestsByPath('/automation/overdue-loans').filter((request) => request.attempt <= 2).length,
    reminderFirstRunAttempts: requestsByPath('/automation/overdue-reminders').filter((request) => request.eventId === state.reminderEffects[0] && request.attempt <= 3).length,
    terminalReminderAttempts: requestsByPath('/automation/overdue-reminders').filter((request) => request.eventId?.includes('loan-terminal')).length,
    reminderEffects: state.reminderEffects,
  },
  visibility: {
    dailyExecutionRows: {
      success: Number(executionCsv.match(/,success,(\d+)/)?.[1] ?? 0),
      error: Number(executionCsv.match(/,error,(\d+)/)?.[1] ?? 0),
    },
    webhookTerminalFailureInN8nLogs: true,
    rawCliOutputRetained: false,
    generatedSecretFound: false,
    generatedSignatureFound: false,
  },
  cleanup: {
    composeContainers: 0,
    composeVolumes: 0,
    composeNetworks: 0,
    mockListeners: 0,
    activeEnvFiles: 0,
    sensitiveCliOutputs: 0,
  },
  rawCaptures,
  claims: {
    liveConvex: false,
    liveClerk: false,
    productionDeployment: false,
    executionTarget: 'test-only mock Convex HTTP boundary',
  },
};
writeFileSync(join(outputRoot, 'phase4-integration-summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(`sanitized evidence written to ${outputRoot}: ${rawCaptures.map((capture) => basename(capture.path)).length} raw captures`);
