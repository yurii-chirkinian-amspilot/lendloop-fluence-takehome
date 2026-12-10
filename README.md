# LendLoop

A small Fluence take-home project: a neighborhood tool-lending board built with Next.js App Router, strict TypeScript, Clerk, Convex, and self-hosted n8n.

The assignment source of truth is [`docs/master-brief.md`](docs/master-brief.md). The application includes the public catalog, Clerk/Convex authenticated dashboard, owner-scoped listing management, controlled borrowing transitions, admin operations, a recipient-scoped mock-notification view, the signed Convex automation contract, and two importable self-hosted n8n workflows.

## Current status

The locally executable gate passes: lint, strict typecheck, 35/35 tests, production build, anonymous Convex preparation, and fresh n8n 3.5.6 import/execution have recorded evidence. **Full acceptance remains BLOCKED** because real Clerk/provider credentials and a browser runtime were unavailable. Hosted Convex-to-real-n8n, interactive account-backed Convex initialization, staging, and production are **NOT RUN / NOT DEPLOYED**. Local Docker automation evidence uses `n8n/tests/mock-convex.mjs` and is not a live integration claim.

See:

- [`docs/final-report.md`](docs/final-report.md) — concise requirement status and remaining blockers;
- [`docs/qa-test-report.md`](docs/qa-test-report.md) — commands, counts, hashes, and manual browser plan;
- [`docs/production-notes.md`](docs/production-notes.md) — production topology and controls not yet deployed;
- [`docs/agent-process.md`](docs/agent-process.md) — factual multi-agent chronology, findings, and skills evidence;
- [`docs/architecture.md`](docs/architecture.md) and the [approved automation contract](orchestration/handoffs/developer-phase4-automation-contract.md) — technical boundaries.

## Clone and navigate

```bash
git clone https://github.com/yurii-chirkinian-amspilot/lendloop-fluence-takehome.git
cd lendloop-fluence-takehome
npm ci
```

Lead publication evidence is complete for exact tested publication SHA `9bbc021edf0a715e4bcdcc95e6ff03ba0d03ddaa`: public `origin/main` and a separate anonymous HTTPS clone matched that SHA, and the GitHub page returned HTTP 200. The clone passed the documented install, application, n8n, Compose, full workflow integration, and anonymous Convex preparation checks recorded in [`docs/final-report.md`](docs/final-report.md#publication-and-anonymous-clone-evidence).

The documentation-only publication closeout commit containing this sentence is newer than `9bbc021` and is **not** claimed to have received that clone test. After pushing it, the Lead must verify that public `main` and a new anonymous HTTPS clone both resolve to the resulting closeout SHA.

## Local backend setup

Prerequisites: Node.js 20.9 or newer, npm 11, a Clerk application, and a Convex account for the normal interactive development path.

First let Convex select or create the deployment and generate its local values:

```bash
npm ci
npx convex init
```

Do **not** copy `.env.example` over `.env.local`. Convex writes the real development `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` selections there. Preserve those generated lines, then edit that same ignored `.env.local` and add only your Clerk values from `.env.example`:

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<your-development-publishable-key>
CLERK_SECRET_KEY=<your-development-secret-key>
CLERK_JWT_ISSUER_DOMAIN=<your-convex-jwt-template-issuer>
```

Configure Clerk's Convex JWT template, then set backend-only values on the deployment already selected by `convex init`:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN <your-convex-jwt-template-issuer>
npx convex env set AUTOMATION_SHARED_SECRET <long-random-local-secret>
npx convex env set N8N_WEBHOOK_BASE_URL <n8n-base-url>
```

After initialization and all three backend environment commands succeed, open two terminals at the repository root in this order:

**Terminal A — persistent Convex watcher**

```bash
npx convex dev
```

Wait for its initial backend preparation to succeed, then leave it running. `npx convex dev` is a persistent watcher and does not normally return to the shell.

**Terminal B — Next.js development server**

Only after Terminal A has initialized the backend, open Terminal B and run:

```bash
npm run dev
```

Do not place `npm run dev` after `npx convex dev` in the same shell; the watcher in Terminal A must remain running while Next.js runs in Terminal B.

The normal account-backed `npx convex init` path above is the intended interactive workflow, but account-backed initialization remains **NOT RUN** in repository evidence. The reproducible credential-free push/codegen path is a separate one-shot flow using an anonymous disposable local deployment:

```bash
npm ci
CONVEX_AGENT_MODE=anonymous npx convex init
CONVEX_AGENT_MODE=anonymous npx convex env set CLERK_JWT_ISSUER_DOMAIN https://placeholder.clerk.accounts.dev
CONVEX_AGENT_MODE=anonymous npx convex env set AUTOMATION_SHARED_SECRET lendloop-public-local-test-secret
CONVEX_AGENT_MODE=anonymous npx convex env set N8N_WEBHOOK_BASE_URL http://127.0.0.1:5678
CONVEX_AGENT_MODE=anonymous npx convex dev --once
```

That anonymous path proves native preparation, push, indexes, and generated-file consistency only; it does not provide a real Clerk session or live n8n delivery. A `CLERK_JWT_ISSUER_DOMAIN` value in `.env.local` or the invoking shell does **not** replace the `convex env set` backend value required while Convex prepares `auth.config.ts`.

Keep actual Clerk, Convex, and automation values only in ignored local environment files or service configuration. `.env.example` contains merge references/placeholders but intentionally omits `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL`. `AUTOMATION_SHARED_SECRET` and `N8N_WEBHOOK_BASE_URL` must be set in the selected Convex backend environment, not only locally.

## Automation and n8n

Convex exposes signed `POST` routes at `/automation/overdue-loans`, `/automation/borrow-notifications`, and `/automation/overdue-reminders`. Loan creation and each successful status transition atomically store a stable outbound event before scheduling signed delivery to `/webhook/lendloop-borrow-request` under `N8N_WEBHOOK_BASE_URL`. Failed deliveries remain in `automationEvents` with a narrow outcome and bounded retry count; they do not roll back the loan.

The exact raw-body canonicalization, headers, schemas, derived event IDs, responses, and fixed vector are published in [`orchestration/handoffs/developer-phase4-automation-contract.md`](orchestration/handoffs/developer-phase4-automation-contract.md). Convex derives notification recipients and display content from stored records. n8n never supplies an authoritative recipient, status, message, or tool name.

Docker Compose pins self-hosted n8n 3.5.6 by image digest. After creating an ignored `.env` from `.env.example`, start it with:

```bash
docker compose --env-file .env up -d n8n
```

Import, publish, environment, raw-body, retry, manual-execution, and test instructions are in [`n8n/README.md`](n8n/README.md). The workflow verification evidence uses a test-only mock Convex HTTP boundary and does not claim a live Clerk/Convex integration or production deployment.

The authenticated dashboard shell calls the no-argument `profiles.ensureCurrent` mutation after Clerk authentication and waits for it before protected queries. No profile subject, role, trusted flag, tool owner, loan status, or availability value comes from browser authority.

The browser integration requires real development values for `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and `NEXT_PUBLIC_CONVEX_URL`. Activate Clerk's Convex integration so `ConvexProviderWithClerk` can obtain the `convex` JWT. The production build can verify route compilation without those credentials, but a real sign-in flow and browser-to-Convex session cannot be claimed until a reviewer supplies their own development applications.

## Demo admin setup

There is intentionally no role-management endpoint or product UI. To make a demo admin:

1. Authenticate the demo account and let `profiles.ensureCurrent` create its default `user` profile.
2. In the Convex dashboard for your own development deployment, open the `profiles` table and change only that profile's `role` from `user` to `admin`.
3. Leave `clerkSubject` and `trustedLender` unchanged.

This is a local server-side maintenance step. Never put a Clerk subject or admin setup token in source control. Calling `profiles.ensureCurrent` again preserves the admin role.

## No-real-data demo setup

Use three Clerk development accounts containing no real names, contact details, or neighborhood data: `demo-user-a`, `demo-user-b`, and `demo-admin`.

1. Sign in once as each account and open `/dashboard`; the shell creates one default user profile for each.
2. Apply the Demo admin setup step above to `demo-admin`.
3. As `demo-user-a`, create example listings such as `Demo drill` / `Power tools` and `Demo ladder` / `Access` with fictional descriptions.
4. As `demo-user-b`, request `Demo drill` for a future inclusive UTC range. Verify own-tool and invalid-date requests are rejected.
5. As `demo-user-a`, use Incoming requests to approve or decline, then mark an approved loan returned. My requests and Incoming requests remain separately scoped.
6. As `demo-admin`, view all loans, mark a listing's lender Trusted, and remove another user's listing. A normal user receives no admin controls and direct Convex calls still reject.
7. The Notifications route is expected to be empty until the Phase 4 n8n workflows persist mock notifications; do not insert fake provider evidence.

This setup is deliberately manual so no Clerk subject, credential, or personal fixture is committed.

## Verification

Credential-free repository checks:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm audit --audit-level=high
node n8n/tests/static-check.mjs
node n8n/tests/freshness-boundary.mjs
bash n8n/tests/version-check.sh
bash n8n/tests/run-docker-integration.sh
```

The final committed suite contains 35 tests across three files. It covers unauthenticated denial, profile defaults/retries/concurrent first calls, owner isolation, normal-user admin denial, admin powers, catalog authorization/projection, availability and loan transitions, bounded signed routes, and idempotent automation write-backs. The Docker integration starts from a fresh isolated n8n volume, imports and publishes both workflows, and uses generated test secrets plus a local mock Convex boundary.

Commands requiring real Clerk/Convex accounts or a browser are intentionally separate and remain blocked/not run; use the QA manual plan rather than treating the credential-free checks as live acceptance. Production prerequisites and release/rollback steps are in [`docs/production-notes.md`](docs/production-notes.md).
