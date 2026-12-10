# Developer Phase 5 focused fix handoff

Date: 2026-12-10
Branch: `agent/developer`
Findings: both MEDIUM findings in `docs/reviews/phase5-final-review.md`

Commits:

- `145710e` — `fix: bound signed automation request bodies`
- `2c59577` — `docs: fix clean Convex setup order`

## Finding 1: signed HTTP prevalidation and bounded raw body

All three Convex signed HTTP routes now share this exact order:

1. exact method, path, no query, exact `Content-Type`, and absent `Content-Encoding`;
2. strict timestamp, event-ID, and signature header grammar;
3. inclusive ±300-second freshness;
4. configured shared secret;
5. explicit `Request.body` stream read from 1 through 65,536 bytes inclusive;
6. exact-byte SHA-256/HMAC and constant-time decoded 32-byte comparison;
7. envelope, route payload, derived-ID, duplicate-first, and authoritative-state checks.

No `Content-Length` value is trusted. Empty input returns `EMPTY_BODY`; overflow returns HTTP 413 `BODY_TOO_LARGE`; stream failure returns `INVALID_BODY`. Metadata/header/freshness/configuration failures occur before application body reads. The exact raw bytes collected within the limit remain the bytes hashed and parsed.

`convex/automationSigning.ts` now separates cheap header/freshness prevalidation from raw-body HMAC verification without introducing a generic middleware layer.

Focused behavior evidence proves:

- missing, malformed, stale, and future headers consume zero bytes from an instrumented 65,537-byte stream on each of the three routes;
- the oversized unsigned path creates no activity or notification;
- a validly signed empty body rejects;
- exactly 65,536 signed bytes pass the size boundary and continue to payload validation;
- 65,537 validly signed bytes reject even with a false `Content-Length: 1`;
- rejected boundary requests create no automation event or notification;
- all existing route, signature, idempotency, transition, and authorization behavior remains passing.

The two focused boundary tests passed 20/20 repeated runs. Final automation tests passed 15/15 and the complete suite passed 35/35.

## Revised exact contract

Updated artifacts:

- `docs/architecture.md`
- `orchestration/handoffs/developer-phase4-automation-contract.md`
- minimal coordinated hash/65,536 assertion in `n8n/tests/static-check.mjs`

New contract SHA-256 requiring PM reapproval:

```text
2a89def3acd4cc6904213447e0faec5fb08ff893fc62904737a4097a6cc38fe3
```

No workflow JSON, n8n runtime logic, or n8n evidence changed. The existing n8n verifier already enforced the same 65,536-byte maximum.

## Finding 2: clean Convex setup

`.env.example` intentionally omits assignments for `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL`. It cannot preselect a fake deployment.

The root README now requires this order:

1. install dependencies;
2. run `npx convex init` first;
3. preserve the generated deployment and public URL lines in ignored `.env.local`;
4. merge only Clerk values;
5. set backend Convex environment values;
6. run Convex and Next.js.

The normal account-backed interactive path is documented but explicitly not claimed as executed. A separate anonymous credential-free path is documented and was executed from a committed clean archive.

Clean-archive evidence:

- `.env.example` contained no deployment/public-URL assignment;
- `npm ci` passed;
- anonymous `convex init` generated the deployment selection and URL;
- three backend placeholder variables were set;
- native `convex dev --once` passed with all nine indexes;
- all five generated files were byte-identical to the repository;
- appending placeholder Clerk values preserved the generated Convex lines exactly;
- the temporary archive and deployment state were removed.

## Final verification

| Check | Result |
| --- | --- |
| `npm ci` | PASS; 513 installed, 514 audited, 0 vulnerabilities |
| Focused boundary repetition | PASS; 20/20 runs, two tests per run |
| `npx vitest run tests/automation.test.ts` | PASS; 15/15 |
| `npm test` | PASS; 35/35 across three files |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm run build` | PASS; nine routes and proxy |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| `node n8n/tests/static-check.mjs` | PASS |
| committed clean-archive anonymous Convex push | PASS; nine indexes and generated files 5/5 identical |
| Reviewer report preservation | PASS |
| QA report/checklist/task-board preservation | PASS |
| secret/history/residue and whitespace checks | PASS |

## Limits and requested gate

No account-backed interactive Convex prompt, real Clerk session, browser execution, hosted Convex-to-real-n8n delivery, or production deployment is claimed.

PM must approve contract hash `2a89def3acd4cc6904213447e0faec5fb08ff893fc62904737a4097a6cc38fe3` before Reviewer re-review treats the revised boundary as approved. Reviewer should then rerun the focused stream/body tests and exact clean-archive setup path.
