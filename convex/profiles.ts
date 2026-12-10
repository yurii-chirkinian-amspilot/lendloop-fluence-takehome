import { ConvexError, v } from "convex/values";
import { requireAdmin, requireClerkSubject, requireProfile } from "./auth";
import { mutation, query } from "./_generated/server";
import { role } from "./schema";

const profileProjection = v.object({
  profileId: v.id("profiles"),
  role,
  trustedLender: v.boolean(),
});

export const ensureCurrent = mutation({
  args: {},
  returns: profileProjection,
  handler: async (ctx) => {
    const clerkSubject = await requireClerkSubject(ctx);
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_subject", (query) => query.eq("clerkSubject", clerkSubject))
      .unique();

    if (existing !== null) {
      return {
        profileId: existing._id,
        role: existing.role,
        trustedLender: existing.trustedLender,
      };
    }

    const profileId = await ctx.db.insert("profiles", {
      clerkSubject,
      role: "user",
      trustedLender: false,
    });
    return { profileId, role: "user" as const, trustedLender: false };
  },
});

export const current = query({
  args: {},
  returns: profileProjection,
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    return {
      profileId: profile._id,
      role: profile.role,
      trustedLender: profile.trustedLender,
    };
  },
});

export const markTrustedLender = mutation({
  args: { toolId: v.id("tools") },
  returns: v.object({ profileId: v.id("profiles"), trustedLender: v.boolean() }),
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (tool === null) {
      throw new ConvexError({ code: "TOOL_NOT_FOUND" });
    }

    const lender = await ctx.db.get("profiles", tool.ownerProfileId);
    if (lender === null) {
      throw new ConvexError({ code: "PROFILE_NOT_FOUND" });
    }
    if (!lender.trustedLender) {
      await ctx.db.patch("profiles", lender._id, { trustedLender: true });
    }
    return { profileId: lender._id, trustedLender: true };
  },
});
