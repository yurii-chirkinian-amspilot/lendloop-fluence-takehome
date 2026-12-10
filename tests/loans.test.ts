import { ConvexError } from "convex/values";
import { defineTestApp } from "convex-test";
import { describe, expect, test } from "vitest";
import { showRequestForm } from "../app/dashboard/request-visibility";
import * as loans from "../convex/loans";
import * as notifications from "../convex/notifications";
import * as profiles from "../convex/profiles";
import schema from "../convex/schema";
import * as tools from "../convex/tools";

const app = defineTestApp({ schema }).defineModules({
  loans,
  notifications,
  profiles,
  tools,
});
type TestBackend = ReturnType<typeof app.createTest>;

const listing = {
  name: "Ladder",
  category: "Access",
  condition: "good" as const,
  description: "Six-foot step ladder.",
};

async function ensureProfile(t: TestBackend, subject: string) {
  return await t.withIdentity({ subject }).mutation(app.api.profiles.ensureCurrent, {});
}

async function createTool(t: TestBackend, ownerSubject = "owner") {
  const owner = await ensureProfile(t, ownerSubject);
  const toolId = await t
    .withIdentity({ subject: ownerSubject })
    .mutation(app.api.tools.create, listing);
  return { owner, toolId };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  try {
    await promise;
    throw new Error(`Expected ConvexError ${code}`);
  } catch (error) {
    expect(error).toBeInstanceOf(ConvexError);
    if (error instanceof ConvexError) {
      expect(error.data).toMatchObject({ code });
    }
  }
}

describe("borrow requests", () => {
  test("shows the request form for a non-owned tool unavailable today", () => {
    expect(showRequestForm({ isOwner: false, available: false })).toBe(true);
    expect(showRequestForm({ isOwner: true, available: true })).toBe(false);
  });

  test("rejects unauthenticated requests and all invalid UTC date ranges", async () => {
    const t = app.createTest();
    const { toolId } = await createTool(t);
    await ensureProfile(t, "borrower");

    await expectCode(
      t.mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-01-01",
        endDate: "2999-01-02",
      }),
      "UNAUTHENTICATED",
    );
    const borrower = t.withIdentity({ subject: "borrower" });
    await expectCode(
      borrower.mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-1-01",
        endDate: "2999-01-02",
      }),
      "INVALID_DATE",
    );
    await expectCode(
      borrower.mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-02-30",
        endDate: "2999-03-01",
      }),
      "INVALID_DATE",
    );
    await expectCode(
      borrower.mutation(app.api.loans.request, {
        toolId,
        startDate: "2000-01-01",
        endDate: "2000-01-02",
      }),
      "START_IN_PAST",
    );
    await expectCode(
      borrower.mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-01-03",
        endDate: "2999-01-02",
      }),
      "END_BEFORE_START",
    );
    expect(await t.run(async (ctx) => await ctx.db.query("loans").collect())).toEqual([]);
  });

  test("rejects own and deleted tools", async () => {
    const t = app.createTest();
    const { toolId } = await createTool(t);
    await ensureProfile(t, "borrower");

    await expectCode(
      t.withIdentity({ subject: "owner" }).mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-01-01",
        endDate: "2999-01-02",
      }),
      "OWN_TOOL_REQUEST",
    );
    await t
      .withIdentity({ subject: "owner" })
      .mutation(app.api.tools.removeOwn, { toolId });
    await expectCode(
      t.withIdentity({ subject: "borrower" }).mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-01-01",
        endDate: "2999-01-02",
      }),
      "TOOL_DELETED",
    );
  });

  test("uses inclusive overlap checks and lets pending requests coexist", async () => {
    const t = app.createTest();
    const { toolId } = await createTool(t);
    await ensureProfile(t, "borrower-a");
    await ensureProfile(t, "borrower-b");
    const borrowerA = t.withIdentity({ subject: "borrower-a" });
    const borrowerB = t.withIdentity({ subject: "borrower-b" });
    const owner = t.withIdentity({ subject: "owner" });

    const first = await borrowerA.mutation(app.api.loans.request, {
      toolId,
      startDate: "2999-01-10",
      endDate: "2999-01-12",
    });
    const competingPending = await borrowerB.mutation(app.api.loans.request, {
      toolId,
      startDate: "2999-01-12",
      endDate: "2999-01-14",
    });
    await owner.mutation(app.api.loans.approve, { loanId: first });

    await expectCode(
      owner.mutation(app.api.loans.approve, { loanId: competingPending }),
      "DATE_CONFLICT",
    );
    await expectCode(
      borrowerB.mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-01-12",
        endDate: "2999-01-15",
      }),
      "DATE_CONFLICT",
    );
    await expect(
      borrowerB.mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-01-13",
        endDate: "2999-01-15",
      }),
    ).resolves.toBeDefined();
  });

  test("an overdue unreturned loan blocks every future request", async () => {
    const t = app.createTest();
    const { owner, toolId } = await createTool(t);
    const borrower = await ensureProfile(t, "borrower");
    const other = await ensureProfile(t, "other");
    await t.run(async (ctx) => {
      await ctx.db.insert("loans", {
        toolId,
        ownerProfileId: owner.profileId,
        borrowerProfileId: borrower.profileId,
        startDate: "2000-01-01",
        endDate: "2000-01-02",
        status: "approved",
        createdAt: 1,
      });
    });

    await expectCode(
      t.withIdentity({ subject: "other" }).mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-01-01",
        endDate: "2999-01-02",
      }),
      "DATE_CONFLICT",
    );
    expect(other.role).toBe("user");
  });
});

describe("loan transitions and views", () => {
  test("allows only the owner to approve, decline, or return and rejects repeats", async () => {
    const t = app.createTest();
    const { toolId } = await createTool(t);
    await ensureProfile(t, "borrower");
    await ensureProfile(t, "unrelated");
    const adminProfile = await ensureProfile(t, "admin");
    await t.run(async (ctx) => {
      await ctx.db.patch("profiles", adminProfile.profileId, { role: "admin" });
    });
    const borrower = t.withIdentity({ subject: "borrower" });
    const owner = t.withIdentity({ subject: "owner" });
    const unrelated = t.withIdentity({ subject: "unrelated" });
    const admin = t.withIdentity({ subject: "admin" });
    const loanId = await borrower.mutation(app.api.loans.request, {
      toolId,
      startDate: "2999-02-01",
      endDate: "2999-02-02",
    });

    await expectCode(t.mutation(app.api.loans.approve, { loanId }), "UNAUTHENTICATED");
    await expectCode(t.mutation(app.api.loans.decline, { loanId }), "UNAUTHENTICATED");
    await expectCode(t.mutation(app.api.loans.markReturned, { loanId }), "UNAUTHENTICATED");
    await expectCode(borrower.mutation(app.api.loans.approve, { loanId }), "LOAN_OWNER_REQUIRED");
    await expectCode(unrelated.mutation(app.api.loans.decline, { loanId }), "LOAN_OWNER_REQUIRED");
    await expectCode(admin.mutation(app.api.loans.approve, { loanId }), "LOAN_OWNER_REQUIRED");
    await expectCode(admin.mutation(app.api.loans.decline, { loanId }), "LOAN_OWNER_REQUIRED");

    await owner.mutation(app.api.loans.approve, { loanId });
    await expectCode(owner.mutation(app.api.loans.approve, { loanId }), "INVALID_LOAN_TRANSITION");
    await expectCode(owner.mutation(app.api.loans.decline, { loanId }), "INVALID_LOAN_TRANSITION");
    await expectCode(borrower.mutation(app.api.loans.markReturned, { loanId }), "LOAN_OWNER_REQUIRED");
    await expectCode(admin.mutation(app.api.loans.markReturned, { loanId }), "LOAN_OWNER_REQUIRED");
    await owner.mutation(app.api.loans.markReturned, { loanId });
    await expectCode(owner.mutation(app.api.loans.markReturned, { loanId }), "INVALID_LOAN_TRANSITION");
    await expect(
      unrelated.mutation(app.api.loans.request, {
        toolId,
        startDate: "2999-02-01",
        endDate: "2999-02-02",
      }),
    ).resolves.toBeDefined();

    const stored = await t.run(async (ctx) => await ctx.db.get("loans", loanId));
    expect(stored).toMatchObject({ status: "returned" });
    expect(stored?.returnedAt).toEqual(expect.any(Number));
  });

  test("declined requests are terminal and deleted-tool pending requests remain declineable", async () => {
    const t = app.createTest();
    const { toolId } = await createTool(t);
    await ensureProfile(t, "borrower");
    const borrower = t.withIdentity({ subject: "borrower" });
    const owner = t.withIdentity({ subject: "owner" });
    const loanId = await borrower.mutation(app.api.loans.request, {
      toolId,
      startDate: "2999-03-01",
      endDate: "2999-03-02",
    });
    await owner.mutation(app.api.tools.removeOwn, { toolId });

    await expectCode(owner.mutation(app.api.loans.approve, { loanId }), "TOOL_DELETED");
    await owner.mutation(app.api.loans.decline, { loanId });
    await expectCode(owner.mutation(app.api.loans.approve, { loanId }), "INVALID_LOAN_TRANSITION");
    await expectCode(owner.mutation(app.api.loans.markReturned, { loanId }), "INVALID_LOAN_TRANSITION");
  });

  test("scopes My requests and Incoming requests without participant identities", async () => {
    const t = app.createTest();
    const { toolId } = await createTool(t);
    await ensureProfile(t, "borrower");
    await ensureProfile(t, "other");
    const loanId = await t.withIdentity({ subject: "borrower" }).mutation(app.api.loans.request, {
      toolId,
      startDate: "2999-04-01",
      endDate: "2999-04-02",
    });

    const mine = await t.withIdentity({ subject: "borrower" }).query(app.api.loans.mine, {});
    const incoming = await t.withIdentity({ subject: "owner" }).query(app.api.loans.incoming, {});
    const unrelated = await t.withIdentity({ subject: "other" }).query(app.api.loans.mine, {});

    expect(mine).toEqual(incoming);
    expect(mine).toMatchObject([{ loanId, toolName: listing.name, status: "pending" }]);
    expect(unrelated).toEqual([]);
    expect(Object.keys(mine[0] ?? {})).not.toContain("borrowerProfileId");
    expect(Object.keys(incoming[0] ?? {})).not.toContain("ownerProfileId");
  });

  test("returns only the current user's persisted mock notifications", async () => {
    const t = app.createTest();
    const { owner, toolId } = await createTool(t);
    const borrower = await ensureProfile(t, "borrower");
    const other = await ensureProfile(t, "other");
    const loanId = await t.run(async (ctx) =>
      await ctx.db.insert("loans", {
        toolId,
        ownerProfileId: owner.profileId,
        borrowerProfileId: borrower.profileId,
        startDate: "2999-05-01",
        endDate: "2999-05-02",
        status: "pending",
        createdAt: 1,
      }),
    );
    await t.run(async (ctx) => {
      await ctx.db.insert("notifications", {
        recipientProfileId: borrower.profileId,
        kind: "borrow_approved",
        loanId,
        toolName: listing.name,
        eventId: "event-a",
        createdAt: 2,
      });
      await ctx.db.insert("notifications", {
        recipientProfileId: other.profileId,
        kind: "overdue_reminder",
        loanId,
        toolName: listing.name,
        eventId: "event-b",
        createdAt: 3,
      });
    });

    await expect(t.query(app.api.notifications.mine, {})).rejects.toBeInstanceOf(ConvexError);
    expect(
      await t.withIdentity({ subject: "borrower" }).query(app.api.notifications.mine, {}),
    ).toMatchObject([{ kind: "borrow_approved", toolName: listing.name, loanId }]);
  });
});
