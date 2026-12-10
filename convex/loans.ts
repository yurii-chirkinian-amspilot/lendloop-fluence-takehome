import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireAdmin, requireProfile } from "./auth";
import { storeOutboundBorrowEvent } from "./automation";
import {
  conflictsWithApprovedLoan,
  currentUtcDate,
  validateRequestedRange,
} from "./policy";
import { loanStatus } from "./schema";

const loanView = v.object({
  loanId: v.id("loans"),
  toolId: v.id("tools"),
  toolName: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatus,
  createdAt: v.number(),
  decidedAt: v.optional(v.number()),
  returnedAt: v.optional(v.number()),
});

const adminLoan = v.object({
  loanId: v.id("loans"),
  toolId: v.id("tools"),
  toolName: v.string(),
  borrowerProfileId: v.id("profiles"),
  ownerProfileId: v.id("profiles"),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatus,
  createdAt: v.number(),
  decidedAt: v.optional(v.number()),
  returnedAt: v.optional(v.number()),
});

async function hasApprovedConflict(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  startDate: string,
  endDate: string,
): Promise<boolean> {
  const today = currentUtcDate(Date.now());
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_and_status", (index) =>
      index.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
  return approved.some((loan) =>
    conflictsWithApprovedLoan(startDate, endDate, loan, today),
  );
}

async function toLoanView(ctx: QueryCtx, loan: Doc<"loans">) {
  const tool = await ctx.db.get("tools", loan.toolId);
  if (tool === null) {
    throw new ConvexError({ code: "TOOL_NOT_FOUND" });
  }
  return {
    loanId: loan._id,
    toolId: loan.toolId,
    toolName: tool.name,
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    createdAt: loan.createdAt,
    decidedAt: loan.decidedAt,
    returnedAt: loan.returnedAt,
  };
}

export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  returns: v.id("loans"),
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const borrower = await requireProfile(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (tool === null) {
      throw new ConvexError({ code: "TOOL_NOT_FOUND" });
    }
    if (tool.lifecycle !== "active") {
      throw new ConvexError({ code: "TOOL_DELETED" });
    }
    if (tool.ownerProfileId === borrower._id) {
      throw new ConvexError({ code: "OWN_TOOL_REQUEST" });
    }

    const range = validateRequestedRange(
      startDate,
      endDate,
      currentUtcDate(Date.now()),
    );
    if (!range.ok) {
      throw new ConvexError({ code: range.code });
    }
    if (await hasApprovedConflict(ctx, toolId, startDate, endDate)) {
      throw new ConvexError({ code: "DATE_CONFLICT" });
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      borrowerProfileId: borrower._id,
      ownerProfileId: tool.ownerProfileId,
      startDate,
      endDate,
      status: "pending",
      createdAt: Date.now(),
    });
    await storeOutboundBorrowEvent(
      ctx,
      loanId,
      tool.ownerProfileId,
      "pending",
    );
    return loanId;
  },
});

export const approve = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const owner = await requireProfile(ctx);
    const loan = await ctx.db.get("loans", loanId);
    if (loan === null) {
      throw new ConvexError({ code: "LOAN_NOT_FOUND" });
    }
    if (loan.ownerProfileId !== owner._id) {
      throw new ConvexError({ code: "LOAN_OWNER_REQUIRED" });
    }
    if (loan.status !== "pending") {
      throw new ConvexError({ code: "INVALID_LOAN_TRANSITION" });
    }
    const tool = await ctx.db.get("tools", loan.toolId);
    if (tool === null) {
      throw new ConvexError({ code: "TOOL_NOT_FOUND" });
    }
    if (tool.lifecycle !== "active") {
      throw new ConvexError({ code: "TOOL_DELETED" });
    }
    if (await hasApprovedConflict(ctx, loan.toolId, loan.startDate, loan.endDate)) {
      throw new ConvexError({ code: "DATE_CONFLICT" });
    }

    await ctx.db.patch("loans", loanId, {
      status: "approved",
      decidedAt: Date.now(),
    });
    await storeOutboundBorrowEvent(
      ctx,
      loanId,
      loan.borrowerProfileId,
      "approved",
    );
    return null;
  },
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const owner = await requireProfile(ctx);
    const loan = await ctx.db.get("loans", loanId);
    if (loan === null) {
      throw new ConvexError({ code: "LOAN_NOT_FOUND" });
    }
    if (loan.ownerProfileId !== owner._id) {
      throw new ConvexError({ code: "LOAN_OWNER_REQUIRED" });
    }
    if (loan.status !== "pending") {
      throw new ConvexError({ code: "INVALID_LOAN_TRANSITION" });
    }
    await ctx.db.patch("loans", loanId, {
      status: "declined",
      decidedAt: Date.now(),
    });
    await storeOutboundBorrowEvent(
      ctx,
      loanId,
      loan.borrowerProfileId,
      "declined",
    );
    return null;
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const owner = await requireProfile(ctx);
    const loan = await ctx.db.get("loans", loanId);
    if (loan === null) {
      throw new ConvexError({ code: "LOAN_NOT_FOUND" });
    }
    if (loan.ownerProfileId !== owner._id) {
      throw new ConvexError({ code: "LOAN_OWNER_REQUIRED" });
    }
    if (loan.status !== "approved") {
      throw new ConvexError({ code: "INVALID_LOAN_TRANSITION" });
    }
    await ctx.db.patch("loans", loanId, {
      status: "returned",
      returnedAt: Date.now(),
    });
    await storeOutboundBorrowEvent(
      ctx,
      loanId,
      loan.borrowerProfileId,
      "returned",
    );
    return null;
  },
});

export const mine = query({
  args: {},
  returns: v.array(loanView),
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (index) =>
        index.eq("borrowerProfileId", profile._id),
      )
      .collect();
    return await Promise.all(loans.map(async (loan) => await toLoanView(ctx, loan)));
  },
});

export const incoming = query({
  args: {},
  returns: v.array(loanView),
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (index) => index.eq("ownerProfileId", profile._id))
      .collect();
    return await Promise.all(loans.map(async (loan) => await toLoanView(ctx, loan)));
  },
});

export const listAll = query({
  args: {},
  returns: v.array(adminLoan),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").collect();
    return await Promise.all(
      loans.map(async (loan) => {
        const view = await toLoanView(ctx, loan);
        return {
          ...view,
          borrowerProfileId: loan.borrowerProfileId,
          ownerProfileId: loan.ownerProfileId,
        };
      }),
    );
  },
});
