import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const secret = process.env.AUTOMATION_SHARED_SECRET;
if (!secret) throw new Error('AUTOMATION_SHARED_SECRET is required');
const port = Number(process.env.MOCK_CONVEX_PORT ?? '3001');
const evidenceDir = process.env.LENDLOOP_EVIDENCE_DIR;
if (evidenceDir) mkdirSync(join(evidenceDir, 'raw'), { recursive: true });

const state = {
  sequence: 0,
  requests: [],
  borrowEffects: new Set(),
  reminderEffects: new Set(),
  attempts: new Map(),
  mode: 'normal',
};

const exactKeys = (value, keys) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
};

const json = (res, status, body) => {
  const encoded = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': encoded.length });
  res.end(encoded);
};

const readBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
};

const verify = (req, rawBody, path) => {
  const timestamp = req.headers['x-lendloop-timestamp'];
  const eventId = req.headers['x-lendloop-event-id'];
  const signature = req.headers['x-lendloop-signature'];
  if (req.method !== 'POST' || req.url !== path || req.headers['content-type'] !== 'application/json') return { ok: false, code: 'INVALID_REQUEST' };
  if (typeof timestamp !== 'string' || !/^(0|[1-9]\d*)$/.test(timestamp) || typeof eventId !== 'string' || !/^[\x20-\x7e]{1,200}$/.test(eventId) || typeof signature !== 'string' || !/^v1=[0-9a-f]{64}$/.test(signature)) return { ok: false, code: 'INVALID_HEADERS' };
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) return { ok: false, code: 'STALE_TIMESTAMP' };
  const bodyHash = createHash('sha256').update(rawBody).digest('hex');
  const canonical = ['lendloop-v1', timestamp, eventId, 'POST', path, bodyHash].join('\n');
  const expected = createHmac('sha256', Buffer.from(secret, 'utf8')).update(Buffer.from(canonical, 'utf8')).digest();
  const supplied = Buffer.from(signature.slice(3), 'hex');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return { ok: false, code: 'INVALID_SIGNATURE' };
  let envelope;
  try { envelope = JSON.parse(rawBody.toString('utf8')); } catch { return { ok: false, code: 'INVALID_ENVELOPE' }; }
  if (!exactKeys(envelope, ['version', 'timestamp', 'eventId', 'type', 'payload']) || envelope.version !== '1' || envelope.timestamp !== Number(timestamp) || envelope.eventId !== eventId) return { ok: false, code: 'INVALID_ENVELOPE' };
  return { ok: true, eventId, envelope, bodyHash };
};

const record = (path, rawBody, verification) => {
  state.sequence += 1;
  const key = `${path}:${verification.eventId ?? 'invalid'}`;
  const attempt = (state.attempts.get(key) ?? 0) + 1;
  state.attempts.set(key, attempt);
  const entry = {
    sequence: state.sequence,
    path,
    eventId: verification.eventId ?? null,
    byteLength: rawBody.length,
    bodySha256: createHash('sha256').update(rawBody).digest('hex'),
    signatureValid: verification.ok,
    attempt,
  };
  state.requests.push(entry);
  if (evidenceDir) {
    const safePath = path.replaceAll('/', '_').replace(/^_/, '');
    writeFileSync(join(evidenceDir, 'raw', `${String(state.sequence).padStart(3, '0')}-${safePath}.bin`), rawBody);
  }
  return entry;
};

const publicState = () => ({
  mode: state.mode,
  borrowEffects: [...state.borrowEffects].sort(),
  reminderEffects: [...state.reminderEffects].sort(),
  requests: state.requests,
});

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/test/state') return json(res, 200, publicState());
  if (req.method === 'POST' && req.url === '/test/reset') {
    state.sequence = 0;
    state.requests.length = 0;
    state.borrowEffects.clear();
    state.reminderEffects.clear();
    state.attempts.clear();
    state.mode = 'normal';
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && req.url?.startsWith('/test/mode/')) {
    state.mode = req.url.slice('/test/mode/'.length);
    return json(res, 200, { ok: true, mode: state.mode });
  }

  const path = req.url ?? '';
  const rawBody = await readBody(req);
  const verification = verify(req, rawBody, path);
  const entry = record(path, rawBody, verification);
  if (!verification.ok) return json(res, 401, { code: verification.code });
  const { envelope, eventId } = verification;

  if (path === '/automation/borrow-notifications') {
    if (envelope.type !== 'borrow.notification.persist' || !exactKeys(envelope.payload, ['sourceEventId']) || eventId !== `borrow-notification:${envelope.payload.sourceEventId}`) return json(res, 400, { code: 'INVALID_PAYLOAD' });
    if (String(envelope.payload.sourceEventId).includes('terminal-failure')) return json(res, 503, { code: 'TEST_TERMINAL_FAILURE' });
    if (String(envelope.payload.sourceEventId).includes('retry-twice') && entry.attempt <= 2) return json(res, 503, { code: 'TEST_RETRY' });
    const duplicate = state.borrowEffects.has(eventId);
    state.borrowEffects.add(eventId);
    return json(res, 200, { ok: true, duplicate });
  }

  if (path === '/automation/overdue-loans') {
    if (envelope.type !== 'overdue.scan.request' || !exactKeys(envelope.payload, [])) return json(res, 400, { code: 'INVALID_PAYLOAD' });
    if (state.mode === 'scan-terminal') return json(res, 503, { code: 'TEST_SCAN_TERMINAL' });
    if (state.mode === 'normal' && entry.attempt === 1) return json(res, 503, { code: 'TEST_SCAN_RETRY' });
    const loanId = state.mode === 'reminder-terminal' ? 'loan-terminal' : 'loan-overdue-1';
    return json(res, 200, { loans: [{ loanId, recipientProfileId: 'profile-borrower-1', toolName: 'Fixture drill', endDate: '2000-01-01' }] });
  }

  if (path === '/automation/overdue-reminders') {
    if (envelope.type !== 'overdue.reminder.persist' || !exactKeys(envelope.payload, ['loanId', 'reminderDate']) || eventId !== `overdue-reminder:${envelope.payload.loanId}:${envelope.payload.reminderDate}`) return json(res, 400, { code: 'INVALID_PAYLOAD' });
    if (envelope.payload.loanId === 'loan-terminal') return json(res, 503, { code: 'TEST_REMINDER_TERMINAL' });
    if (entry.attempt <= 2) return json(res, 503, { code: 'TEST_REMINDER_RETRY' });
    const duplicate = state.reminderEffects.has(eventId);
    state.reminderEffects.add(eventId);
    return json(res, 200, { ok: true, duplicate });
  }

  return json(res, 404, { code: 'NOT_FOUND' });
});

server.listen(port, '0.0.0.0', () => console.log(`mock-convex listening on ${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
