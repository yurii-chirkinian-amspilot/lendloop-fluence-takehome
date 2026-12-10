const encoder = new TextEncoder();
const TIMESTAMP_PATTERN = /^(0|[1-9][0-9]*)$/;
const EVENT_ID_PATTERN = /^[\x20-\x7e]{1,200}$/;
const SIGNATURE_PATTERN = /^v1=([0-9a-f]{64})$/;

export type SigningHeaders = {
  timestamp: string | null;
  eventId: string | null;
  signature: string | null;
};

export type SignatureVerification =
  | { ok: true; timestamp: number; eventId: string }
  | { ok: false; code: "INVALID_HEADERS" | "STALE_TIMESTAMP" | "INVALID_SIGNATURE" };

export function utf8(value: string): Uint8Array {
  return encoder.encode(value);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export function bytesToLowerHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function decodeLowerHex(value: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/.test(value) || value.length % 2 !== 0) return null;
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < value.length; index += 2) {
    bytes[index / 2] = Number.parseInt(value.slice(index, index + 2), 16);
  }
  return bytes;
}

export function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index]! ^ right[index]!;
  }
  return difference === 0;
}

export async function sha256Hex(rawBodyBytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(rawBodyBytes));
  return bytesToLowerHex(new Uint8Array(digest));
}

export function canonicalString(
  timestamp: string,
  eventId: string,
  method: "POST",
  path: string,
  bodyHash: string,
): string {
  return ["lendloop-v1", timestamp, eventId, method, path, bodyHash].join("\n");
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(utf8(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, toArrayBuffer(utf8(message)));
  return bytesToLowerHex(new Uint8Array(digest));
}

export async function signRawBody(
  secret: string,
  timestamp: string,
  eventId: string,
  method: "POST",
  path: string,
  rawBodyBytes: Uint8Array,
): Promise<string> {
  const bodyHash = await sha256Hex(rawBodyBytes);
  const digest = await hmacSha256Hex(
    secret,
    canonicalString(timestamp, eventId, method, path, bodyHash),
  );
  return `v1=${digest}`;
}

export async function verifyRawBodySignature(
  secret: string,
  headers: SigningHeaders,
  method: "POST",
  path: string,
  rawBodyBytes: Uint8Array,
  nowUnixSeconds: number,
): Promise<SignatureVerification> {
  const { timestamp, eventId, signature } = headers;
  if (
    timestamp === null ||
    eventId === null ||
    signature === null ||
    !TIMESTAMP_PATTERN.test(timestamp) ||
    !EVENT_ID_PATTERN.test(eventId)
  ) {
    return { ok: false, code: "INVALID_HEADERS" };
  }
  const signatureMatch = SIGNATURE_PATTERN.exec(signature);
  if (signatureMatch === null) return { ok: false, code: "INVALID_HEADERS" };

  const timestampBigInt = BigInt(timestamp);
  const nowBigInt = BigInt(Math.floor(nowUnixSeconds));
  const difference = nowBigInt >= timestampBigInt
    ? nowBigInt - timestampBigInt
    : timestampBigInt - nowBigInt;
  if (difference > 300n) return { ok: false, code: "STALE_TIMESTAMP" };

  const expectedHeader = await signRawBody(
    secret,
    timestamp,
    eventId,
    method,
    path,
    rawBodyBytes,
  );
  const actualDigest = decodeLowerHex(signatureMatch[1]!);
  const expectedDigest = decodeLowerHex(expectedHeader.slice(3));
  if (
    actualDigest === null ||
    expectedDigest === null ||
    !constantTimeEqual(actualDigest, expectedDigest)
  ) {
    return { ok: false, code: "INVALID_SIGNATURE" };
  }

  const parsedTimestamp = Number(timestampBigInt);
  if (!Number.isSafeInteger(parsedTimestamp)) {
    return { ok: false, code: "INVALID_HEADERS" };
  }
  return { ok: true, timestamp: parsedTimestamp, eventId };
}

export function borrowNotificationEventId(sourceEventId: string): string {
  return `borrow-notification:${sourceEventId}`;
}

export function overdueReminderEventId(loanId: string, reminderDate: string): string {
  return `overdue-reminder:${loanId}:${reminderDate}`;
}
