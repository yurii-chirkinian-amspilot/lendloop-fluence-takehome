/* eslint-disable */
/**
 * Generated API references.
 *
 * Regenerate with `npx convex codegen` after configuring a Convex deployment.
 */
import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import { anyApi } from "convex/server";
import type * as loans from "../loans.js";
import type * as profiles from "../profiles.js";
import type * as tools from "../tools.js";

const fullApi: ApiFromModules<{
  loans: typeof loans;
  profiles: typeof profiles;
  tools: typeof tools;
}> = anyApi as any;

export const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
> = anyApi as any;
export const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
> = anyApi as any;
