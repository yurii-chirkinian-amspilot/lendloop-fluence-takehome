# LendLoop

A small Fluence take-home project: a neighborhood tool-lending board built with Next.js App Router, strict TypeScript, Clerk, Convex, and self-hosted n8n.

The assignment source of truth is [`docs/master-brief.md`](docs/master-brief.md). The application includes the public catalog, Clerk/Convex authenticated dashboard, owner-scoped listing management, controlled borrowing transitions, admin operations, and a recipient-scoped mock-notification view. Signed automation endpoints and n8n workflows remain a later gated phase.

## Local backend setup

Prerequisites: Node.js 20.9 or newer, npm 11, a Clerk application, and a Convex development deployment.

```bash
npm ci
cp .env.example .env.local
npx convex init
npx convex env set CLERK_JWT_ISSUER_DOMAIN <issuer>
npx convex dev
npm run dev
```

Configure Clerk to issue the Convex JWT template, then replace `<issuer>` with that template's issuer URL. `npx convex init` selects or creates the development deployment before the `convex env set` command writes the issuer to that selected Convex backend environment. A `CLERK_JWT_ISSUER_DOMAIN` value in `.env.local` or the invoking shell does **not** set the backend environment value required while Convex prepares `auth.config.ts`. `.env.local` instead holds local Next.js values and Convex CLI deployment selection; keep it ignored. `npx convex dev` regenerates `convex/_generated/**` and pushes the functions after the backend value is set.

Keep actual Clerk, Convex, and automation values only in ignored local environment files or service configuration; `.env.example` contains placeholders.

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

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

The Convex behavior suite covers unauthenticated denial, profile defaults/retries/concurrent first calls, owner isolation, normal-user admin denial, admin powers, authenticated catalog authorization, derived availability, and the exact two-field public projection.
