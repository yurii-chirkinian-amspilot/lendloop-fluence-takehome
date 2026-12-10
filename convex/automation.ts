/// <reference types="node" />

import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import {
  httpAction,
  internalAction,
  internalMutation,
  internalQuery,
  type ActionCtx,
  type MutationCtx,
} from "./_generated/server";
import {
  borrowNotificationEventId,
  overdueReminderEventId,
  prevalidateSigningHeaders,
  SIGNED_BODY_MAX_BYTES,
  signRawBody,
  utf8,
  verifyPrevalidatedRawBodySignature,
} from "./automationSigning";
import { currentUtcDate, isUtcCalendarDate } from "./policy";
import { loanStatus } from "./schema";

const BORROW_WEBHOOK_PATH = "/webhook/lendloop-borrow-request";
const OVERDUE_LOANS_PATH = "/automation/overdue-loans";
const BORROW_NOTIFICATIONS_PATH = "/automation/borrow-notifications";
const OVERDUE_REMINDERS_PATH = "/automation/overdue-reminders";
const MAX_DELIVERY_ATTEMPTS = 3;

type LoanStatus = "pending" | "approved" | "declined" | "returned";
type NotificationKind =
  | "borrow_created"
  | "borrow_approved"
  | "borrow_declined"
  | "borrow_returned"
  | "overdue_reminder";

type WritebackResult =
  | { ok: true; duplicate: boolean }
  | {
      ok: false;
      code:
        | "EVENT_ID_CONFLICT"
        | "SOURCE_EVENT_NOT_FOUND"
        | "SOURCE_EVENT_INVALID"
        | "LOAN_NOT_FOUND"
        | "TOOL_NOT_FOUND"
        | "INVALID_REMINDER_DATE"
        | "LOAN_NOT_OVERDUE";
    };

const writebackResult = v.union(
  v.object({ ok: v.literal(true), duplicate: v.boolean() }),
  v.object({
    ok: v.literal(false),
    code: v.union(
      v.literal("EVENT_ID_CONFLICT"),
      v.literal("SOURCE_EVENT_NOT_FOUND"),
      v.literal("SOURCE_EVENT_INVALID"),
      v.literal("LOAN_NOT_FOUND"),
      v.literal("TOOL_NOT_FOUND"),
      v.literal("INVALID_REMINDER_DATE"),
      v.literal("LOAN_NOT_OVERDUE"),
    ),
  }),
);

export function outboundBorrowEventId(loanId: string, status: LoanStatus): string {
  return `borrow-event:${loanId}:${status}`;
}

export function borrowWebhookPayload(input: {
  loanId: string;
  recipientProfileId: string;
  toolName: string;
  startDate: string;
  endDate: string;
  status: LoanStatus;
}) {
  return {
    loanId: input.loanId,
    recipientProfileId: input.recipientProfileId,
    toolName: input.toolName,
    startDate: input.startDate,
    endDate: input.endDate,
    status: input.status,
  };
}

export async function storeOutboundBorrowEvent(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  recipientProfileId: Id<"profiles">,
  status: LoanStatus,
): Promise<string> {
  const eventId = outboundBorrowEventId(loanId, status);
  await ctx.db.insert("automationEvents", {
    eventId,
    type: status === "pending" ? "borrow.request.created" : "borrow.request.status_changed",
    direction: "outbound",
    loanId,
    recipientProfileId,
    loanStatusSnapshot: status,
    processingState: "pending",
    createdAt: Date.now(),
    attemptCount: 0,
  });
  await ctx.scheduler.runAfter(0, internal.automation.deliverBorrowEvent, { eventId });
  return eventId;
}

const outboundEventData = v.object({
  eventId: v.string(),
  type: v.string(),
  loanId: v.id("loans"),
  recipientProfileId: v.id("profiles"),
  toolName: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatus,
  processingState: v.union(v.literal("pending"), v.literal("succeeded"), v.literal("failed")),
  attemptCount: v.number(),
});

export const loadOutboundEvent = internalQuery({
  args: { eventId: v.string() },
  returns: v.union(v.null(), outboundEventData),
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_event_id", (index) => index.eq("eventId", eventId))
      .first();
    if (
      event === null ||
      event.direction !== "outbound" ||
      event.loanId === undefined ||
      event.recipientProfileId === undefined ||
      event.loanStatusSnapshot === undefined
    ) {
      return null;
    }
    const loan = await ctx.db.get("loans", event.loanId);
    if (loan === null) return null;
    const tool = await ctx.db.get("tools", loan.toolId);
    if (tool === null) return null;
    return {
      eventId: event.eventId,
      type: event.type,
      loanId: loan._id,
      recipientProfileId: event.recipientProfileId,
      toolName: tool.name,
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: event.loanStatusSnapshot,
      processingState: event.processingState,
      attemptCount: event.attemptCount ?? 0,
    };
  },
});

export const recordDeliveryResult = internalMutation({
  args: {
    eventId: v.string(),
    succeeded: v.boolean(),
    outcome: v.string(),
  },
  returns: v.object({ retry: v.boolean(), attemptCount: v.number() }),
  handler: async (ctx, { eventId, succeeded, outcome }) => {
    const event = await ctx.db
      .query("automationEvents")
      .withIndex("by_event_id", (index) => index.eq("eventId", eventId))
      .first();
    if (event === null || event.direction !== "outbound") {
      return { retry: false, attemptCount: 0 };
    }
    if (event.processingState === "succeeded") {
      return { retry: false, attemptCount: event.attemptCount ?? 0 };
    }
    const attemptCount = (event.attemptCount ?? 0) + 1;
    await ctx.db.patch("automationEvents", event._id, {
      processingState: succeeded ? "succeeded" : "failed",
      processedAt: succeeded ? Date.now() : undefined,
      lastAttemptAt: Date.now(),
      attemptCount,
      outcome,
    });
    return {
      retry: !succeeded && attemptCount < MAX_DELIVERY_ATTEMPTS,
      attemptCount,
    };
  },
});

async function recordFailedDelivery(
  ctx: ActionCtx,
  eventId: string,
  outcome: string,
): Promise<void> {
  const result = await ctx.runMutation(internal.automation.recordDeliveryResult, {
    eventId,
    succeeded: false,
    outcome,
  });
  if (result.retry) {
    await ctx.scheduler.runAfter(
      1000 * 2 ** (result.attemptCount - 1),
      internal.automation.deliverBorrowEvent,
      { eventId },
    );
  }
}

export const deliverBorrowEvent = internalAction({
  args: { eventId: v.string() },
  returns: v.null(),
  handler: async (ctx, { eventId }): Promise<null> => {
    const event = await ctx.runQuery(internal.automation.loadOutboundEvent, { eventId });
    if (event === null || event.processingState === "succeeded") return null;

    const secret = process.env.AUTOMATION_SHARED_SECRET;
    const baseUrl = process.env.N8N_WEBHOOK_BASE_URL;
    if (!secret || !baseUrl) {
      await recordFailedDelivery(ctx, eventId, "configuration_error");
      return null;
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const envelope = {
      version: "1",
      timestamp,
      eventId: event.eventId,
      type: event.type,
      payload: borrowWebhookPayload({
        loanId: event.loanId,
        recipientProfileId: event.recipientProfileId,
        toolName: event.toolName,
        startDate: event.startDate,
        endDate: event.endDate,
        status: event.status,
      }),
    };
    const rawBody = JSON.stringify(envelope);
    const signature = await signRawBody(
      secret,
      String(timestamp),
      event.eventId,
      "POST",
      BORROW_WEBHOOK_PATH,
      utf8(rawBody),
    );

    let response: Response;
    try {
      response = await fetch(`${baseUrl.replace(/\/$/, "")}${BORROW_WEBHOOK_PATH}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": String(timestamp),
          "X-LendLoop-Event-Id": event.eventId,
          "X-LendLoop-Signature": signature,
        },
        body: rawBody,
      });
    } catch {
      await recordFailedDelivery(ctx, eventId, "network_error");
      return null;
    }

    if (!response.ok) {
      await recordFailedDelivery(ctx, eventId, `http_${response.status}`);
      return null;
    }
    await ctx.runMutation(internal.automation.recordDeliveryResult, {
      eventId,
      succeeded: true,
      outcome: "delivered",
    });
    return null;
  },
});

function notificationKindForStatus(status: LoanStatus): NotificationKind {
  if (status === "pending") return "borrow_created";
  if (status === "approved") return "borrow_approved";
  if (status === "declined") return "borrow_declined";
  return "borrow_returned";
}

function isExpectedSourceEvent(event: Doc<"automationEvents">, loan: Doc<"loans">): boolean {
  if (
    event.direction !== "outbound" ||
    event.loanId !== loan._id ||
    event.recipientProfileId === undefined ||
    event.loanStatusSnapshot === undefined
  ) {
    return false;
  }
  const expectedType = event.loanStatusSnapshot === "pending"
    ? "borrow.request.created"
    : "borrow.request.status_changed";
  const expectedRecipient = event.loanStatusSnapshot === "pending"
    ? loan.ownerProfileId
    : loan.borrowerProfileId;
  return event.type === expectedType && event.recipientProfileId === expectedRecipient;
}

async function existingWriteback(
  ctx: MutationCtx,
  eventId: string,
  expectedType: string,
): Promise<WritebackResult | null> {
  const existing = await ctx.db
    .query("automationEvents")
    .withIndex("by_event_id", (index) => index.eq("eventId", eventId))
    .first();
  if (existing === null) return null;
  if (
    existing.direction === "inbound" &&
    existing.type === expectedType &&
    existing.processingState === "succeeded"
  ) {
    return { ok: true, duplicate: true };
  }
  return { ok: false, code: "EVENT_ID_CONFLICT" };
}

export const persistBorrowNotification = internalMutation({
  args: { eventId: v.string(), sourceEventId: v.string() },
  returns: writebackResult,
  handler: async (ctx, { eventId, sourceEventId }): Promise<WritebackResult> => {
    const duplicate = await existingWriteback(ctx, eventId, "borrow.notification.persist");
    if (duplicate !== null) return duplicate;

    const source = await ctx.db
      .query("automationEvents")
      .withIndex("by_event_id", (index) => index.eq("eventId", sourceEventId))
      .first();
    if (source === null) return { ok: false, code: "SOURCE_EVENT_NOT_FOUND" };
    if (source.loanId === undefined) return { ok: false, code: "SOURCE_EVENT_INVALID" };
    const loan = await ctx.db.get("loans", source.loanId);
    if (loan === null) return { ok: false, code: "LOAN_NOT_FOUND" };
    if (!isExpectedSourceEvent(source, loan)) {
      return { ok: false, code: "SOURCE_EVENT_INVALID" };
    }
    const tool = await ctx.db.get("tools", loan.toolId);
    if (tool === null) return { ok: false, code: "TOOL_NOT_FOUND" };
    const kind = notificationKindForStatus(source.loanStatusSnapshot!);
    const now = Date.now();
    await ctx.db.insert("notifications", {
      recipientProfileId: source.recipientProfileId!,
      kind,
      loanId: loan._id,
      toolName: tool.name,
      eventId,
      createdAt: now,
    });
    await ctx.db.insert("automationEvents", {
      eventId,
      type: "borrow.notification.persist",
      direction: "inbound",
      loanId: loan._id,
      recipientProfileId: source.recipientProfileId,
      sourceEventId,
      loanStatusSnapshot: source.loanStatusSnapshot,
      processingState: "succeeded",
      createdAt: now,
      processedAt: now,
      outcome: "notification_created",
    });
    return { ok: true, duplicate: false };
  },
});

export const listOverdue = internalQuery({
  args: { today: v.string() },
  returns: v.array(v.object({
    loanId: v.id("loans"),
    recipientProfileId: v.id("profiles"),
    toolName: v.string(),
    endDate: v.string(),
  })),
  handler: async (ctx, { today }) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end_date", (index) =>
        index.eq("status", "approved").lt("endDate", today),
      )
      .collect();
    const result = [];
    for (const loan of loans) {
      if (loan.returnedAt !== undefined) continue;
      const tool = await ctx.db.get("tools", loan.toolId);
      if (tool === null) continue;
      result.push({
        loanId: loan._id,
        recipientProfileId: loan.borrowerProfileId,
        toolName: tool.name,
        endDate: loan.endDate,
      });
    }
    return result;
  },
});

export const persistOverdueReminder = internalMutation({
  args: {
    eventId: v.string(),
    loanId: v.string(),
    reminderDate: v.string(),
  },
  returns: writebackResult,
  handler: async (ctx, { eventId, loanId, reminderDate }): Promise<WritebackResult> => {
    const duplicate = await existingWriteback(ctx, eventId, "overdue.reminder.persist");
    if (duplicate !== null) return duplicate;

    if (reminderDate !== currentUtcDate(Date.now())) {
      return { ok: false, code: "INVALID_REMINDER_DATE" };
    }
    const normalizedLoanId = ctx.db.normalizeId("loans", loanId);
    if (normalizedLoanId === null) return { ok: false, code: "LOAN_NOT_FOUND" };
    const loan = await ctx.db.get("loans", normalizedLoanId);
    if (loan === null) return { ok: false, code: "LOAN_NOT_FOUND" };
    if (
      loan.status !== "approved" ||
      loan.returnedAt !== undefined ||
      loan.endDate >= reminderDate
    ) {
      return { ok: false, code: "LOAN_NOT_OVERDUE" };
    }
    const tool = await ctx.db.get("tools", loan.toolId);
    if (tool === null) return { ok: false, code: "TOOL_NOT_FOUND" };
    const now = Date.now();
    await ctx.db.insert("notifications", {
      recipientProfileId: loan.borrowerProfileId,
      kind: "overdue_reminder",
      loanId: loan._id,
      toolName: tool.name,
      eventId,
      createdAt: now,
    });
    await ctx.db.insert("automationEvents", {
      eventId,
      type: "overdue.reminder.persist",
      direction: "inbound",
      loanId: loan._id,
      recipientProfileId: loan.borrowerProfileId,
      processingState: "succeeded",
      createdAt: now,
      processedAt: now,
      outcome: "reminder_created",
    });
    return { ok: true, duplicate: false };
  },
});

function jsonResponse(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function isExactObject(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

type BoundedBodyResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; code: "EMPTY_BODY" | "BODY_TOO_LARGE" | "INVALID_BODY" };

async function readBoundedRawBody(request: Request): Promise<BoundedBodyResult> {
  if (request.body === null) return { ok: false, code: "EMPTY_BODY" };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength === 0) continue;
      if (size + value.byteLength > SIGNED_BODY_MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, code: "BODY_TOO_LARGE" };
      }
      chunks.push(value.slice());
      size += value.byteLength;
    }
  } catch {
    return { ok: false, code: "INVALID_BODY" };
  } finally {
    reader.releaseLock();
  }
  if (size === 0) return { ok: false, code: "EMPTY_BODY" };
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}

async function verifiedEnvelope(
  request: Request,
  path: string,
  type: string,
): Promise<
  | { ok: true; envelope: Record<string, unknown> }
  | { ok: false; response: Response }
> {
  const url = new URL(request.url);
  if (
    request.method !== "POST" ||
    url.pathname !== path ||
    url.search !== "" ||
    request.headers.get("content-type") !== "application/json"
  ) {
    return { ok: false, response: jsonResponse(400, { code: "INVALID_REQUEST" }) };
  }
  if (request.headers.has("content-encoding")) {
    return {
      ok: false,
      response: jsonResponse(400, { code: "CONTENT_ENCODING_NOT_ALLOWED" }),
    };
  }
  const prevalidated = prevalidateSigningHeaders(
    {
      timestamp: request.headers.get("x-lendloop-timestamp"),
      eventId: request.headers.get("x-lendloop-event-id"),
      signature: request.headers.get("x-lendloop-signature"),
    },
    Math.floor(Date.now() / 1000),
  );
  if (!prevalidated.ok) {
    return { ok: false, response: jsonResponse(401, { code: prevalidated.code }) };
  }
  const secret = process.env.AUTOMATION_SHARED_SECRET;
  if (!secret) {
    return { ok: false, response: jsonResponse(500, { code: "AUTOMATION_NOT_CONFIGURED" }) };
  }
  const body = await readBoundedRawBody(request);
  if (!body.ok) {
    const status = body.code === "BODY_TOO_LARGE" ? 413 : 400;
    return { ok: false, response: jsonResponse(status, { code: body.code }) };
  }
  const rawBody = body.bytes;
  const verification = await verifyPrevalidatedRawBodySignature(
    secret,
    prevalidated,
    "POST",
    path,
    rawBody,
  );
  if (!verification.ok) {
    return { ok: false, response: jsonResponse(401, { code: verification.code }) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(rawBody));
  } catch {
    return { ok: false, response: jsonResponse(400, { code: "INVALID_ENVELOPE" }) };
  }
  if (
    !isExactObject(parsed, ["version", "timestamp", "eventId", "type", "payload"]) ||
    parsed.version !== "1" ||
    typeof parsed.timestamp !== "number" ||
    !Number.isSafeInteger(parsed.timestamp) ||
    parsed.timestamp !== verification.timestamp ||
    parsed.eventId !== verification.eventId ||
    parsed.type !== type
  ) {
    return { ok: false, response: jsonResponse(400, { code: "INVALID_ENVELOPE" }) };
  }
  return { ok: true, envelope: parsed };
}

function responseForWriteback(result: WritebackResult): Response {
  if (result.ok) return jsonResponse(200, result);
  const status = result.code.endsWith("NOT_FOUND") ? 404 : 409;
  return jsonResponse(status, { code: result.code });
}

export const overdueLoans = httpAction(async (ctx, request) => {
  const verified = await verifiedEnvelope(request, OVERDUE_LOANS_PATH, "overdue.scan.request");
  if (!verified.ok) return verified.response;
  if (!isExactObject(verified.envelope.payload, [])) {
    return jsonResponse(400, { code: "INVALID_PAYLOAD" });
  }
  const loans = await ctx.runQuery(internal.automation.listOverdue, {
    today: currentUtcDate(Date.now()),
  });
  return jsonResponse(200, { loans });
});

export const borrowNotifications = httpAction(async (ctx, request) => {
  const verified = await verifiedEnvelope(
    request,
    BORROW_NOTIFICATIONS_PATH,
    "borrow.notification.persist",
  );
  if (!verified.ok) return verified.response;
  const payload = verified.envelope.payload;
  if (
    !isExactObject(payload, ["sourceEventId"]) ||
    typeof payload.sourceEventId !== "string"
  ) {
    return jsonResponse(400, { code: "INVALID_PAYLOAD" });
  }
  const expectedEventId = borrowNotificationEventId(payload.sourceEventId);
  if (verified.envelope.eventId !== expectedEventId) {
    return jsonResponse(400, { code: "EVENT_ID_MISMATCH" });
  }
  const result = await ctx.runMutation(internal.automation.persistBorrowNotification, {
    eventId: expectedEventId,
    sourceEventId: payload.sourceEventId,
  });
  return responseForWriteback(result);
});

export const overdueReminders = httpAction(async (ctx, request) => {
  const verified = await verifiedEnvelope(
    request,
    OVERDUE_REMINDERS_PATH,
    "overdue.reminder.persist",
  );
  if (!verified.ok) return verified.response;
  const payload = verified.envelope.payload;
  if (
    !isExactObject(payload, ["loanId", "reminderDate"]) ||
    typeof payload.loanId !== "string" ||
    typeof payload.reminderDate !== "string" ||
    !isUtcCalendarDate(payload.reminderDate)
  ) {
    return jsonResponse(400, { code: "INVALID_PAYLOAD" });
  }
  const expectedEventId = overdueReminderEventId(payload.loanId, payload.reminderDate);
  if (verified.envelope.eventId !== expectedEventId) {
    return jsonResponse(400, { code: "EVENT_ID_MISMATCH" });
  }
  const result = await ctx.runMutation(internal.automation.persistOverdueReminder, {
    eventId: expectedEventId,
    loanId: payload.loanId,
    reminderDate: payload.reminderDate,
  });
  return responseForWriteback(result);
});
