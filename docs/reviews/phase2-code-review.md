# Phase 2 code review

## Verdict

**ISSUES**

Reviewed exact Developer commits:

- `8497b633a770db185446b4b0b738b3f02d7a9f65`
- `13c342f34f3079d69451f9302ad5d091d93c128e`
- Review base: `c8732ed7f3718f74efbeb530757157209aa00e8d`

Two material documentation and generated-artifact issues remain. I found no authorization, ownership, role-forging, availability-forging, public-data exposure, schema, or dependency defect in the Phase 2 runtime behavior.

## Findings

### MEDIUM: committed `_generated` files are not reproducible output from the pinned Convex CLI

**Files:** `convex/_generated/api.ts:1-5`, `convex/_generated/dataModel.ts:1-5`, `convex/_generated/server.ts:1-5`, `orchestration/handoffs/developer-phase2-handoff.md:80`

**Reproduction and reasoning:**

1. `env -u CONVEX_DEPLOYMENT npx convex codegen --typecheck disable` exits 1 because no deployment is selected. This reproduces the narrow blocker in the handoff.
2. I created a clean temporary archive of commit `13c342f`, used the pinned Convex CLI in no-account anonymous local mode, set a placeholder Clerk issuer in the local Convex environment, and reran `convex dev --once --typecheck disable`.
3. The local deployment succeeded and added all nine declared application indexes. The CLI replaced the three committed TypeScript files with its default five generated files: `api.js`, `api.d.ts`, `dataModel.d.ts`, `server.js`, and `server.d.ts`.
4. The committed tree has no `convex.json` selecting TypeScript code generation. The pinned CLI defaults to JS plus declaration files. Its own TypeScript API template also differs from the hand-written `api.ts` header and comments.

The application did deploy after real generation, so this is not a claim that the Convex functions are invalid. The issue is that files labeled as generated were written by hand, do not match the configured generator, and create immediate generated-file churn on the documented first run.

**Violated requirement:** Agent C generated-code truthfulness and truthful/reproducible artifacts; `AGENTS.md` evidence rule; acceptance rows S-04 and DEL-01.

**Smallest fix:** Run the pinned Convex CLI against a disposable or development deployment and commit its exact output, replacing the three hand-written files. If TypeScript generated files are intentional, first add the minimal `convex.json` setting for `codegen.fileType: "ts"`, then commit the exact CLI output rather than reconstructed templates.

### MEDIUM: README does not state that the Clerk issuer must be set in the Convex deployment environment

**File:** `README.md:7-18`

**Reproduction and reasoning:** Running a clean local Convex deployment with `CLERK_JWT_ISSUER_DOMAIN` set in the invoking shell still failed while preparing functions:

```text
Environment variable CLERK_JWT_ISSUER_DOMAIN is used in auth config file but its value was not set.
Set it with:
    npx convex env set CLERK_JWT_ISSUER_DOMAIN <value>
```

After running that command against the temporary local deployment, the next `convex dev --once` succeeded. The README currently directs the user to copy `.env.example` and “set its issuer” but does not distinguish a local shell or `.env.local` value from a Convex deployment environment value. Following the documented setup can therefore fail before the functions are ready.

**Violated requirement:** Agent C documentation usability and truthfulness; acceptance rows DEL-06 and DEL-07; the master brief requires usable local setup and environment-variable documentation.

**Smallest fix:** Add the exact `npx convex env set CLERK_JWT_ISSUER_DOMAIN <issuer>` step after selecting/configuring the development deployment and before the successful `npx convex dev` push. State that `.env.local` does not set this Convex backend environment value.

## Mandatory checklist assessment

### Sensitive function inventory

| Function | Boundary result |
|---|---|
| `tools.publicAvailable` | Intentionally unauthenticated. Returns newly constructed `{ name, category }` objects only. |
| `profiles.ensureCurrent` | Requires Convex identity, derives `identity.subject`, accepts `{}` only, and creates fixed `user`/`false` defaults. |
| `profiles.current` | Requires identity and stored profile. Returns only the caller's profile projection. |
| `profiles.markTrustedLender` | Requires stored `admin` role and derives the lender from the stored tool owner. |
| `tools.catalog`, `tools.mine` | Require identity and stored profile. Ownership and trusted state are server-derived. |
| `tools.create` | Requires stored profile and derives owner, lifecycle, availability, and timestamps server-side. |
| `tools.edit`, `tools.removeOwn` | Load the tool and compare stored ownership with the resolved profile. |
| `tools.removeAny` | Requires stored `admin` role. |
| `loans.listAll` | Requires stored `admin` role. |

There are no application actions or HTTP endpoints in these commits. No public loan transition or arbitrary status setter exists.

### Forgery and authorization

- Convex argument validators reject extra owner, role, trusted-lender, lifecycle, status, and availability fields.
- Role checks use the stored profile, not identity claims or browser arguments.
- Admin has only normal self-scoped behavior plus remove-any, all-loans read, and one-way trusted marking. An unrelated admin cannot edit another listing.
- Listing deletion is a retry-safe soft delete. Trusted marking converges on `true`.
- Missing identities and identities without profiles reject protected operations.

### Public projection and availability

- The public result has exactly `name` and `category`; owner profile IDs, Clerk subjects, tool IDs, descriptions, condition, lifecycle, and loan fields are absent.
- Current approved and unreturned loans hide a tool. Overdue unreturned loans remain unavailable. Future approved ranges do not hide it today. Returned and deleted states behave as contracted.
- Availability is computed from stored lifecycle and loan rows. No public mutation accepts availability.

### Profile semantics

- The indexed subject equality read and insert occur in one Convex mutation. Convex optimistic concurrency control provides the intended conflict-and-retry behavior.
- Six concurrent `convex-test` calls returned one profile ID and left one row. Repeats preserve an existing admin role and trusted flag.
- This is simulator evidence, not a live production concurrency run. The handoff states that limitation and does not overclaim it.

### Schema and indexes

The schema has exactly two roles and the contracted tool, loan, notification, and automation-event states. It declares the required indexes for profile subject, owner and active tools, borrower and owner loans, tool/status and status/end-date loans, notification recipient, and automation event ID. The anonymous local deployment accepted the schema and reported all nine application indexes added.

### Dependencies and tests

- All 14 direct dependencies are exact version pins. They are proportional to Next.js, Clerk, Convex, linting, strict TypeScript, Vitest, and `convex-test` needs.
- `npm audit` reports 0 vulnerabilities across 513 installed dependencies.
- The 11 committed tests use public Convex function references and assert returned projections, denials, and stored effects. They do not mock internal authorization helpers or assert helper call order.
- Some denial assertions check only `ConvexError`, but fixture setup and later state assertions still prove the required access is denied without the forbidden state change. This is not a material implementation-detail testing defect.
- Four temporary reviewer tests independently covered every protected export for a missing profile, forged edit fields, listing validation/normalization, and exact public projection across current, future, returned, and deleted states. All passed. The temporary file was removed after execution.

## Independent command evidence

| Command or check | Result |
|---|---|
| `npm ci` | Exit 0; 513 packages installed; 0 vulnerabilities reported. |
| `npm ls --depth=0` | Exit 0; 14 expected direct dependencies. |
| `npm run lint` | Exit 0. |
| `npm run typecheck` | Exit 0 with strict mode and `noUncheckedIndexedAccess`. |
| `npm test` | Exit 0; 1 file and 11 tests passed. |
| `npm run build` | Exit 0; static `/` and `/_not-found` routes built. |
| Reviewer adversarial Vitest run | Exit 0; 1 temporary file and 4 tests passed. |
| `npm audit --json` | Exit 0; 0 total vulnerabilities. |
| Tracked-file credential-pattern scan | Exit 0; 0 matches. |
| All-history credential-pattern scan | Exit 0; 0 matches. |
| Sensitive filename scan | Only placeholder `.env.example` is tracked. |
| `git diff --check 8497b63^..13c342f` | Exit 0. |
| No-deployment `convex codegen` | Exit 1: no `CONVEX_DEPLOYMENT`, as disclosed. |
| Anonymous local `convex dev --once` after setting Convex issuer env | Exit 0; functions ready and nine application indexes added. |
| Generated-tree comparison | Mismatch: committed 3 TypeScript files versus CLI-produced 5 JS/declaration files. |

No real Clerk, Convex cloud, n8n, or automation secret was used. The local Convex run used a placeholder issuer and temporary checkout, then removed it.

## AI-slop scan

The implementation has no placeholder TODOs, copied generic service/repository layers, dead wrappers, broad application `any`, swallowed errors, oversized components, speculative features, or over-commented business logic. Module boundaries and dependencies are proportional.

One material generated-code smell remains: three files present themselves as generated but are reconstructed substitutes and do not match the pinned CLI's configured output. That is Finding 1. No additional material AI-slop was found.

## Tooling availability

`no-mistakes` is unavailable. No command or repository initialization marker exists, so it was not run or reported as passed.
