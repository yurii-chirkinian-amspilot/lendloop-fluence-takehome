# Developer Phase 3 handoff

Date: 2026-12-10
Branch: `agent/developer`
Implementation commits:

- `218b8b1` — `feat: add protected borrowing lifecycle`
- `1f13243` — `feat: add non-automation lending interface`

## Scope delivered

### Convex borrowing contract

- `loans.request` derives the borrower and owner server-side and rejects unauthenticated callers, own/deleted tools, malformed or impossible strict `YYYY-MM-DD` dates, past starts, reversed ranges, and overlap with approved unreturned loans.
- Conflict comparison is inclusive. An approved loan whose end date is before today and which has not been returned is treated as open-ended from its start.
- `loans.approve` and `loans.decline` allow only the listing owner and only from `pending`; approval rechecks the tool lifecycle and approved-loan conflicts.
- `loans.markReturned` allows only the listing owner and only from `approved`.
- No arbitrary status setter or admin transition override exists.
- `loans.mine` and `loans.incoming` are participant-scoped projections. `loans.listAll` remains admin-only.
- `notifications.mine` returns only persisted notifications for the authenticated profile. No notification provider or automation behavior was added.

### App Router UI

- `/` presents LendLoop, the exact tagline, the public Convex `{ name, category }` available-tool feed, and sign-in/dashboard entry.
- `/sign-in/[[...sign-in]]` renders Clerk sign-in.
- `/dashboard` supplies category filtering and future-date borrow request forms.
- `/dashboard/listings` supplies create, edit, and owner-delete operations.
- `/dashboard/requests` and `/dashboard/incoming` are separate borrower/owner views; incoming pending requests expose approve/decline and approved requests expose return.
- `/dashboard/notifications` shows only the current user's persisted mock notifications.
- `/dashboard/admin` supplies remove-any listing, list-all loans, and mark-trusted-lender controls to the admin role.
- The authenticated shell awaits `profiles.ensureCurrent` before rendering protected query components.
- `proxy.ts` protects `/dashboard(.*)` with Clerk. Convex remains the authorization boundary for direct calls.
- Responsive styling is in `app/globals.css`.

### Demo and setup

`README.md` documents:

- frontend Clerk/Convex environment requirements and backend Clerk issuer setup;
- an explicit no-real-data, three-development-account demo path;
- admin bootstrap without committing a subject or credential;
- the expected empty notifications state until Phase 4.

## Behavioral evidence

`npm test` passed **19/19** tests across two files. The Phase 3 cases cover:

- unauthenticated request/approve/decline/return denial;
- strict date syntax, impossible dates, past starts, and reversed ranges;
- own/deleted-tool rejection;
- inclusive conflict checks at request and approval time;
- overdue unreturned blocking and returned-loan release;
- owner-only transitions, including explicit admin non-override;
- repeated and invalid transition rejection;
- borrower/incoming query isolation and data minimization;
- recipient-only mock-notification projection;
- all retained Phase 2 profile, tool, admin, public-projection, and derived-availability behavior.

The first production build caught a Clerk Core 3 incompatibility with `SignedIn`/`SignedOut`. Replacing that public-page boundary with Convex `Authenticated`/`Unauthenticated`/`AuthLoading` made the executable build check pass.

## Final command evidence

| Command | Result |
| --- | --- |
| `npm ci` | exit 0; 513 installed, 514 audited, 0 vulnerabilities |
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npm test` | exit 0; 2 files, 19 tests passed |
| `npm run build` | exit 0; all nine App Router routes and proxy compiled |
| `npm audit --audit-level=high` | exit 0; 0 vulnerabilities |
| `git diff --check` | exit 0 |
| tracked/history real-key pattern scans | 0 matches |
| Phase 4 endpoint source scan | 0 matches |
| tracked `n8n/**` paths | 0 |
| local `.env.local`/`.convex`/SQLite/`CLAUDE.md` residue | 0 |

## Convex reproducibility

A final clean anonymous local cycle succeeded using only the placeholder issuer:

```bash
CONVEX_AGENT_MODE=anonymous npx convex init
CONVEX_AGENT_MODE=anonymous npx convex env set CLERK_JWT_ISSUER_DOMAIN https://placeholder.clerk.accounts.dev
CONVEX_AGENT_MODE=anonymous npx convex dev --once --typecheck disable
```

All nine schema indexes were added. SHA-256 output was byte-identical before and after regeneration:

```text
d7f6c16301755f2f67bfba61a050466469315746713d7ba037dde02a5b70a64f  convex/_generated/api.d.ts
f513058549831e85376f8d19cafaf2a4a770b6eb1b859fb371141f2c9dec0d70  convex/_generated/api.js
db177073d16a4393c7a96bcdc3a2a904e88c2432d54d138ca7715cc431982c17  convex/_generated/dataModel.d.ts
2b536ee08d434dd044efe0302aeaf4ccb00cd08af10c9f8c7bc7a6734e4aa49b  convex/_generated/server.d.ts
0cdd1d842b9458d8a6f2444c35eb9929312316a384ca76a4b1d964bedde8a6f2  convex/_generated/server.js
```

Disposable `.env.local`, `.convex`, generated agent instruction residue, and local data were removed.

## Explicit limitations

- No real Clerk or hosted Convex credentials were available, so no claim is made that a live browser Clerk session was executed. The production build and server-side Convex behavioral suite passed; QA must perform the real-provider browser flow using its own development credentials and the README demo path.
- No browser automation dependency was added merely to simulate credentials.
- No HMAC endpoint, automation transition endpoint, webhook, notification emission, overdue scheduler, or n8n workflow was implemented.

## Requested independent checks

1. Reviewer: inspect server-side loan transition and overlap policy, data projections, and absence of admin override/arbitrary status mutation.
2. QA: run the README no-real-data browser flow with development Clerk and Convex projects, including responsive layouts and direct unauthorized-call attempts.
3. Lead: keep Phase 4 closed until independent Phase 3 review/QA acceptance.
