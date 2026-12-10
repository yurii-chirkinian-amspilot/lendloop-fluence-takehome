import { ConvexError } from "convex/values";
import { defineTestApp } from "convex-test";
import { describe, expect, test } from "vitest";
import * as loans from "../convex/loans";
import * as profiles from "../convex/profiles";
import schema from "../convex/schema";
import * as tools from "../convex/tools";

const app = defineTestApp({ schema }).defineModules({ loans, profiles, tools });
type TestBackend = ReturnType<typeof app.createTest>;

const listing = {
  name: "Cordless drill",
  category: "Power tools",
  condition: "good" as const,
  description: "Compact drill with charger.",
};

async function ensureProfile(t: TestBackend, subject: string) {
  return await t.withIdentity({ subject }).mutation(app.api.profiles.ensureCurrent, {});
}

async function makeAdmin(t: TestBackend, subject: string) {
  const profile = await ensureProfile(t, subject);
  await t.run(async (ctx) => {
    await ctx.db.patch("profiles", profile.profileId, { role: "admin" });
  });
  return profile.profileId;
}

describe("profile initialization", () => {
  test("rejects unauthenticated initialization and browser-selected profile fields", async () => {
    const t = app.createTest();

    await expect(t.mutation(app.api.profiles.ensureCurrent, {})).rejects.toBeInstanceOf(
      ConvexError,
    );

    const forgedArgs: Record<string, unknown> = {
      role: "admin",
      trustedLender: true,
      clerkSubject: "forged",
    };
    await expect(
      t
        .withIdentity({ subject: "user-a" })
        .mutation(app.api.profiles.ensureCurrent, forgedArgs as never),
    ).rejects.toThrow();

    const profilesInDatabase = await t.run(async (ctx) =>
      await ctx.db.query("profiles").collect(),
    );
    expect(profilesInDatabase).toHaveLength(0);
  });

  test("creates one safe default and returns it unchanged on retries", async () => {
    const t = app.createTest();
    const actor = t.withIdentity({ subject: "user-a" });

    const first = await actor.mutation(app.api.profiles.ensureCurrent, {});
    const second = await actor.mutation(app.api.profiles.ensureCurrent, {});

    expect(first).toEqual({
      profileId: first.profileId,
      role: "user",
      trustedLender: false,
    });
    expect(second).toEqual(first);
    const stored = await t.run(async (ctx) => await ctx.db.query("profiles").collect());
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      clerkSubject: "user-a",
      role: "user",
      trustedLender: false,
    });
  });

  test("concurrent first calls converge on one profile", async () => {
    const t = app.createTest();
    const actor = t.withIdentity({ subject: "user-a" });

    const results = await Promise.all(
      Array.from({ length: 6 }, async () =>
        await actor.mutation(app.api.profiles.ensureCurrent, {}),
      ),
    );

    expect(new Set(results.map(({ profileId }) => profileId))).toHaveProperty("size", 1);
    const stored = await t.run(async (ctx) => await ctx.db.query("profiles").collect());
    expect(stored).toHaveLength(1);
  });

  test("does not demote or reset an existing admin", async () => {
    const t = app.createTest();
    const profileId = await makeAdmin(t, "admin-a");
    await t.run(async (ctx) => {
      await ctx.db.patch("profiles", profileId, { trustedLender: true });
    });

    const result = await t
      .withIdentity({ subject: "admin-a" })
      .mutation(app.api.profiles.ensureCurrent, {});

    expect(result).toEqual({ profileId, role: "admin", trustedLender: true });
  });
});

describe("listing ownership", () => {
  test("rejects unauthenticated listing creation", async () => {
    const t = app.createTest();
    await expect(t.mutation(app.api.tools.create, listing)).rejects.toBeInstanceOf(ConvexError);
  });

  test("derives ownership and rejects forged server-owned listing fields", async () => {
    const t = app.createTest();
    const owner = await ensureProfile(t, "owner");
    const forgedArgs = {
      ...listing,
      ownerProfileId: owner.profileId,
      lifecycle: "deleted",
      available: false,
    };

    await expect(
      t.withIdentity({ subject: "owner" }).mutation(app.api.tools.create, forgedArgs),
    ).rejects.toThrow();
    expect(await t.run(async (ctx) => await ctx.db.query("tools").collect())).toHaveLength(0);

    const toolId = await t
      .withIdentity({ subject: "owner" })
      .mutation(app.api.tools.create, listing);
    const stored = await t.run(async (ctx) => await ctx.db.get("tools", toolId));
    expect(stored).toMatchObject({ ownerProfileId: owner.profileId, lifecycle: "active" });
  });

  test("allows owner edits and soft deletion but denies another user and an unrelated admin", async () => {
    const t = app.createTest();
    await ensureProfile(t, "owner");
    await ensureProfile(t, "other");
    await makeAdmin(t, "admin");
    const owner = t.withIdentity({ subject: "owner" });
    const toolId = await owner.mutation(app.api.tools.create, listing);

    await expect(
      t.withIdentity({ subject: "other" }).mutation(app.api.tools.edit, {
        toolId,
        ...listing,
        name: "Stolen edit",
      }),
    ).rejects.toBeInstanceOf(ConvexError);
    await expect(
      t.withIdentity({ subject: "other" }).mutation(app.api.tools.removeOwn, { toolId }),
    ).rejects.toBeInstanceOf(ConvexError);
    await expect(
      t.withIdentity({ subject: "admin" }).mutation(app.api.tools.edit, {
        toolId,
        ...listing,
        name: "Admin edit",
      }),
    ).rejects.toBeInstanceOf(ConvexError);

    await owner.mutation(app.api.tools.edit, {
      toolId,
      ...listing,
      name: "  Updated drill  ",
    });
    expect(await owner.query(app.api.tools.mine, {})).toMatchObject([
      { toolId, name: "Updated drill", isOwner: true },
    ]);

    expect(await owner.mutation(app.api.tools.removeOwn, { toolId })).toEqual({ deleted: true });
    expect(await owner.mutation(app.api.tools.removeOwn, { toolId })).toEqual({ deleted: false });
    expect(await owner.query(app.api.tools.mine, {})).toEqual([]);
  });
});

describe("administrator authorization", () => {
  test("rejects every admin-only operation for a normal user", async () => {
    const t = app.createTest();
    await ensureProfile(t, "owner");
    await ensureProfile(t, "normal");
    const toolId = await t
      .withIdentity({ subject: "owner" })
      .mutation(app.api.tools.create, listing);
    const normal = t.withIdentity({ subject: "normal" });

    await expect(normal.mutation(app.api.tools.removeAny, { toolId })).rejects.toBeInstanceOf(
      ConvexError,
    );
    await expect(normal.query(app.api.loans.listAll, {})).rejects.toBeInstanceOf(ConvexError);
    await expect(
      normal.mutation(app.api.profiles.markTrustedLender, { toolId }),
    ).rejects.toBeInstanceOf(ConvexError);
  });

  test("allows an admin to remove any tool, view every loan, and mark its lender trusted", async () => {
    const t = app.createTest();
    const owner = await ensureProfile(t, "owner");
    const borrower = await ensureProfile(t, "borrower");
    await makeAdmin(t, "admin");
    const toolId = await t
      .withIdentity({ subject: "owner" })
      .mutation(app.api.tools.create, listing);
    const loanId = await t.run(async (ctx) =>
      await ctx.db.insert("loans", {
        toolId,
        borrowerProfileId: borrower.profileId,
        ownerProfileId: owner.profileId,
        startDate: "2025-01-01",
        endDate: "2025-01-02",
        status: "approved",
        createdAt: 1,
        decidedAt: 2,
      }),
    );
    const admin = t.withIdentity({ subject: "admin" });

    expect(await admin.query(app.api.loans.listAll, {})).toEqual([
      {
        loanId,
        toolId,
        toolName: listing.name,
        borrowerProfileId: borrower.profileId,
        ownerProfileId: owner.profileId,
        startDate: "2025-01-01",
        endDate: "2025-01-02",
        status: "approved",
        createdAt: 1,
        decidedAt: 2,
        returnedAt: undefined,
      },
    ]);
    expect(await admin.mutation(app.api.profiles.markTrustedLender, { toolId })).toEqual({
      profileId: owner.profileId,
      trustedLender: true,
    });
    expect(await admin.mutation(app.api.profiles.markTrustedLender, { toolId })).toEqual({
      profileId: owner.profileId,
      trustedLender: true,
    });
    expect(await admin.mutation(app.api.tools.removeAny, { toolId })).toEqual({ deleted: true });
    expect(await admin.mutation(app.api.tools.removeAny, { toolId })).toEqual({ deleted: false });
  });
});

describe("tool projections", () => {
  test("public results contain exactly name and category and omit unavailable or deleted tools", async () => {
    const t = app.createTest();
    const owner = await ensureProfile(t, "owner");
    const borrower = await ensureProfile(t, "borrower");
    const actor = t.withIdentity({ subject: "owner" });
    const availableId = await actor.mutation(app.api.tools.create, listing);
    const unavailableId = await actor.mutation(app.api.tools.create, {
      ...listing,
      name: "Busy saw",
      category: "Saws",
    });
    const futureReservedId = await actor.mutation(app.api.tools.create, {
      ...listing,
      name: "Future-reserved router",
      category: "Routers",
    });
    const deletedId = await actor.mutation(app.api.tools.create, {
      ...listing,
      name: "Deleted sander",
    });
    await actor.mutation(app.api.tools.removeOwn, { toolId: deletedId });
    await t.run(async (ctx) => {
      await ctx.db.insert("loans", {
        toolId: unavailableId,
        borrowerProfileId: borrower.profileId,
        ownerProfileId: owner.profileId,
        startDate: "2000-01-01",
        endDate: "2000-01-02",
        status: "approved",
        createdAt: 1,
      });
      await ctx.db.insert("loans", {
        toolId: futureReservedId,
        borrowerProfileId: borrower.profileId,
        ownerProfileId: owner.profileId,
        startDate: "2999-01-01",
        endDate: "2999-01-02",
        status: "approved",
        createdAt: 2,
      });
    });

    const result = await t.query(app.api.tools.publicAvailable, {});

    expect(result).toEqual([
      { name: listing.name, category: listing.category },
      { name: "Future-reserved router", category: "Routers" },
    ]);
    for (const tool of result) {
      expect(Object.keys(tool).sort()).toEqual(["category", "name"]);
    }
    expect(result).not.toContainEqual(expect.objectContaining({ toolId: availableId }));
  });

  test("authenticated catalog is identity-scoped and derives current availability", async () => {
    const t = app.createTest();
    const owner = await ensureProfile(t, "owner");
    const borrower = await ensureProfile(t, "borrower");
    const toolId = await t
      .withIdentity({ subject: "owner" })
      .mutation(app.api.tools.create, listing);
    await t.run(async (ctx) => {
      await ctx.db.insert("loans", {
        toolId,
        borrowerProfileId: borrower.profileId,
        ownerProfileId: owner.profileId,
        startDate: "2000-01-01",
        endDate: "2000-01-02",
        status: "approved",
        createdAt: 1,
      });
    });

    await expect(t.query(app.api.tools.catalog, {})).rejects.toBeInstanceOf(ConvexError);
    expect(await t.withIdentity({ subject: "borrower" }).query(app.api.tools.catalog, {}))
      .toMatchObject([{ toolId, available: false, isOwner: false, trustedLender: false }]);
  });
});
