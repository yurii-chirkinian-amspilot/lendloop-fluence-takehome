# Phase 6 Convex AI-files reproducibility re-review

## Verdict

**PASS**

Reviewed exact candidate:

```text
de8e4fe468260f4290957a9f499b0f3aea7f94fe
```

Reviewed commits:

- `781914623ecddb4407db172310a485475e57d935`
- `de8e4fe468260f4290957a9f499b0f3aea7f94fe`

No material finding remains. The root `convex.json` is valid for pinned Convex CLI `1.51.2`, and an independent clean-archive run proved that anonymous initialization and one-shot preparation no longer alter repository instructions while preserving all nine indexes and all five generated files byte-for-byte.

## Configuration verification

`7819146` adds only root `convex.json`. Its two settings are supported by the installed package:

- the bundled documentation requires `convex.json` at the project root and gives the exact schema path `./node_modules/convex/schemas/convex.schema.json`;
- that schema exists, is Draft 7, and accepts the committed document with zero validation errors;
- the installed parser accepts both `$schema` and `aiFiles.enabled`;
- the installed AI-files implementation treats `enabled: false` as disabled, suppresses setup/staleness work, and avoids adding an instruction pointer when none exists.

The CLI parsed the file during the clean-archive `init` and `dev --once` sequence without an unknown-key warning, AI-files prompt, or staleness message. `convex.json` itself remained byte-identical, SHA-256 `496f1334d430579f4de9f24f45ab934de46150cac2eb609e8a6b7fd492f1f1c3`.

## Independent clean-archive reproduction

I extracted `git archive de8e4fe` into a disposable directory, isolated its home and npm cache, and ran the documented anonymous sequence with placeholder-only backend values.

| Check | Result |
|---|---|
| `npm ci` | PASS; 513 packages, 514 audited, 0 vulnerabilities |
| Installed-schema validation | PASS; zero errors |
| `CONVEX_AGENT_MODE=anonymous npx convex init` | PASS |
| Three placeholder `convex env set` commands | PASS |
| `CONVEX_AGENT_MODE=anonymous npx convex dev --once` | PASS |
| Prepared indexes | PASS; all nine added |
| Generated files | PASS; 5/5 byte-identical |
| `AGENTS.md` | PASS; unchanged SHA-256 `cd8c1f99884f4cfed48e1b6ddbbcd4f40be25b019f287b0834d7406503321b96` |
| `CLAUDE.md` | PASS; absent before and after |
| Instruction-artifact inventory | PASS; unchanged, containing only tracked `AGENTS.md` |
| AI-files prompt/staleness output | PASS; zero matches |
| Convex instruction pointer in governance files | PASS; zero matches |
| Cleanup | PASS; disposable archive/home removed and no listener remained on ports 3210 or 3211 |

The five preserved generated files were `api.d.ts`, `api.js`, `dataModel.d.ts`, `server.d.ts`, and `server.js`. The archive created only expected ignored disposable deployment state (`.env.local` and `.convex/**`) before the entire isolated directory was removed. Nothing was written into the review worktree.

## Scope, runtime, and integrity

The complete diff from prior reviewed commit `97d8068` contains only:

- new `convex.json`;
- append-only developer audit rows;
- the developer handoff.

There is no application, Convex function/schema, workflow, package, environment template, setup runbook, QA report, acceptance checklist, or prior Reviewer report change. The only operative configuration field is the installed CLI's AI-files control; the clean push produced the same generated API/model output and the same nine indexes. No runtime deployment source, deployment selection, credential, URL, or secret was added or changed.

Focused secret scans of the changed patch and full two-commit history found zero high-confidence secrets. `git diff --check` passed. The audit retained six fields on every row and preserved the complete `97d8068` prefix byte-for-byte.

Prior Phase 6 reports remain byte-identical:

- ISSUES report: `0ba714f3a196a4b6408f58c35e2ca4381386d6108c2ecba169e40609a8aa0781`;
- PASS report: `925b961f85675d372884b00bb460453bd01bc7795ae7ffb13f4c766aca715804`.

The approved bounded contract and both workflow exports also retain their reviewed hashes. Therefore this narrow fix does not invalidate the earlier Phase 6 PASS evidence.

## Repository gates

| Gate | Result |
|---|---|
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 35/35 across 3 files |
| `npm run build` | PASS; nine routes plus proxy |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities |
| n8n static check | PASS |
| deterministic freshness boundary | PASS |
| n8n version/raw-body check | PASS; pinned 3.5.6 digest |
| Final worktree/residue check | PASS; only this report and the pending audit append are changed |

A fresh Docker import/execution rerun was not warranted for a root CLI-only AI-files setting with byte-identical workflows, application source, package lock, and prior Docker evidence. The native clean-archive Convex run directly exercised the changed behavior.

## AI-slop assessment

**PASS.** The fix is one narrow, documented configuration object. It adds no speculative abstraction, broad `any`, duplicate setup path, fake live evidence, secret, generated prose in governance files, or unsupported role/skill claim. PStack `swarm` was not used, and `no-mistakes` remains unavailable.

## Limits retained

- **BLOCKED:** live Clerk/provider/browser acceptance.
- **NOT RUN:** hosted Convex-to-real-n8n.
- **NOT RUN:** interactive account-backed Convex initialization.
- **NOT DEPLOYED:** staging and production.
- **PENDING:** publication of this updated reviewed candidate and post-publication anonymous clone/default-branch SHA verification.
- **NOT AVAILABLE:** `no-mistakes`.

The queried public `main` is `d51fa6bc8a0485385e8045bb02a30ba0c5fd5a8b`; it contains prior review `97d8068` but not this candidate `de8e4fe`. This report does not claim the updated candidate is published.

## Publication authorization

**AUTHORIZED.** The Lead may integrate this review-only artifact on candidate `de8e4fe468260f4290957a9f499b0f3aea7f94fe`, publish the resulting immutable head to public `main`, and perform the required anonymous clean-clone/default-branch verification. Keep `DEL-14` pending until the remote SHA and clean-clone checks pass. Publication does not clear any live browser, hosted integration, account-backed setup, staging, production, PStack, or unavailable-skill limit above.
