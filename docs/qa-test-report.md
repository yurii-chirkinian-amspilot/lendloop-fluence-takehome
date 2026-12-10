# Phase 3 QA test report

## Result

**ISSUES** — tested commits `218b8b1`, `1f13243`, and handoff `0290112` on branch `agent/qa`. The committed backend suite and independent adversarial checks pass, but one valid borrowing path is absent from the UI. Live Clerk/Convex browser execution is blocked by missing development-provider credentials and unavailable browser automation; it is not marked PASS.

Date: 2026-12-10 UTC

## Scope and method

This report converts the non-automation requirements in `docs/acceptance-checklist.md` into Phase 3 checks. It covers the public/authentication boundary, listing and catalog behavior, borrowing dates/conflicts/transitions, exact admin powers, recipient-scoped notifications, direct unauthorized/forged calls, build/startup reproducibility, and basic responsive structure. Phase 4 HMAC endpoints and n8n workflows do not exist at these commits and are outside this Phase 3 result.

Behavior was checked through the committed Convex tests plus four independent temporary adversarial tests. The temporary file was removed after execution. Source assertions establish that required routes, labels, query bindings, and a mobile breakpoint exist; they are not substituted for live browser evidence.

## Environment and tested identity

| Item | Evidence |
|---|---|
| Working tree | `/Users/yuriy/Desktop/Fluence_LendLoop-worktrees/qa`, branch `agent/qa` |
| Exact HEAD | `0290112b4bbd81baa19bb11f0147423debabc396` |
| Required ancestry | `218b8b1` and `1f13243` are ancestors; all identity checks exited 0 |
| Runtime | Node `v24.11.0`, npm `11.6.1` |
| Provider variables | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT`, and `CLERK_JWT_ISSUER_DOMAIN` all missing; `.env` and `.env.local` absent |
| Browser automation | No Playwright, `@playwright/test`, Puppeteer, Chromium, Chrome, or equivalent executable available |

## Executed command evidence

| Check | Command | Result |
|---|---|---|
| Lockfile install | `npm ci` | PASS, exit 0; 513 packages added, 514 audited, 0 vulnerabilities |
| Lint | `npm run lint` | PASS, exit 0 |
| Strict TypeScript | `npm run typecheck` | PASS, exit 0; repository `tsconfig.json` has `strict: true` and `noUncheckedIndexedAccess: true` |
| All committed tests | `npm test` | PASS, exit 0; 2 files, 19/19 tests |
| Production build | `npm run build` | PASS, exit 0; nine App Router routes and Clerk proxy compiled |
| Dependency audit | `npm audit --audit-level=high` | PASS, exit 0; 0 vulnerabilities |
| Independent adversarial tests | `npx vitest run tests/qa-adversarial.test.ts` | PASS, exit 0; 1 file, 4/4 tests; temporary file then removed |
| Static UI contract assertions | one-off Node source assertion script | PASS, exit 0; 14/14 checks (brand, tagline, exact sign-in label, Clerk component, Convex query bindings, required views/admin actions, mobile breakpoint) |
| Anonymous Convex setup | `CONVEX_AGENT_MODE=anonymous npx convex init` then `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://placeholder.clerk.accounts.dev` | PASS, exit 0; disposable local deployment only |
| Convex push/codegen | `CONVEX_AGENT_MODE=anonymous npx convex dev --once --typecheck disable` | PASS, exit 0; functions ready and all nine schema indexes added |
| Generated consistency | SHA-256 before/after the anonymous push plus `diff -u` | PASS, exit 0; all five generated files byte-identical |
| Extra data probe | `CONVEX_AGENT_MODE=anonymous npx convex data --limit 1` after `dev --once` | Expectedly unavailable, exit 1: the one-shot local backend had stopped; no live-data claim is made |
| Documented frontend startup | `npm run dev -- --hostname 127.0.0.1 --port 3100`, then `GET /` | Server became ready in 445 ms; request returned HTTP 500 because Clerk keys were missing |
| Secret/residue guard | tracked credential-pattern scan; `.env`, `.env.local`, `.convex`, and generated instruction-file checks | PASS; zero tracked key-pattern matches and no disposable runtime residue after cleanup |
| Product-code guard | `git diff --name-only 0290112 -- app components convex tests package.json package-lock.json next.config.ts proxy.ts` | PASS; no product or test changes retained |

`convex init` and `next dev` generated local instruction/config residue. QA restored tracked files and removed `.convex`, `.env.local`, and `CLAUDE.md`; the final product-code diff was empty.

## Independent adversarial coverage

The removed temporary suite proved these observable behaviors independently of the committed tests:

1. A request containing forged `borrowerProfileId`, `ownerProfileId`, and `status` fields is rejected and inserts no loan.
2. Anonymous protected catalog/request/notification reads and a normal user's direct admin all-loans query are rejected.
3. A notification fixture is visible only to its exact recipient, not the owner or an unrelated user.
4. Convex correctly accepts a future request after a currently active, non-overdue loan ends, while reporting the tool's current availability as false. This check exposes finding QA-3-01 in the UI.

The committed 19-test suite additionally passed owner-only listing edit/delete, profile defaults and concurrency, exact public projection, user/admin denials, admin remove/list/trust powers, strict UTC date validation, inclusive conflicts, overdue blocking, approval conflict recheck, controlled terminal transitions, owner-only return, scoped My/Incoming views, and notification isolation.

## Findings

### QA-3-01 — Medium — UI hides a valid future borrowing path

**Requirement:** `AC-LOAN-01`, `APP-04`, and the PRD availability contract allow a request for another user's active tool when the proposed inclusive range does not conflict with an approved loan. Current availability and requested-range availability are distinct.

**Location:** `app/dashboard/page.tsx:75`

**Steps to reproduce:**

1. Create a tool owned by user A.
2. Give it an approved, unreturned loan active today and ending in two days.
3. Sign in as user B and open **All tools**.
4. Observe that the tool is shown as `unavailable` and has no **Request to borrow** form.
5. Attempt the same request directly through `loans.request` for dates beginning one day after the active loan ends.

**Expected:** User B can enter the later, nonconflicting date range. Convex remains responsible for accepting or rejecting the range.

**Actual:** The UI renders the request form only when `tool.available` is true (`!tool.isOwner && tool.available`). The backend accepts the valid future request, but the supported UI cannot initiate it.

**Evidence:** Independent temporary test “backend accepts a nonconflicting future request while current availability is false” passed; source line `app/dashboard/page.tsx:75` gates the form on current availability.

**Smallest acceptable fix:** Show the date-range request form for every active tool not owned by the current user, including tools unavailable today. Keep the server-side range conflict checks authoritative. Re-test current-loan/future-range, overlap rejection, own-tool hiding, and responsive layout.

## Browser and manual status

No browser screenshots or traces were produced. Two prerequisites were independently absent:

1. Valid development Clerk and Convex integration values were not supplied. The public request reached a ready Next.js dev server but returned HTTP 500 with `@clerk/nextjs: Clerk keys are missing from your environment.` A placeholder anonymous Convex issuer is sufficient for push/codegen, not for a real Clerk JWT session.
2. No browser automation package or browser executable was installed. QA did not add one merely to simulate unavailable provider credentials.

Therefore the visual public page, Clerk redirect/session, browser CRUD/filter/My views, browser admin path, and desktop/mobile usability remain **BLOCKED**, not PASS. Static source checks passed but do not replace execution.

### Reproducible live manual plan

1. Create ignored `.env.local` values for `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CONVEX_DEPLOYMENT`, and `NEXT_PUBLIC_CONVEX_URL`; configure Clerk's Convex JWT template.
2. Run `npx convex env set CLERK_JWT_ISSUER_DOMAIN <actual development issuer>`, then keep `npx convex dev` running and start `npm run dev` in another terminal.
3. At desktop width and approximately 390 px mobile width, open `/`. Verify `LendLoop`, the tagline, exact sign-in label, and public rows containing only name/category. Inspect the public query response for excluded owner/profile/description/condition/loan fields.
4. Sign in with fictional user A. Create, edit, and delete a four-field listing; verify All tools, category filtering, My listings, My requests, Incoming requests, and Notifications layout.
5. Sign in with fictional user B. Reject own-tool, malformed/past/reversed dates, and overlapping ranges; create a valid future request. Specifically repeat QA-3-01 with a tool occupied today but free for the requested future range.
6. As user A, approve one pending request, decline another, return an approved loan, and attempt repeated/invalid transitions. Verify My requests and Incoming requests stay isolated.
7. Promote only a fictional admin profile through the documented Convex dashboard maintenance step. Verify normal-user direct admin calls reject; verify admin can remove any listing, view all loans, and mark a lender Trusted, but cannot edit another listing or transition another lender's loan.
8. Insert only fictional notification fixtures through a controlled development backend or wait for Phase 4 automation. Verify each account sees only its own notification. Do not claim workflow execution in Phase 3.
9. Capture desktop/mobile screenshots and browser network traces for the public page, user CRUD/request, owner approve/return, admin powers/denials, and recipient isolation.

## Requirements coverage

| Acceptance area | Status | Evidence / limitation |
|---|---|---|
| S-01 Next.js App Router | PASS | Production build compiled all required routes |
| S-02 strict TypeScript | PASS | `npm run typecheck` exit 0; strict configuration inspected |
| S-03 Clerk sign-in boundary | BLOCKED | Clerk route/component and protected proxy inspected; live provider session unavailable |
| S-04 Convex backend | PASS | 19 committed tests, 4 independent checks, anonymous push/codegen |
| PUB-01/02 brand and tagline | PARTIAL | Exact source assertions pass; browser rendering blocked |
| PUB-03/04/05 Convex public feed/minimal projection | PASS (backend) / BLOCKED (browser) | Exact two-field projection test passes; no live network trace |
| PUB-06 exact Clerk entry | PARTIAL | Exact label and Clerk component asserted; redirect trace blocked |
| APP-01/02/03 listing CRUD and ownership | PASS (backend) / BLOCKED (browser) | Behavior tests pass; live forms unavailable |
| APP-04 / AC-LOAN-01 valid date-range request | **ISSUES** | Backend validation passes; QA-3-01 blocks a valid future-range UI path |
| APP-05/06/07 approve, decline, return | PASS (backend) / BLOCKED (browser) | Owner/non-owner and state tests pass; live UI unavailable |
| APP-08 availability | PASS (backend) / BLOCKED (browser) | Current/future/overdue behavior tested; visual path unavailable |
| APP-09 category filter | PARTIAL | State/filter source inspected; browser interaction blocked |
| APP-10/11/12 separate My views | PASS (backend) / BLOCKED (browser) | Scoped queries tested and routes compile; visual path unavailable |
| APP-13 responsive basic usability | BLOCKED | Responsive CSS breakpoint exists; no browser/viewport execution |
| AUTH-01 exactly user/admin | PASS | Schema validator and profile tests |
| AUTH-02/03 owner/participant restrictions | PASS | Committed and independent direct-call denials |
| AUTH-04/05/06 exact admin powers | PASS (backend) / BLOCKED (browser) | Server behavior passes; live admin page unavailable |
| AUTH-07 no admin edit/transition override | PASS | Direct admin denial tests pass |
| AUTH-08/09/12 query/mutation authorization and UI bypass | PASS for Phase 3 exports | Source inventory and direct adversarial calls |
| AUTH-13 safe profile initialization | PASS (backend) / BLOCKED (browser shell trace) | Defaults/retry/concurrency/forgery tests pass; live Clerk shell unavailable |
| STATE-01 server-owned lifecycle/availability | PASS | Projection, soft-delete, and forged-field tests |
| STATE-02 controlled transitions | PASS | Valid/invalid/repeated transition matrix tests |
| STATE-03 date/conflict validation | PASS | Malformed, impossible, past, reversed, inclusive overlap, approval recheck, overdue tests |
| Notifications recipient isolation | PASS (query behavior) / BLOCKED (browser) | Independent exact-recipient fixture test; Phase 4 persistence absent by design |
| Phase 3 quality commands | PASS | Install, lint, strict typecheck, 19 tests, build, audit, Convex consistency |
| Live documented startup | BLOCKED | Dev server starts; HTTP 500 until valid Clerk keys and Clerk/Convex integration are supplied |
| Phase 4 automation requirements | NOT TESTED | Not implemented at these commits and outside Phase 3 |

## Retest required

After QA-3-01 is fixed, repeat the temporary current-loan/future-range check and run `npm ci`, lint, strict typecheck, all tests, build, audit, and anonymous Convex consistency. With valid development Clerk/Convex prerequisites, execute the full manual browser plan and attach genuine screenshots or traces before changing browser-dependent rows to PASS.

## Focused retest — QA-3-01

- Date: 2026-12-10 UTC
- Fix commits: `e5b5c62` and handoff `a9b0681`
- Executable Phase 3 code gate: **PASS**
- Live Clerk/browser status: **BLOCKED** by external prerequisites

This section is append-only retest evidence. The original result and finding above remain unchanged as the historical result for commits `218b8b1`, `1f13243`, and `0290112`; the focused disposition below supersedes QA-3-01 for the tested fix commits only.

### Finding disposition

**QA-3-01: CLOSED for the executable code gate.** `app/dashboard/page.tsx` now calls `showRequestForm(tool)`, whose policy shows the request form for every non-owned active catalog tool regardless of current availability. Convex remains authoritative for the submitted `toolId`, `startDate`, and `endDate`.

Independent temporary behavior tests proved all four visibility combinations: non-owned available and unavailable tools show the form; owned available and unavailable tools hide it. A second temporary test created an approved loan active today, confirmed the catalog reported `available: false`, confirmed an inclusive overlapping request returned `DATE_CONFLICT`, and confirmed a request beginning the day after the loan ended succeeded. Both temporary tests passed and the temporary file was removed.

Request wiring was independently inspected: the page imports and invokes the visibility policy, renders `RequestForm` with the catalog tool, binds required bounded date inputs, submits exactly `{ toolId: tool.toolId, startDate, endDate }` through `api.loans.request`, and retains the “Request to borrow” action. Responsive source checks confirmed the auto-fit 15 rem grid, 760 px breakpoint, and stacked mobile navigation. These are source constraints, not a live viewport claim.

### Focused command evidence

| Check | Result |
|---|---|
| Exact identity | PASS; HEAD `a9b0681796847298052ae972ee9c92d27cac583f`, with `e5b5c62` and `a9b0681` ancestry checks exit 0 |
| `npm ci` | PASS, exit 0; 513 packages added, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS, exit 0 |
| `npm run typecheck` | PASS, exit 0 |
| `npm test` | PASS, exit 0; 2 files, 20/20 tests |
| Retained regression | PASS; focused Vitest run, 1 passed and 8 skipped |
| Independent temporary QA-3-01 suite | PASS; 2/2 tests, then removed |
| Focused request/responsive source checks | PASS; 11/11 assertions |
| `npm run build` | PASS, exit 0; all nine App Router routes and proxy compiled |
| `npm audit --audit-level=high` | PASS, exit 0; 0 vulnerabilities |
| Anonymous Convex push/codegen | PASS; disposable init, placeholder backend issuer, and `dev --once` all exit 0; all nine indexes added |
| Generated consistency | PASS; all five generated SHA-256 values were unchanged |
| Secret scans | PASS; zero tracked and all-history real-key-pattern matches |
| Residue checks | PASS; no `.env`, `.env.local`, `.convex`, `CLAUDE.md`, or SQLite residue after cleanup |
| Diff/scope checks | PASS; fix diff has no whitespace error, no Convex/dependency changes, original QA report was unchanged before this retest, and no temporary test remains |

### Focused coverage update

| Path | Retest status | Evidence |
|---|---|---|
| Retained TDD visibility regression | PASS | Committed focused test passes |
| Unavailable today, future nonconflicting request | PASS | Independent catalog plus mutation test |
| Inclusive overlap rejection | PASS | Independent request returned `DATE_CONFLICT` |
| Own-tool form hiding | PASS | Independent available/unavailable ownership matrix |
| Request form and mutation wiring | PASS | 8 focused source assertions plus successful typecheck/build |
| Responsive source constraints | PASS | Grid, breakpoint, and mobile navigation assertions |
| Full Phase 3 automated regression | PASS | 20/20 committed tests; lint, typecheck, build, audit all pass |
| Anonymous Convex consistency | PASS | Push succeeded; generated files byte-identical |
| Live Clerk sign-in and browser rendering | **BLOCKED** | All Clerk/Convex provider variables remain missing; Playwright, Puppeteer, Chromium, and Chrome remain unavailable |
| Live desktop/mobile usability and screenshots | **BLOCKED** | No valid provider-backed browser runtime; no screenshot or browser PASS claimed |

No new executable defect was found in the focused retest. The full manual browser plan above remains required when valid development Clerk/Convex credentials and a browser runtime are supplied.
