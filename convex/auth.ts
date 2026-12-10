import { ConvexError } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type AuthenticatedCtx = QueryCtx | MutationCtx;

export async function requireClerkSubject(ctx: AuthenticatedCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    throw new ConvexError({ code: "UNAUTHENTICATED" });
  }
  return identity.subject;
}

export async function requireProfile(ctx: AuthenticatedCtx): Promise<Doc<"profiles">> {
  const clerkSubject = await requireClerkSubject(ctx);
  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_clerk_subject", (query) => query.eq("clerkSubject", clerkSubject))
    .unique();
  if (profile === null) {
    throw new ConvexError({ code: "PROFILE_REQUIRED" });
  }
  return profile;
}

export async function requireAdmin(ctx: AuthenticatedCtx): Promise<Doc<"profiles">> {
  const profile = await requireProfile(ctx);
  if (profile.role !== "admin") {
    throw new ConvexError({ code: "ADMIN_REQUIRED" });
  }
  return profile;
}
