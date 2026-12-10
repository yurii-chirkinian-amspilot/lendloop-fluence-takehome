PASS

# PM Phase 3 acceptance decision

## Verdict

The executable non-automation scope is accepted at commit `67a8d97`. The only reported executable defect, QA-3-01, is closed by fix commit `e5b5c62` and the focused QA retest appended in `67a8d97`.

Live Clerk, provider-backed Convex sessions, browser rendering, browser interaction, responsive viewport execution, screenshots, and network traces remain **BLOCKED** by missing external development credentials and an unavailable browser runtime. No browser-dependent acceptance row is marked PASS.

Phase 4 may open. This sequencing decision does not waive the blocked live-browser evidence. Those rows must remain blocked and must be executed when the external prerequisites exist before the final quality gate can claim full product acceptance.

## Exact reviewed commits

| Commit | Role in the decision |
|---|---|
| `218b8b1ee87e922676fd0529e7c960763a4fe2f1` | Protected borrowing lifecycle and behavior tests |
| `1f132431b75148e58709af0cfd4a48d6e6feec98` | Non-automation App Router interface |
| `0290112b4bbd81baa19bb11f0147423debabc396` | Original Developer Phase 3 handoff |
| `c455f9677123d35fe4ce6694e2452b93a3b9ab52` | Original QA result with QA-3-01 and live-browser blockers |
| `e5b5c62d335a9f764056b2874dff119eec250c7a` | Focused QA-3-01 fix |
| `a9b0681796847298052ae972ee9c92d27cac583f` | Developer fix handoff |
| `67a8d972ff74098c5f1fd625a78a10c1b407cdad` | Focused QA retest and current acceptance base |

All seven commits are ancestors of the reviewed HEAD in the stated order. The original QA report at `c455f96` is byte-identical through `a9b0681`; `67a8d97` appends the focused retest instead of rewriting the original ISSUES result.

## Accepted executable evidence

The PM independently reproduced the following at `67a8d97`:

| Check | Result |
|---|---|
| `npm ci` | PASS, exit 0; 513 packages added, 514 audited, 0 vulnerabilities |
| `npm run lint` | PASS, exit 0 |
| `npm run typecheck` | PASS, exit 0 |
| `npm test` | PASS, exit 0; 2 files and 20/20 tests |
| Focused QA-3-01 regression | PASS, exit 0; 1 passed and 8 skipped |
| `npm run build` | PASS, exit 0; all nine App Router routes and proxy compiled |
| `npm audit --audit-level=high` | PASS, exit 0; 0 vulnerabilities |
| Exact commit identity and ancestry | PASS |
| Original QA report preservation | PASS; original 13,556 bytes retained and 4,481 retest bytes appended |
| Static source contract | PASS, 14/14 checks; this is not browser execution |
| Phase 3 committed diff whitespace | PASS |

The 20 committed behavior tests and QA's independent temporary tests cover identity-derived profile defaults, profile concurrency, owner-only listing changes, exact public projection, normal-user admin denial, exact admin powers, strict UTC dates, inclusive overlap, overdue blocking, approval conflict recheck, controlled transitions, participant-scoped views, and notification recipient isolation.

QA-3-01 is closed at the executable layer. The current request-form policy returns true for every non-owned active catalog tool without using current availability. The retained regression passes. QA's focused temporary tests also proved the complete ownership/current-availability visibility matrix, a future nonconflicting request after a current loan, and inclusive overlap rejection. Convex remains authoritative for submitted dates and conflicts.

The accepted checklist PASS rows are limited to requirements with complete non-browser evidence: `S-01`, `S-02`, `S-04`, `AUTH-01` through `AUTH-04`, `AUTH-06` through `AUTH-09`, `AUTH-12`, and `STATE-01` through `STATE-03`.

## Blocked external prerequisites

The PM independently confirmed that these variables are absent: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT`, and `CLERK_JWT_ISSUER_DOMAIN`. `.env` and `.env.local` are absent. Playwright, `@playwright/test`, Puppeteer, Chromium, Chrome, and equivalent executables are unavailable.

The following checklist rows remain `BLOCKED: LIVE CLERK/BROWSER`:

- `S-03`;
- `PUB-01` through `PUB-06`;
- `APP-01` through `APP-13`;
- `AUTH-05` and `AUTH-13`.

Backend tests and source assertions for those rows are accepted as partial evidence only. They do not prove Clerk redirect/session behavior, provider-backed browser-to-Convex calls, rendered forms, interactive filtering, user/admin browser flows, responsive usability, screenshots, or network data minimization.

To unblock them, a reviewer must supply their own development Clerk and Convex projects, configure Clerk's Convex JWT template and the Convex backend issuer, run both services, use fictional accounts, execute the manual browser plan in `docs/qa-test-report.md`, and retain genuine screenshots or traces. No real personal or client data may be used.

## Scope not accepted in this decision

Phase 4 automation is not implemented or tested at the reviewed commits. There is no `n8n/**` tree and no signed automation endpoint source. All n8n, HMAC, idempotent write-back, Docker Compose, and workflow execution rows remain `PLANNED`. This decision makes no automation execution claim.

## Phase progression

- Executable Phase 3 gate: **PASS**.
- Original QA-3-01: **CLOSED** for the tested fix commits.
- Live Clerk/provider/browser acceptance: **BLOCKED** by external prerequisites.
- Phase 4 implementation: **MAY OPEN**.
- Final quality gate: **MUST retain the blocked browser rows until genuine execution evidence exists**.
- Task-board state changes remain Lead-owned; this PM artifact records the acceptance decision but does not edit `TASK_BOARD.md`.
