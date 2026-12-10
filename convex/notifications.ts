import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireProfile } from "./auth";
import { notificationKind } from "./schema";

const notificationView = v.object({
  notificationId: v.id("notifications"),
  kind: notificationKind,
  loanId: v.id("loans"),
  toolName: v.string(),
  createdAt: v.number(),
  readAt: v.optional(v.number()),
});

export const mine = query({
  args: {},
  returns: v.array(notificationView),
  handler: async (ctx) => {
    const profile = await requireProfile(ctx);
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_recipient", (index) =>
        index.eq("recipientProfileId", profile._id),
      )
      .collect();
    return notifications.map((notification) => ({
      notificationId: notification._id,
      kind: notification.kind,
      loanId: notification.loanId,
      toolName: notification.toolName,
      createdAt: notification.createdAt,
      readAt: notification.readAt,
    }));
  },
});
