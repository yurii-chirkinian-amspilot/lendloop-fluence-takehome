import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireAdmin } from "./auth";
import { loanStatus } from "./schema";

const adminLoan = v.object({
  loanId: v.id("loans"),
  toolId: v.id("tools"),
  borrowerProfileId: v.id("profiles"),
  ownerProfileId: v.id("profiles"),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatus,
  createdAt: v.number(),
  decidedAt: v.optional(v.number()),
  returnedAt: v.optional(v.number()),
});

export const listAll = query({
  args: {},
  returns: v.array(adminLoan),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").collect();
    return loans.map((loan) => ({
      loanId: loan._id,
      toolId: loan.toolId,
      borrowerProfileId: loan.borrowerProfileId,
      ownerProfileId: loan.ownerProfileId,
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
      createdAt: loan.createdAt,
      decidedAt: loan.decidedAt,
      returnedAt: loan.returnedAt,
    }));
  },
});
