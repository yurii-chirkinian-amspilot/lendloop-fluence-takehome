import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireAdmin, requireProfile } from "./auth";
import {
  currentUtcDate,
  isAvailableOn,
  normalizeToolInput,
  type ToolCondition,
  type ToolInput,
} from "./policy";
import { toolCondition } from "./schema";

const toolArgs = {
  name: v.string(),
  category: v.string(),
  condition: toolCondition,
  description: v.string(),
};

const publicTool = v.object({ name: v.string(), category: v.string() });
const catalogTool = v.object({
  toolId: v.id("tools"),
  name: v.string(),
  category: v.string(),
  condition: toolCondition,
  description: v.string(),
  available: v.boolean(),
  isOwner: v.boolean(),
  trustedLender: v.boolean(),
});

function validatedToolInput(input: ToolInput): ToolInput {
  const result = normalizeToolInput(input);
  if (!result.ok) {
    throw new ConvexError({ code: "INVALID_TOOL_FIELD", field: result.field });
  }
  return result.value;
}

async function toolIsAvailable(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  lifecycle: "active" | "deleted",
  utcDate: string,
): Promise<boolean> {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool_and_status", (index) =>
      index.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
  return isAvailableOn(lifecycle, loans, utcDate);
}

export const publicAvailable = query({
  args: {},
  returns: v.array(publicTool),
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_lifecycle", (index) => index.eq("lifecycle", "active"))
      .collect();
    const utcDate = currentUtcDate(Date.now());
    const result: Array<{ name: string; category: string }> = [];

    for (const tool of tools) {
      if (await toolIsAvailable(ctx, tool._id, tool.lifecycle, utcDate)) {
        result.push({ name: tool.name, category: tool.category });
      }
    }
    return result;
  },
});

export const catalog = query({
  args: {},
  returns: v.array(catalogTool),
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_lifecycle", (index) => index.eq("lifecycle", "active"))
      .collect();
    const utcDate = currentUtcDate(Date.now());
    const result: Array<{
      toolId: Id<"tools">;
      name: string;
      category: string;
      condition: ToolCondition;
      description: string;
      available: boolean;
      isOwner: boolean;
      trustedLender: boolean;
    }> = [];

    for (const tool of tools) {
      const owner = await ctx.db.get("profiles", tool.ownerProfileId);
      if (owner === null) {
        throw new ConvexError({ code: "PROFILE_NOT_FOUND" });
      }
      result.push({
        toolId: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        available: await toolIsAvailable(ctx, tool._id, tool.lifecycle, utcDate),
        isOwner: tool.ownerProfileId === profile._id,
        trustedLender: owner.trustedLender,
      });
    }
    return result;
  },
});

export const mine = query({
  args: {},
  returns: v.array(catalogTool),
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (index) => index.eq("ownerProfileId", profile._id))
      .collect();
    const utcDate = currentUtcDate(Date.now());
    const result: Array<{
      toolId: Id<"tools">;
      name: string;
      category: string;
      condition: ToolCondition;
      description: string;
      available: boolean;
      isOwner: boolean;
      trustedLender: boolean;
    }> = [];

    for (const tool of tools) {
      if (tool.lifecycle === "active") {
        result.push({
          toolId: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          available: await toolIsAvailable(ctx, tool._id, tool.lifecycle, utcDate),
          isOwner: true,
          trustedLender: profile.trustedLender,
        });
      }
    }
    return result;
  },
});

export const create = mutation({
  args: toolArgs,
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx);
    const input = validatedToolInput(args);
    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerProfileId: profile._id,
      ...input,
      lifecycle: "active",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const edit = mutation({
  args: { toolId: v.id("tools"), ...toolArgs },
  returns: v.null(),
  handler: async (ctx, { toolId, ...args }) => {
    const profile = await requireProfile(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (tool === null) {
      throw new ConvexError({ code: "TOOL_NOT_FOUND" });
    }
    if (tool.ownerProfileId !== profile._id) {
      throw new ConvexError({ code: "TOOL_OWNER_REQUIRED" });
    }
    if (tool.lifecycle !== "active") {
      throw new ConvexError({ code: "TOOL_DELETED" });
    }
    await ctx.db.patch("tools", toolId, {
      ...validatedToolInput(args),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const removeOwn = mutation({
  args: { toolId: v.id("tools") },
  returns: v.object({ deleted: v.boolean() }),
  handler: async (ctx, { toolId }) => {
    const profile = await requireProfile(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (tool === null) {
      throw new ConvexError({ code: "TOOL_NOT_FOUND" });
    }
    if (tool.ownerProfileId !== profile._id) {
      throw new ConvexError({ code: "TOOL_OWNER_REQUIRED" });
    }
    if (tool.lifecycle === "deleted") {
      return { deleted: false };
    }
    const now = Date.now();
    await ctx.db.patch("tools", toolId, {
      lifecycle: "deleted",
      deletedAt: now,
      updatedAt: now,
    });
    return { deleted: true };
  },
});

export const removeAny = mutation({
  args: { toolId: v.id("tools") },
  returns: v.object({ deleted: v.boolean() }),
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (tool === null) {
      throw new ConvexError({ code: "TOOL_NOT_FOUND" });
    }
    if (tool.lifecycle === "deleted") {
      return { deleted: false };
    }
    const now = Date.now();
    await ctx.db.patch("tools", toolId, {
      lifecycle: "deleted",
      deletedAt: now,
      updatedAt: now,
    });
    return { deleted: true };
  },
});
