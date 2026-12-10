import { defineTestApp } from "convex-test";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import * as automation from "../convex/automation";
import {
  borrowNotificationEventId,
  canonicalString,
  overdueReminderEventId,
  SIGNED_BODY_MAX_BYTES,
  sha256Hex,
  signRawBody,
  utf8,
  verifyRawBodySignature,
} from "../convex/automationSigning";
import http from "../convex/http";
import * as loans from "../convex/loans";
import * as notifications from "../convex/notifications";
import * as profiles from "../convex/profiles";
import schema from "../convex/schema";
import * as tools from "../convex/tools";

const TEST_SECRET = "lendloop-test-secret";
const app = defineTestApp({ schema }).defineModules({
  automation,
  http: { default: http },
  loans,
  notifications,
  profiles,
  tools,
});
type TestBackend = ReturnType<typeof app.createTest>;

const listing = {
  name: "Drill",
  category: "Power tools",
  condition: "good" as const,
  description: "Demo drill.",
};

beforeAll(() => {
  process.env.AUTOMATION_SHARED_SECRET = TEST_SECRET;
});

afterAll(() => {
  delete process.env.AUTOMATION_SHARED_SECRET;
  delete process.env.N8N_WEBHOOK_BASE_URL;
});

function utcDateIn(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function ensureProfile(t: TestBackend, subject: string) {
  return await t.withIdentity({ subject }).mutation(app.api.profiles.ensureCurrent, {});
}

async function createToolAndProfiles(t: TestBackend) {
  const owner = await ensureProfile(t, "owner");
  const borrower = await ensureProfile(t, "borrower");
  const toolId = await t
    .withIdentity({ subject: "owner" })
    .mutation(app.api.tools.create, listing);
  return { owner, borrower, toolId };
}

async function signedInit(
  path: string,
  type: string,
  eventId: string,
  payload: object,
  options: {
    timestamp?: number;
    rawBody?: string;
    signedRawBody?: string;
    signature?: string;
  } = {},
): Promise<RequestInit> {
  const timestamp = options.timestamp ?? Math.floor(Date.now() / 1000);
  const rawBody = options.rawBody ?? JSON.stringify({
    version: "1",
    timestamp,
    eventId,
    type,
    payload,
  });
  const signature = options.signature ?? await signRawBody(
    TEST_SECRET,
    String(timestamp),
    eventId,
    "POST",
    path,
    utf8(options.signedRawBody ?? rawBody),
  );
  return {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Timestamp": String(timestamp),
      "X-LendLoop-Event-Id": eventId,
      "X-LendLoop-Signature": signature,
    },
    body: rawBody,
  };
}

async function responseJson(response: Response): Promise<Record<string, unknown>> {
  return await response.json() as Record<string, unknown>;
}

function countedBody(size: number) {
  let consumedBytes = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      consumedBytes += size;
      controller.enqueue(new Uint8Array(size));
      controller.close();
    },
  }, { highWaterMark: 0 });
  return { stream, consumedBytes: () => consumedBytes };
}

function streamInit(headers: Record<string, string>, body: ReadableStream<Uint8Array>): RequestInit {
  return {
    method: "POST",
    headers,
    body: body as unknown as BodyInit,
    duplex: "half",
  } as RequestInit;
}

function scanBodyWithSize(size: number, timestamp: number, eventId: string): string {
  const empty = JSON.stringify({
    version: "1",
    timestamp,
    eventId,
    type: "overdue.scan.request",
    payload: { padding: "" },
  });
  const paddingLength = size - utf8(empty).byteLength;
  if (paddingLength < 0) throw new Error("Requested test body is too small");
  const rawBody = JSON.stringify({
    version: "1",
    timestamp,
    eventId,
    type: "overdue.scan.request",
    payload: { padding: "x".repeat(paddingLength) },
  });
  if (utf8(rawBody).byteLength !== size) throw new Error("Test body size mismatch");
  return rawBody;
}

describe("automation signing", () => {
  test("matches the approved fixed raw-body SHA-256, canonical string, and HMAC vector", async () => {
    const rawBody = '{"version":"1","timestamp":1735689600,"eventId":"overdue-scan:2025-01-01","type":"overdue.scan.request","payload":{}}';
    const hash = await sha256Hex(utf8(rawBody));
    expect(utf8(rawBody)).toHaveLength(117);
    expect(hash).toBe("e3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de");
    expect(canonicalString(
      "1735689600",
      "overdue-scan:2025-01-01",
      "POST",
      "/automation/overdue-loans",
      hash,
    )).toBe(
      "lendloop-v1\n1735689600\noverdue-scan:2025-01-01\nPOST\n/automation/overdue-loans\ne3a1ea2a6cf7d1884d316ce83f18831e25cd63687615d6d6700284edf1f8e9de",
    );
    expect(await signRawBody(
      TEST_SECRET,
      "1735689600",
      "overdue-scan:2025-01-01",
      "POST",
      "/automation/overdue-loans",
      utf8(rawBody),
    )).toBe("v1=8348de5133c127eccd7c7c9277bed82e6b7913f1c0866f615d22a7e712ad04fd");
  });

  test("enforces strict headers, inclusive freshness, path binding, and raw bytes", async () => {
    const now = 1_735_689_600;
    const path = "/automation/overdue-loans";
    const eventId = "overdue-scan:2025-01-01";
    const raw = utf8("{\"payload\":{}}");
    async function verify(timestamp: string, body = raw, signatureOverride?: string) {
      const signature = signatureOverride ?? await signRawBody(
        TEST_SECRET,
        timestamp,
        eventId,
        "POST",
        path,
        raw,
      );
      return await verifyRawBodySignature(
        TEST_SECRET,
        { timestamp, eventId, signature },
        "POST",
        path,
        body,
        now,
      );
    }

    await expect(verify(String(now - 300))).resolves.toMatchObject({ ok: true });
    await expect(verify(String(now + 300))).resolves.toMatchObject({ ok: true });
    await expect(verify(String(now - 301))).resolves.toEqual({ ok: false, code: "STALE_TIMESTAMP" });
    await expect(verify(String(now + 301))).resolves.toEqual({ ok: false, code: "STALE_TIMESTAMP" });
    await expect(verify("01735689600")).resolves.toEqual({ ok: false, code: "INVALID_HEADERS" });
    await expect(verify(` ${now}`)).resolves.toEqual({ ok: false, code: "INVALID_HEADERS" });
    await expect(verify(`+${now}`)).resolves.toEqual({ ok: false, code: "INVALID_HEADERS" });
    await expect(verify(String(now), raw, "V1=" + "0".repeat(64))).resolves.toEqual({
      ok: false,
      code: "INVALID_HEADERS",
    });
    await expect(verify(String(now), raw, "v1=" + "0".repeat(64))).resolves.toEqual({
      ok: false,
      code: "INVALID_SIGNATURE",
    });

    const signed = await signRawBody(TEST_SECRET, String(now), eventId, "POST", path, raw);
    await expect(verifyRawBodySignature(
      TEST_SECRET,
      { timestamp: String(now), eventId, signature: signed },
      "POST",
      path,
      utf8("{ \"payload\": {} }"),
      now,
    )).resolves.toEqual({ ok: false, code: "INVALID_SIGNATURE" });
    await expect(verifyRawBodySignature(
      TEST_SECRET,
      { timestamp: String(now), eventId, signature: signed },
      "POST",
      "/automation/overdue-reminders",
      raw,
      now,
    )).resolves.toEqual({ ok: false, code: "INVALID_SIGNATURE" });
    await expect(verifyRawBodySignature(
      TEST_SECRET,
      { timestamp: String(now), eventId: "bad\nevent", signature: signed },
      "POST",
      path,
      raw,
      now,
    )).resolves.toEqual({ ok: false, code: "INVALID_HEADERS" });
    await expect(verifyRawBodySignature(
      TEST_SECRET,
      { timestamp: String(now), eventId: "", signature: signed },
      "POST",
      path,
      raw,
      now,
    )).resolves.toEqual({ ok: false, code: "INVALID_HEADERS" });
    await expect(verifyRawBodySignature(
      TEST_SECRET,
      { timestamp: String(now), eventId: "x".repeat(201), signature: signed },
      "POST",
      path,
      raw,
      now,
    )).resolves.toEqual({ ok: false, code: "INVALID_HEADERS" });
  });
});

describe("signed automation HTTP routes", () => {
  test("returns only server-derived overdue loan fields for a valid signed scan", async () => {
    const t = app.createTest();
    const { owner, borrower, toolId } = await createToolAndProfiles(t);
    const overdueLoanId = await t.run(async (ctx) => await ctx.db.insert("loans", {
      toolId,
      ownerProfileId: owner.profileId,
      borrowerProfileId: borrower.profileId,
      startDate: utcDateIn(-4),
      endDate: utcDateIn(-2),
      status: "approved",
      createdAt: 1,
    }));
    await t.run(async (ctx) => {
      await ctx.db.insert("loans", {
        toolId,
        ownerProfileId: owner.profileId,
        borrowerProfileId: borrower.profileId,
        startDate: utcDateIn(1),
        endDate: utcDateIn(2),
        status: "approved",
        createdAt: 2,
      });
      await ctx.db.insert("loans", {
        toolId,
        ownerProfileId: owner.profileId,
        borrowerProfileId: borrower.profileId,
        startDate: utcDateIn(-4),
        endDate: utcDateIn(-2),
        status: "returned",
        createdAt: 3,
        returnedAt: Date.now(),
      });
    });
    const eventId = `overdue-scan:${utcDateIn(0)}`;
    const response = await t.fetch(
      "/automation/overdue-loans",
      await signedInit(
        "/automation/overdue-loans",
        "overdue.scan.request",
        eventId,
        {},
      ),
    );

    expect(response.status).toBe(200);
    expect(await responseJson(response)).toEqual({
      loans: [{
        loanId: overdueLoanId,
        recipientProfileId: borrower.profileId,
        toolName: listing.name,
        endDate: utcDateIn(-2),
      }],
    });
  });

  test("rejects bad signing headers and freshness before consuming oversized streams", async () => {
    const t = app.createTest();
    const now = Math.floor(Date.now() / 1000);
    const eventId = "prevalidation-stream-test";
    const routes = [
      "/automation/overdue-loans",
      "/automation/borrow-notifications",
      "/automation/overdue-reminders",
    ];
    const headerCases: Array<{
      name: string;
      headers: Record<string, string>;
      code: "INVALID_HEADERS" | "STALE_TIMESTAMP";
    }> = [
      {
        name: "missing",
        headers: { "Content-Type": "application/json" },
        code: "INVALID_HEADERS",
      },
      {
        name: "malformed",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": String(now),
          "X-LendLoop-Event-Id": eventId,
          "X-LendLoop-Signature": "v1=abc",
        },
        code: "INVALID_HEADERS",
      },
      {
        name: "stale",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": String(now - 3600),
          "X-LendLoop-Event-Id": eventId,
          "X-LendLoop-Signature": `v1=${"0".repeat(64)}`,
        },
        code: "STALE_TIMESTAMP",
      },
      {
        name: "future",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": String(now + 3600),
          "X-LendLoop-Event-Id": eventId,
          "X-LendLoop-Signature": `v1=${"0".repeat(64)}`,
        },
        code: "STALE_TIMESTAMP",
      },
    ];

    for (const path of routes) {
      for (const headerCase of headerCases) {
        const body = countedBody(SIGNED_BODY_MAX_BYTES + 1);
        const response = await t.fetch(path, streamInit(headerCase.headers, body.stream));
        expect(response.status, `${path} ${headerCase.name}`).toBe(401);
        expect(await responseJson(response)).toEqual({ code: headerCase.code });
        expect(body.consumedBytes(), `${path} ${headerCase.name}`).toBe(0);
      }
    }
    expect(await t.run(async (ctx) => ({
      events: await ctx.db.query("automationEvents").collect(),
      notifications: await ctx.db.query("notifications").collect(),
    }))).toEqual({ events: [], notifications: [] });
  });

  test("streams signed bodies with an exact 65,536-byte limit and rejects empty bodies", async () => {
    const t = app.createTest();
    const path = "/automation/overdue-loans";
    const timestamp = Math.floor(Date.now() / 1000);
    const eventId = "overdue-scan:body-limit";

    const emptyResponse = await t.fetch(path, await signedInit(
      path,
      "overdue.scan.request",
      eventId,
      {},
      { timestamp, rawBody: "" },
    ));
    expect(emptyResponse.status).toBe(400);
    expect(await responseJson(emptyResponse)).toEqual({ code: "EMPTY_BODY" });

    const exactBody = scanBodyWithSize(SIGNED_BODY_MAX_BYTES, timestamp, eventId);
    const exactResponse = await t.fetch(path, await signedInit(
      path,
      "overdue.scan.request",
      eventId,
      {},
      { timestamp, rawBody: exactBody },
    ));
    expect(exactResponse.status).toBe(400);
    expect(await responseJson(exactResponse)).toEqual({ code: "INVALID_PAYLOAD" });

    const oversizedBody = scanBodyWithSize(SIGNED_BODY_MAX_BYTES + 1, timestamp, eventId);
    const oversizedInit = await signedInit(
      path,
      "overdue.scan.request",
      eventId,
      {},
      { timestamp, rawBody: oversizedBody },
    );
    (oversizedInit.headers as Record<string, string>)["Content-Length"] = "1";
    const oversizedResponse = await t.fetch(path, oversizedInit);
    expect(oversizedResponse.status).toBe(413);
    expect(await responseJson(oversizedResponse)).toEqual({ code: "BODY_TOO_LARGE" });
    expect(await t.run(async (ctx) => ({
      events: await ctx.db.query("automationEvents").collect(),
      notifications: await ctx.db.query("notifications").collect(),
    }))).toEqual({ events: [], notifications: [] });
  });

  test("rejects unsigned, malformed, stale, future, reserialized, and mismatched envelopes", async () => {
    const t = app.createTest();
    const path = "/automation/overdue-loans";
    const eventId = `overdue-scan:${utcDateIn(0)}`;
    const now = Math.floor(Date.now() / 1000);
    const safelyStaleTimestamp = now - 3600;
    const safelyFutureTimestamp = now + 3600;

    expect((await t.fetch(path, { method: "GET" })).status).toBe(404);
    expect((await t.fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })).status).toBe(401);
    expect((await t.fetch(path, await signedInit(path, "overdue.scan.request", eventId, {}, {
      signature: "v1=abc",
    }))).status).toBe(401);
    expect((await t.fetch(path, await signedInit(path, "overdue.scan.request", eventId, {}, {
      timestamp: safelyStaleTimestamp,
    }))).status).toBe(401);
    expect((await t.fetch(path, await signedInit(path, "overdue.scan.request", eventId, {}, {
      timestamp: safelyFutureTimestamp,
    }))).status).toBe(401);
    expect(await t.run(async (ctx) => ({
      events: await ctx.db.query("automationEvents").collect(),
      notifications: await ctx.db.query("notifications").collect(),
    }))).toEqual({ events: [], notifications: [] });

    const compact = JSON.stringify({
      version: "1",
      timestamp: now,
      eventId,
      type: "overdue.scan.request",
      payload: {},
    });
    const pretty = JSON.stringify(JSON.parse(compact), null, 2);
    expect((await t.fetch(path, await signedInit(path, "overdue.scan.request", eventId, {}, {
      timestamp: now,
      rawBody: pretty,
      signedRawBody: compact,
    }))).status).toBe(401);

    const wrongType = await signedInit(path, "wrong.type", eventId, {});
    expect((await t.fetch(path, wrongType)).status).toBe(400);
    const mismatchedBody = JSON.stringify({
      version: "1",
      timestamp: now,
      eventId: "overdue-scan:other",
      type: "overdue.scan.request",
      payload: {},
    });
    expect((await t.fetch(path, await signedInit(path, "overdue.scan.request", eventId, {}, {
      timestamp: now,
      rawBody: mismatchedBody,
    }))).status).toBe(400);
    const extraEnvelope = JSON.stringify({
      version: "1",
      timestamp: now,
      eventId,
      type: "overdue.scan.request",
      payload: {},
      extra: true,
    });
    expect((await t.fetch(path, await signedInit(path, "overdue.scan.request", eventId, {}, {
      timestamp: now,
      rawBody: extraEnvelope,
    }))).status).toBe(400);
    const extraPayload = await signedInit(path, "overdue.scan.request", eventId, { extra: true });
    expect((await t.fetch(path, extraPayload)).status).toBe(400);
    expect((await t.fetch(`${path}?query=forbidden`, await signedInit(
      path,
      "overdue.scan.request",
      eventId,
      {},
    ))).status).toBe(400);
    const wrongContentType = await signedInit(path, "overdue.scan.request", eventId, {});
    (wrongContentType.headers as Record<string, string>)["Content-Type"] = "application/json; charset=utf-8";
    expect((await t.fetch(path, wrongContentType)).status).toBe(400);
  });

  test("rejects every Content-Encoding before effects on all signed routes", async () => {
    const t = app.createTest();
    const { owner, borrower, toolId } = await createToolAndProfiles(t);
    const { overdueLoanId, sourceEventId } = await t.run(async (ctx) => {
      const borrowLoanId = await ctx.db.insert("loans", {
        toolId,
        ownerProfileId: owner.profileId,
        borrowerProfileId: borrower.profileId,
        startDate: utcDateIn(2),
        endDate: utcDateIn(3),
        status: "pending",
        createdAt: 1,
      });
      const sourceEventId = automation.outboundBorrowEventId(borrowLoanId, "pending");
      await ctx.db.insert("automationEvents", {
        eventId: sourceEventId,
        type: "borrow.request.created",
        direction: "outbound",
        loanId: borrowLoanId,
        recipientProfileId: owner.profileId,
        loanStatusSnapshot: "pending",
        processingState: "pending",
        createdAt: 1,
        attemptCount: 0,
      });
      const overdueLoanId = await ctx.db.insert("loans", {
        toolId,
        ownerProfileId: owner.profileId,
        borrowerProfileId: borrower.profileId,
        startDate: utcDateIn(-4),
        endDate: utcDateIn(-2),
        status: "approved",
        createdAt: 2,
      });
      return { overdueLoanId, sourceEventId };
    });
    const borrowEventId = borrowNotificationEventId(sourceEventId);
    const reminderDate = utcDateIn(0);
    const reminderEventId = overdueReminderEventId(overdueLoanId, reminderDate);
    const scanEventId = `overdue-scan:${reminderDate}:content-encoding`;
    const routes = [
      {
        path: "/automation/overdue-loans",
        type: "overdue.scan.request",
        eventId: scanEventId,
        payload: {},
      },
      {
        path: "/automation/borrow-notifications",
        type: "borrow.notification.persist",
        eventId: borrowEventId,
        payload: { sourceEventId },
      },
      {
        path: "/automation/overdue-reminders",
        type: "overdue.reminder.persist",
        eventId: reminderEventId,
        payload: { loanId: overdueLoanId, reminderDate },
      },
    ];
    const encodings = [
      { name: "Content-Encoding", value: "identity" },
      { name: "content-encoding", value: "gzip" },
      { name: "CONTENT-ENCODING", value: "br" },
    ];
    const before = await t.run(async (ctx) => ({
      events: await ctx.db.query("automationEvents").collect(),
      notifications: await ctx.db.query("notifications").collect(),
      loans: await ctx.db.query("loans").collect(),
    }));

    for (const route of routes) {
      for (const encoding of encodings) {
        const init = await signedInit(
          route.path,
          route.type,
          route.eventId,
          route.payload,
        );
        init.headers = {
          ...(init.headers as Record<string, string>),
          [encoding.name]: encoding.value,
        };
        const response = await t.fetch(route.path, init);
        expect(response.status).not.toBe(200);
        expect(await responseJson(response)).toEqual({
          code: "CONTENT_ENCODING_NOT_ALLOWED",
        });
      }
    }

    expect(await t.run(async (ctx) => ({
      events: await ctx.db.query("automationEvents").collect(),
      notifications: await ctx.db.query("notifications").collect(),
      loans: await ctx.db.query("loans").collect(),
    }))).toEqual(before);

    for (const route of routes) {
      const response = await t.fetch(
        route.path,
        await signedInit(route.path, route.type, route.eventId, route.payload),
      );
      expect(response.status).toBe(200);
    }
    const afterPositive = await t.run(async (ctx) => ({
      events: await ctx.db.query("automationEvents").collect(),
      notifications: await ctx.db.query("notifications").collect(),
    }));
    expect(afterPositive.events).toHaveLength(before.events.length + 2);
    expect(afterPositive.notifications).toHaveLength(2);
  });

  test("rejects a validly signed alternate borrow write-back ID before side effects", async () => {
    const t = app.createTest();
    const sourceEventId = "source-event";
    const alternateId = "borrow-notification:alternate";
    const response = await t.fetch(
      "/automation/borrow-notifications",
      await signedInit(
        "/automation/borrow-notifications",
        "borrow.notification.persist",
        alternateId,
        { sourceEventId },
      ),
    );

    expect(response.status).toBe(400);
    expect(await responseJson(response)).toEqual({ code: "EVENT_ID_MISMATCH" });
    expect(await t.run(async (ctx) => await ctx.db.query("automationEvents").collect())).toEqual([]);
    expect(await t.run(async (ctx) => await ctx.db.query("notifications").collect())).toEqual([]);

    const reminderResponse = await t.fetch(
      "/automation/overdue-reminders",
      await signedInit(
        "/automation/overdue-reminders",
        "overdue.reminder.persist",
        "overdue-reminder:alternate",
        { loanId: "opaque-loan", reminderDate: utcDateIn(0) },
      ),
    );
    expect(reminderResponse.status).toBe(400);
    expect(await responseJson(reminderResponse)).toEqual({ code: "EVENT_ID_MISMATCH" });
    expect(await t.run(async (ctx) => await ctx.db.query("automationEvents").collect())).toEqual([]);
  });

  test("persists one server-derived borrow notification under repeated and concurrent calls", async () => {
    const t = app.createTest();
    const { owner, toolId } = await createToolAndProfiles(t);
    const loanId = await t.withIdentity({ subject: "borrower" }).mutation(app.api.loans.request, {
      toolId,
      startDate: utcDateIn(2),
      endDate: utcDateIn(3),
    });
    const sourceEventId = automation.outboundBorrowEventId(loanId, "pending");
    const eventId = borrowNotificationEventId(sourceEventId);
    const call = async () => await t.fetch(
      "/automation/borrow-notifications",
      await signedInit(
        "/automation/borrow-notifications",
        "borrow.notification.persist",
        eventId,
        { sourceEventId },
      ),
    );

    const responses = await Promise.all([call(), call(), call()]);
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    const bodies = await Promise.all(responses.map(responseJson));
    expect(bodies.filter((body) => body.duplicate === false)).toHaveLength(1);
    expect(bodies.filter((body) => body.duplicate === true)).toHaveLength(2);
    await t.withIdentity({ subject: "owner" }).mutation(app.api.loans.approve, { loanId });
    expect(await responseJson(await call())).toEqual({ ok: true, duplicate: true });

    const stored = await t.run(async (ctx) => ({
      notifications: await ctx.db.query("notifications").collect(),
      events: await ctx.db
        .query("automationEvents")
        .withIndex("by_event_id", (index) => index.eq("eventId", eventId))
        .collect(),
    }));
    expect(stored.notifications).toHaveLength(1);
    expect(stored.events).toHaveLength(1);
    expect(stored.notifications[0]).toMatchObject({
      recipientProfileId: owner.profileId,
      loanId,
      toolName: listing.name,
      kind: "borrow_created",
      eventId,
    });
  });

  test("derives a status notification recipient and content from the stored source event", async () => {
    const t = app.createTest();
    const { borrower, toolId } = await createToolAndProfiles(t);
    const loanId = await t.withIdentity({ subject: "borrower" }).mutation(app.api.loans.request, {
      toolId,
      startDate: utcDateIn(2),
      endDate: utcDateIn(3),
    });
    await t.withIdentity({ subject: "owner" }).mutation(app.api.loans.approve, { loanId });
    const sourceEventId = automation.outboundBorrowEventId(loanId, "approved");
    const eventId = borrowNotificationEventId(sourceEventId);
    const response = await t.fetch(
      "/automation/borrow-notifications",
      await signedInit(
        "/automation/borrow-notifications",
        "borrow.notification.persist",
        eventId,
        { sourceEventId },
      ),
    );

    expect(response.status).toBe(200);
    expect(await responseJson(response)).toEqual({ ok: true, duplicate: false });
    expect(await t.run(async (ctx) => await ctx.db.query("notifications").collect()))
      .toMatchObject([{
        recipientProfileId: borrower.profileId,
        loanId,
        toolName: listing.name,
        kind: "borrow_approved",
        eventId,
      }]);
  });

  test("leaves a missing-source borrow ID unreserved for a later valid first attempt", async () => {
    const t = app.createTest();
    const sourceEventId = "borrow-event:later:pending";
    const eventId = borrowNotificationEventId(sourceEventId);
    const call = async () => await t.fetch(
      "/automation/borrow-notifications",
      await signedInit(
        "/automation/borrow-notifications",
        "borrow.notification.persist",
        eventId,
        { sourceEventId },
      ),
    );

    expect((await call()).status).toBe(404);
    expect(await t.run(async (ctx) => await ctx.db.query("automationEvents").collect())).toEqual([]);
  });

  test("makes reminder success duplicate-first after return and invalid-first remains retryable", async () => {
    const t = app.createTest();
    const { owner, borrower, toolId } = await createToolAndProfiles(t);
    const loanId = await t.run(async (ctx) => await ctx.db.insert("loans", {
      toolId,
      ownerProfileId: owner.profileId,
      borrowerProfileId: borrower.profileId,
      startDate: utcDateIn(-4),
      endDate: utcDateIn(-2),
      status: "returned",
      createdAt: 1,
      returnedAt: Date.now(),
    }));
    const reminderDate = utcDateIn(0);
    const eventId = overdueReminderEventId(loanId, reminderDate);
    const call = async () => await t.fetch(
      "/automation/overdue-reminders",
      await signedInit(
        "/automation/overdue-reminders",
        "overdue.reminder.persist",
        eventId,
        { loanId, reminderDate },
      ),
    );

    expect((await call()).status).toBe(409);
    expect(await t.run(async (ctx) => await ctx.db.query("automationEvents").collect())).toEqual([]);
    expect(await t.run(async (ctx) => await ctx.db.query("notifications").collect())).toEqual([]);

    await t.run(async (ctx) => {
      await ctx.db.patch("loans", loanId, { status: "approved", returnedAt: undefined });
    });
    const firstResponses = await Promise.all([call(), call()]);
    expect(firstResponses.map((response) => response.status)).toEqual([200, 200]);
    const firstBodies = await Promise.all(firstResponses.map(responseJson));
    expect(firstBodies.filter((body) => body.duplicate === false)).toHaveLength(1);
    expect(firstBodies.filter((body) => body.duplicate === true)).toHaveLength(1);

    await t.run(async (ctx) => {
      await ctx.db.patch("loans", loanId, { status: "returned", returnedAt: Date.now() });
    });
    expect(await responseJson(await call())).toEqual({ ok: true, duplicate: true });
    const stored = await t.run(async (ctx) => ({
      notifications: await ctx.db.query("notifications").collect(),
      events: await ctx.db
        .query("automationEvents")
        .withIndex("by_event_id", (index) => index.eq("eventId", eventId))
        .collect(),
    }));
    expect(stored.notifications).toHaveLength(1);
    expect(stored.events).toHaveLength(1);
    expect(stored.notifications[0]).toMatchObject({
      recipientProfileId: borrower.profileId,
      kind: "overdue_reminder",
      loanId,
      eventId,
    });
  });
});

describe("loan automation events and delivery state", () => {
  test("commits stable recipient-scoped source events for creation and each status transition", async () => {
    const t = app.createTest();
    const { owner, borrower, toolId } = await createToolAndProfiles(t);
    const ownerActor = t.withIdentity({ subject: "owner" });
    const borrowerActor = t.withIdentity({ subject: "borrower" });
    const loanId = await borrowerActor.mutation(app.api.loans.request, {
      toolId,
      startDate: utcDateIn(2),
      endDate: utcDateIn(3),
    });
    await ownerActor.mutation(app.api.loans.approve, { loanId });
    await ownerActor.mutation(app.api.loans.markReturned, { loanId });
    const declinedLoanId = await borrowerActor.mutation(app.api.loans.request, {
      toolId,
      startDate: utcDateIn(4),
      endDate: utcDateIn(5),
    });
    await ownerActor.mutation(app.api.loans.decline, { loanId: declinedLoanId });

    const events = await t.run(async (ctx) => await ctx.db.query("automationEvents").collect());
    expect(events).toHaveLength(5);
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({
        eventId: automation.outboundBorrowEventId(loanId, "pending"),
        type: "borrow.request.created",
        recipientProfileId: owner.profileId,
        loanStatusSnapshot: "pending",
        processingState: "pending",
      }),
      expect.objectContaining({
        eventId: automation.outboundBorrowEventId(loanId, "approved"),
        type: "borrow.request.status_changed",
        recipientProfileId: borrower.profileId,
        loanStatusSnapshot: "approved",
      }),
      expect.objectContaining({
        eventId: automation.outboundBorrowEventId(loanId, "returned"),
        recipientProfileId: borrower.profileId,
        loanStatusSnapshot: "returned",
      }),
      expect.objectContaining({
        eventId: automation.outboundBorrowEventId(declinedLoanId, "declined"),
        recipientProfileId: borrower.profileId,
        loanStatusSnapshot: "declined",
      }),
    ]));
    expect(Object.keys(automation.borrowWebhookPayload({
      loanId,
      recipientProfileId: owner.profileId,
      toolName: listing.name,
      startDate: utcDateIn(2),
      endDate: utcDateIn(3),
      status: "pending",
    })).sort()).toEqual([
      "endDate",
      "loanId",
      "recipientProfileId",
      "startDate",
      "status",
      "toolName",
    ]);
  });

  test("sends the exact minimal signed envelope and records successful delivery", async () => {
    const t = app.createTest();
    const { owner, toolId } = await createToolAndProfiles(t);
    const loanId = await t.withIdentity({ subject: "borrower" }).mutation(app.api.loans.request, {
      toolId,
      startDate: utcDateIn(2),
      endDate: utcDateIn(3),
    });
    const eventId = automation.outboundBorrowEventId(loanId, "pending");
    process.env.N8N_WEBHOOK_BASE_URL = "https://n8n.example/";
    let captured: { url: string; init?: RequestInit } | undefined;
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      captured = { url: String(input), init };
      return new Response(null, { status: 204 });
    });

    try {
      await t.action(app.internal.automation.deliverBorrowEvent, { eventId });
    } finally {
      vi.unstubAllGlobals();
      delete process.env.N8N_WEBHOOK_BASE_URL;
    }

    expect(captured?.url).toBe("https://n8n.example/webhook/lendloop-borrow-request");
    const rawBody = String(captured?.init?.body);
    const envelope = JSON.parse(rawBody) as Record<string, unknown>;
    expect(Object.keys(envelope)).toEqual(["version", "timestamp", "eventId", "type", "payload"]);
    expect(envelope).toMatchObject({
      version: "1",
      eventId,
      type: "borrow.request.created",
      payload: {
        loanId,
        recipientProfileId: owner.profileId,
        toolName: listing.name,
        startDate: utcDateIn(2),
        endDate: utcDateIn(3),
        status: "pending",
      },
    });
    expect(Object.keys(envelope.payload as object)).toEqual([
      "loanId",
      "recipientProfileId",
      "toolName",
      "startDate",
      "endDate",
      "status",
    ]);
    const headers = new Headers(captured?.init?.headers);
    await expect(verifyRawBodySignature(
      TEST_SECRET,
      {
        timestamp: headers.get("X-LendLoop-Timestamp"),
        eventId: headers.get("X-LendLoop-Event-Id"),
        signature: headers.get("X-LendLoop-Signature"),
      },
      "POST",
      "/webhook/lendloop-borrow-request",
      utf8(rawBody),
      envelope.timestamp as number,
    )).resolves.toMatchObject({ ok: true, eventId });
    const stored = await t.run(async (ctx) => await ctx.db
      .query("automationEvents")
      .withIndex("by_event_id", (index) => index.eq("eventId", eventId))
      .first());
    expect(stored).toMatchObject({
      processingState: "succeeded",
      attemptCount: 1,
      outcome: "delivered",
    });
  });

  test("records delivery failure without rolling back the loan and remains retryable", async () => {
    const t = app.createTest();
    const { toolId } = await createToolAndProfiles(t);
    const loanId = await t.withIdentity({ subject: "borrower" }).mutation(app.api.loans.request, {
      toolId,
      startDate: utcDateIn(2),
      endDate: utcDateIn(3),
    });
    const eventId = automation.outboundBorrowEventId(loanId, "pending");
    process.env.N8N_WEBHOOK_BASE_URL = "https://unreachable.example";
    vi.stubGlobal("fetch", async () => {
      throw new Error("simulated network failure");
    });

    vi.useFakeTimers();
    try {
      await t.finishAllScheduledFunctions(vi.runAllTimers);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      delete process.env.N8N_WEBHOOK_BASE_URL;
    }

    const stored = await t.run(async (ctx) => ({
      loan: await ctx.db.get("loans", loanId),
      event: await ctx.db
        .query("automationEvents")
        .withIndex("by_event_id", (index) => index.eq("eventId", eventId))
        .first(),
    }));
    expect(stored.loan).toMatchObject({ status: "pending" });
    expect(stored.event).toMatchObject({
      processingState: "failed",
      attemptCount: 3,
      outcome: "network_error",
    });
  });
});
