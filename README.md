# LendLoop

A small Fluence take-home project: a neighborhood tool-lending board built with Next.js App Router, strict TypeScript, Clerk, Convex, and self-hosted n8n.

The assignment source of truth is [`docs/master-brief.md`](docs/master-brief.md). Phase 2 currently implements the Convex data model, profile initialization, listing authorization, admin authorization, and public data-minimized tool projection. Borrowing UI, loan transitions, automation endpoints, and n8n workflows belong to later gated phases.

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

The Phase 3 authenticated dashboard shell must call the no-argument `profiles.ensureCurrent` mutation after Clerk authentication and wait for it before protected queries. No profile subject, role, trusted flag, tool owner, status, or availability value comes from browser authority.

## Demo admin setup

There is intentionally no role-management endpoint or product UI. To make a demo admin:

1. Authenticate the demo account and let `profiles.ensureCurrent` create its default `user` profile.
2. In the Convex dashboard for your own development deployment, open the `profiles` table and change only that profile's `role` from `user` to `admin`.
3. Leave `clerkSubject` and `trustedLender` unchanged.

This is a local server-side maintenance step. Never put a Clerk subject or admin setup token in source control. Calling `profiles.ensureCurrent` again preserves the admin role.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

The Convex behavior suite covers unauthenticated denial, profile defaults/retries/concurrent first calls, owner isolation, normal-user admin denial, admin powers, authenticated catalog authorization, derived availability, and the exact two-field public projection.
