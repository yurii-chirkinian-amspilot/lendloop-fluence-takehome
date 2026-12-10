PASS

# Developer Phase 2 focused fix handoff

## Scope

Fixed exactly the two material findings in `docs/reviews/phase2-code-review.md`. The Reviewer report is unchanged. No authorization behavior, schema, test expectation, application UI, loan transition, automation endpoint, or n8n artifact was added or changed.

## Fixes

### 1. Pinned-CLI generated artifacts

Removed the three hand-written files:

- `convex/_generated/api.ts`
- `convex/_generated/dataModel.ts`
- `convex/_generated/server.ts`

Committed the exact default output from pinned `convex@1.51.2`:

- `convex/_generated/api.js`
- `convex/_generated/api.d.ts`
- `convex/_generated/dataModel.d.ts`
- `convex/_generated/server.js`
- `convex/_generated/server.d.ts`

No `convex.json` override was added; code generation remains the CLI default JS plus declarations. `convex/tsconfig.json` is also the unmodified CLI-created Convex function TypeScript configuration.

Generation used only an anonymous local deployment and the non-secret placeholder issuer `https://placeholder.clerk.accounts.dev`:

```bash
CONVEX_AGENT_MODE=anonymous npx convex init
CONVEX_AGENT_MODE=anonymous npx convex env set \
  CLERK_JWT_ISSUER_DOMAIN https://placeholder.clerk.accounts.dev
CONVEX_AGENT_MODE=anonymous npx convex dev --once --typecheck disable
```

The push exited 0 and added all nine application indexes. The disposable `.convex` database and `.env.local` selection were removed afterward and remain ignored. Convex's transient AI-file additions were not retained: the repository `AGENTS.md` was restored unchanged and transient `CLAUDE.md` was removed.

### 2. Convex backend Clerk issuer setup

`README.md` now gives the exact sequence:

```bash
npx convex init
npx convex env set CLERK_JWT_ISSUER_DOMAIN <issuer>
npx convex dev
```

It explicitly states that `.env.local` and invoking-shell values do not set the selected Convex backend environment variable required while preparing `auth.config.ts`. It also distinguishes local Next.js/CLI selection values from backend deployment environment values.

## Clean reproducibility proof

A temporary directory was populated with `git archive HEAD`, its prior `convex/_generated` tree was removed, and the committed lockfile was installed with `npm ci`. The anonymous init, placeholder backend env set, and one-shot local deployment commands above were then run from that clean source.

The check asserted exactly five generated filenames and ran:

```bash
diff -qr <clean>/convex/_generated <worktree>/convex/_generated
```

Result: exit 0 with no differences. SHA-256 values from both trees were identical:

```text
75f9ec77c31f6884e2c364e4e3af5a3920b6033658ae23679cf353cb556c674d  api.d.ts
f513058549831e85376f8d19cafaf2a4a770b6eb1b859fb371141f2c9dec0d70  api.js
db177073d16a4393c7a96bcdc3a2a904e88c2432d54d138ca7715cc431982c17  dataModel.d.ts
2b536ee08d434dd044efe0302aeaf4ccb00cd08af10c9f8c7bc7a6734e4aa49b  server.d.ts
0cdd1d842b9458d8a6f2444c35eb9929312316a384ca76a4b1d964bedde8a6f2  server.js
```

The temporary clean source and its anonymous local state were deleted by the command trap. A second run applied the exact staged binary diff to a fresh `git archive HEAD`, removed only that candidate tree's generated directory, and repeated `npm ci`, anonymous init, backend env set, and one-shot deployment. Its five generated files and CLI-created `convex/tsconfig.json` were byte-identical to the staged worktree; the command printed `staged_clean_codegen_reproduction=PASS`.

## Verification

| Command/check | Result |
|---|---|
| `npm ci` | Exit 0; 513 packages installed, 514 audited, 0 vulnerabilities. |
| `npm run lint` | Exit 0. |
| `npm run typecheck` | Exit 0 with strict TypeScript. |
| `npm test` | Exit 0; 1 file, all 11 tests passed. |
| `npm run build` | Exit 0; production App Router build completed for `/` and `/_not-found`. |
| Anonymous `convex dev --once --typecheck disable` | Exit 0; functions ready and nine indexes added. |
| Clean-source generated-tree comparison | Exit 0; exact filename set and byte-for-byte content matched. |
| Exact staged-candidate clean reproduction | Exit 0; five generated files and `convex/tsconfig.json` were byte-identical. |
| Generated-file SHA-256 check | Exit 0; all five hashes matched the clean run. |
| Local-state residue check | Exit 0; zero `.convex`, `.env.local`, or local SQLite paths remain. |
| Tracked/untracked credential-pattern scan | Exit 0; zero matches. |
| All-history credential-pattern scan | Exit 0; zero matches. |
| `git diff --check` | Exit 0. |
| Reviewer preservation check | `git diff --exit-code HEAD -- docs/reviews/phase2-code-review.md` exited 0. |

`npm ci` continued to emit the already disclosed npm deprecation warning for pinned `eslint@9.39.5`; installation and audit still passed.

## Limits

- The local Convex run was anonymous and disposable. No Convex cloud account, real deployment, Clerk credential, user data, or client asset was used.
- The placeholder issuer proves deployment preparation and code generation, not a real Clerk login.
- No Phase 2 runtime behavior changed, so the existing 11 behavior tests remain the applicable suite.

## Gate recommendation

**Focused fix: PASS. Full Phase 2 gate: PENDING FOCUSED RE-REVIEW.** The Reviewer should verify generated-file reproducibility and README backend-environment setup, then confirm whether both medium findings are closed.
