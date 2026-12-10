import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const role = v.union(v.literal("user"), v.literal("admin"));
export const toolCondition = v.union(
  v.literal("excellent"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn"),
);
export const toolLifecycle = v.union(v.literal("active"), v.literal("deleted"));
export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);
export const notificationKind = v.union(
  v.literal("borrow_created"),
  v.literal("borrow_approved"),
  v.literal("borrow_declined"),
  v.literal("borrow_returned"),
  v.literal("overdue_reminder"),
);

export default defineSchema({
  profiles: defineTable({
    clerkSubject: v.string(),
    role,
    trustedLender: v.boolean(),
  }).index("by_clerk_subject", ["clerkSubject"]),

  tools: defineTable({
    ownerProfileId: v.id("profiles"),
    name: v.string(),
    category: v.string(),
    condition: toolCondition,
    description: v.string(),
    lifecycle: toolLifecycle,
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerProfileId"])
    .index("by_lifecycle", ["lifecycle"]),

  loans: defineTable({
    toolId: v.id("tools"),
    borrowerProfileId: v.id("profiles"),
    ownerProfileId: v.id("profiles"),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    createdAt: v.number(),
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index("by_borrower", ["borrowerProfileId"])
    .index("by_owner", ["ownerProfileId"])
    .index("by_tool_and_status", ["toolId", "status"])
    .index("by_status_and_end_date", ["status", "endDate"]),

  notifications: defineTable({
    recipientProfileId: v.id("profiles"),
    kind: notificationKind,
    loanId: v.id("loans"),
    toolName: v.string(),
    eventId: v.string(),
    createdAt: v.number(),
    readAt: v.optional(v.number()),
  }).index("by_recipient", ["recipientProfileId"]),

  automationEvents: defineTable({
    eventId: v.string(),
    type: v.string(),
    direction: v.union(v.literal("outbound"), v.literal("inbound")),
    loanId: v.optional(v.id("loans")),
    recipientProfileId: v.optional(v.id("profiles")),
    sourceEventId: v.optional(v.string()),
    loanStatusSnapshot: v.optional(loanStatus),
    processingState: v.union(
      v.literal("pending"),
      v.literal("succeeded"),
      v.literal("failed"),
    ),
    createdAt: v.number(),
    processedAt: v.optional(v.number()),
    lastAttemptAt: v.optional(v.number()),
    attemptCount: v.optional(v.number()),
    outcome: v.optional(v.string()),
  }).index("by_event_id", ["eventId"]),
});
