import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const secret = process.env.AUTOMATION_SHARED_SECRET;
if (!secret) throw new Error('AUTOMATION_SHARED_SECRET is required');
const n8nBase = process.env.N8N_TEST_BASE_URL ?? 'http://127.0.0.1:5678';
const mockBase = process.env.MOCK_CONVEX_TEST_BASE_URL ?? 'http://127.0.0.1:39001';
const evidenceDir = process.env.LENDLOOP_EVIDENCE_DIR;
if (evidenceDir) mkdirSync(join(evidenceDir, 'incoming'), { recursive: true });

const signature = (timestamp, eventId, path, rawBody) => {
  const hash = createHash('sha256').update(rawBody).digest('hex');
  const canonical = ['lendloop-v1', String(timestamp), eventId, 'POST', path, hash].join('\n');
  return 'v1=' + createHmac('sha256', Buffer.from(secret, 'utf8')).update(Buffer.from(canonical, 'utf8')).digest('hex');
};

const envelope = (eventId, timestamp = Math.floor(Date.now() / 1000), overrides = {}) => ({
  version: '1',
  timestamp,
  eventId,
  type: 'borrow.request.created',
  payload: {
    loanId: 'loan-fixture-1',
    recipientProfileId: 'profile-owner-1',
    toolName: 'Fixture drill',
    startDate: '2026-12-11',
    endDate: '2026-12-12',
    status: 'pending',
  },
  ...overrides,
});

const send = async ({ name, eventId, timestamp, body, path = '/webhook/lendloop-borrow-request', signedPath = path, signatureValue, headers = {}, query = '', senderTimestampOffsetSeconds = null }) => {
  const rawBody = typeof body === 'string' ? body : JSON.stringify(body);
  const effectiveTimestamp = timestamp ?? (typeof body === 'object' ? body.timestamp : Math.floor(Date.now() / 1000));
  const requestHeaders = {
    'content-type': 'application/json',
    'x-lendloop-timestamp': String(effectiveTimestamp),
    'x-lendloop-event-id': eventId,
    'x-lendloop-signature': signatureValue ?? signature(effectiveTimestamp, eventId, signedPath, Buffer.from(rawBody)),
    ...headers,
  };
  const response = await fetch(`${n8nBase}${path}${query}`, { method: 'POST', headers: requestHeaders, body: rawBody, signal: AbortSignal.timeout(15000) });
  const responseText = await response.text();
  if (evidenceDir) writeFileSync(join(evidenceDir, 'incoming', `${name}.bin`), rawBody);
  return { name, status: response.status, senderTimestampOffsetSeconds, responseBodySha256: createHash('sha256').update(responseText).digest('hex'), requestByteLength: Buffer.byteLength(rawBody), requestBodySha256: createHash('sha256').update(rawBody).digest('hex') };
};

const results = [];
const now = Math.floor(Date.now() / 1000);

const positiveId = 'borrow-event:loan-fixture-1:pending';
const positiveBody = envelope(positiveId, now);
results.push(await send({ name: 'positive', eventId: positiveId, timestamp: now, body: positiveBody }));
assert.equal(results.at(-1).status, 200);
results.push(await send({ name: 'duplicate', eventId: positiveId, timestamp: now, body: positiveBody }));
assert.equal(results.at(-1).status, 200);

results.push(await send({ name: 'bad-signature', eventId: positiveId, timestamp: now, body: positiveBody, signatureValue: `v1=${'0'.repeat(64)}` }));
const safelyBeyondWindowSeconds = 3600;
const pastBeyondId = 'borrow-event:loan-past-beyond-window:pending';
results.push(await send({ name: 'past-beyond-window', eventId: pastBeyondId, timestamp: now - safelyBeyondWindowSeconds, body: envelope(pastBeyondId, now - safelyBeyondWindowSeconds), senderTimestampOffsetSeconds: -safelyBeyondWindowSeconds }));
const futureBeyondId = 'borrow-event:loan-future-beyond-window:pending';
results.push(await send({ name: 'future-beyond-window', eventId: futureBeyondId, timestamp: now + safelyBeyondWindowSeconds, body: envelope(futureBeyondId, now + safelyBeyondWindowSeconds), senderTimestampOffsetSeconds: safelyBeyondWindowSeconds }));

const unsignedBody = JSON.stringify(envelope('borrow-event:loan-unsigned:pending', now));
const unsignedResponse = await fetch(`${n8nBase}/webhook/lendloop-borrow-request`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: unsignedBody });
results.push({ name: 'unsigned', status: unsignedResponse.status, requestByteLength: Buffer.byteLength(unsignedBody), requestBodySha256: createHash('sha256').update(unsignedBody).digest('hex') });

results.push(await send({ name: 'malformed-json', eventId: 'borrow-event:loan-malformed:pending', timestamp: now, body: '{"version":' }));
const invalidTypeId = 'borrow-event:loan-type:pending';
results.push(await send({ name: 'bad-type', eventId: invalidTypeId, timestamp: now, body: envelope(invalidTypeId, now, { type: 'borrow.request.unknown' }) }));
const extraPayloadId = 'borrow-event:loan-extra:pending';
const extraPayloadBody = envelope(extraPayloadId, now);
extraPayloadBody.payload.extra = 'rejected';
results.push(await send({ name: 'extra-payload', eventId: extraPayloadId, timestamp: now, body: extraPayloadBody }));
results.push(await send({ name: 'wrong-path', eventId: 'borrow-event:loan-path:pending', timestamp: now, body: envelope('borrow-event:loan-path:pending', now), path: '/webhook/not-lendloop', signedPath: '/webhook/not-lendloop' }));
results.push(await send({ name: 'query-string', eventId: 'borrow-event:loan-query:pending', timestamp: now, body: envelope('borrow-event:loan-query:pending', now), query: '?unexpected=1' }));
results.push(await send({ name: 'content-type-charset', eventId: 'borrow-event:loan-content:pending', timestamp: now, body: envelope('borrow-event:loan-content:pending', now), headers: { 'content-type': 'application/json; charset=utf-8' } }));

for (const result of results.filter((entry) => !['positive', 'duplicate'].includes(entry.name))) assert.ok(result.status >= 400, `${result.name} unexpectedly returned ${result.status}`);

const retryId = 'borrow-event:loan-retry-twice:pending';
const retryTimestamp = Math.floor(Date.now() / 1000);
results.push(await send({ name: 'retry-success', eventId: retryId, timestamp: retryTimestamp, body: envelope(retryId, retryTimestamp) }));
assert.equal(results.at(-1).status, 200);
const terminalTimestamp = Math.floor(Date.now() / 1000);
const terminalId = 'borrow-event:loan-terminal-failure:pending';
results.push(await send({ name: 'terminal-failure', eventId: terminalId, timestamp: terminalTimestamp, body: envelope(terminalId, terminalTimestamp) }));
assert.ok(results.at(-1).status >= 500);

const stateResponse = await fetch(`${mockBase}/test/state`);
assert.equal(stateResponse.status, 200);
const state = await stateResponse.json();
assert.deepEqual(state.borrowEffects, [
  `borrow-notification:${positiveId}`,
  `borrow-notification:${retryId}`,
]);
const rejectedNames = ['bad-signature', 'past-beyond-window', 'future-beyond-window', 'unsigned', 'malformed-json', 'bad-type', 'extra-payload', 'wrong-path', 'query-string', 'content-type-charset'];
assert.ok(rejectedNames.every((name) => results.find((result) => result.name === name).status >= 400));
const borrowRequests = state.requests.filter((request) => request.path === '/automation/borrow-notifications');
assert.equal(borrowRequests.length, 8);
assert.ok(borrowRequests.every((request) => request.signatureValid));
assert.equal(borrowRequests.filter((request) => request.eventId === `borrow-notification:${retryId}`).length, 3);
assert.equal(borrowRequests.filter((request) => request.eventId === `borrow-notification:${terminalId}`).length, 3);
assert.equal(borrowRequests.filter((request) => request.eventId === `borrow-notification:${futureBeyondId}`).length, 0);
assert.equal(borrowRequests.filter((request) => request.eventId === `borrow-notification:${pastBeyondId}`).length, 0);

const summary = {
  networkFreshnessEvidence: {
    purpose: 'safely beyond-window rejection only; exact 300/301 boundaries are proven by freshness-boundary.mjs',
    senderOffsetsSeconds: [-safelyBeyondWindowSeconds, safelyBeyondWindowSeconds],
    receiverObservedOffsetsClaimed: false,
    unintendedFutureEffects: 0,
    unintendedPastEffects: 0,
  },
  cases: results,
  borrowEffects: state.borrowEffects,
  outboundBorrowRequests: borrowRequests,
};
if (evidenceDir) writeFileSync(join(evidenceDir, 'borrow-summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
