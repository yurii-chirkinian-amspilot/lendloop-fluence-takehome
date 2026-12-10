import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const parse = (path) => JSON.parse(readFileSync(path, 'utf8'));
const borrow = parse('n8n/workflows/borrow-request-notification.json');
const daily = parse('n8n/workflows/daily-overdue-reminder.json');
const compose = readFileSync('docker-compose.yml', 'utf8');
const contract = readFileSync('orchestration/handoffs/developer-phase4-automation-contract.md');

assert.equal(createHash('sha256').update(contract).digest('hex'), '08b3c4091b400918ad736f0c4f3a874b0d430ef9179e692ddbf3d2c348bcf0b3');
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
  for (const node of workflow.nodes.filter((candidate) => candidate.type === 'n8n-nodes-base.httpRequest')) {
    assert.equal(node.typeVersion, 4.5);
    assert.equal(node.parameters.method, 'POST');
    assert.equal(node.parameters.contentType, 'raw');
    assert.equal(node.parameters.rawContentType, 'application/json');
    assert.equal(node.parameters.body, '={{ $json.rawBody }}');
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
for (const seam of ['getBinaryDataBuffer', "headers['content-type'] !== 'application/json'", 'Math.abs(now - timestamp) > 300', "'/webhook/lendloop-borrow-request'", 'timingSafeEqual', "signatureHeader.slice(3), 'hex'", 'JSON.parse(rawText)', "['version', 'timestamp', 'eventId', 'type', 'payload']", "['loanId', 'recipientProfileId', 'toolName', 'startDate', 'endDate', 'status']", 'borrow-notification:']) assert.ok(borrowCode.includes(seam), seam);
assert.ok(borrowCode.indexOf('timingSafeEqual') < borrowCode.indexOf('JSON.parse(rawText)'), 'signature check must precede workflow JSON parsing');

const schedule = daily.nodes.find((node) => node.type === 'n8n-nodes-base.scheduleTrigger');
assert.equal(schedule.typeVersion, 1.4);
assert.deepEqual(schedule.parameters.rule.interval, [{ field: 'cronExpression', expression: '0 0 * * *' }]);
const dailyCode = daily.nodes.filter((node) => node.type === 'n8n-nodes-base.code').map((node) => node.parameters.jsCode).join('\n');
for (const seam of ['overdue-scan:', "type: 'overdue.scan.request'", "payload: {}", "['loanId', 'recipientProfileId', 'toolName', 'endDate']", 'overdue-reminder:', "type: 'overdue.reminder.persist'"]) assert.ok(dailyCode.includes(seam), seam);

const fixedBody = Buffer.from('{"version":"1","timestamp":1735689600,"eventId":"overdue-scan:2025-01-01","type":"overdue.scan.request","payload":{}}');
assert.equal(fixedBody.length, 117);
const fixedHash = createHash('sha256').update(fixedBody).digest('hex');
assert.equal(fixedHash, 'e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de');
const fixedCanonical = ['lendloop-v1', '1735689600', 'overdue-scan:2025-01-01', 'POST', '/automation/overdue-loans', fixedHash].join('\n');
assert.equal('v1=' + createHmac('sha256', 'lendloop-test-secret').update(fixedCanonical).digest('hex'), 'v1=8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd');

console.log('n8n static checks: 2 workflows, pinned image, raw-body verification, exact signing, retries, and fixed vector PASS');
