# Phase 6 documentation and handover review

## Verdict

**ISSUES**

Reviewed exact candidate commit:

```text
e32a48fce419a82a1ff5c8520e4cb81670bbe3ae
```

The production, process, final-report, acceptance-state, audit, and external-limit claims are mostly accurate. Two documentation defects remain. One prevents a literal clone-to-run setup from reaching the Next.js command. The other leaves the linked n8n runbook in direct conflict with the approved contract status.

The Lead should not publish this candidate for final clean-clone verification until both fixes are committed and the focused documentation checks are repeated.

## Findings

### MEDIUM: the local setup serializes two long-running development servers without saying to use separate terminals

**Files:** `README.md:45-55`; `docs/acceptance-checklist.md:114`; `orchestration/handoffs/pm-phase6-handoff.md:11`.

The documented account-backed sequence ends with:

```bash
npx convex dev
npm run dev
```

`npx convex dev` is a watch process. It does not return during normal development, so the next command in the same shell is unreachable. The README does not tell a new reviewer to keep Convex running in one terminal and start Next.js in another.

Independent reproduction used a clean `git archive` of `e32a48f`. The documented anonymous initialization, three backend environment writes, and `convex dev --once` passed, prepared all nine indexes, and reproduced all five generated files. I then ran the same plain `npx convex dev` used by the normal setup followed by a sentinel standing in for `npm run dev`. After four seconds:

```text
plain_convex_dev_still_running_after_4s=true
following_npm_command_reachable=false
```

This does not invalidate the earlier anonymous setup evidence. It does mean the human startup order is incomplete. `DEL-06` currently presents the README local setup as a bounded PASS, while the Phase 6 gate requires a new reviewer to follow the setup without the agent transcript.

**Violated requirement:** master-brief Phase 6 clone-to-run handover gate; README local setup deliverable; truthful `DEL-06` proof.

**Smallest fix:** state that `npx convex dev` stays running in terminal A, and put `npm run dev` in terminal B after initialization and backend environment setup. Keep account-backed initialization marked NOT RUN. Recheck the rendered command order from a clean archive or clone.

### LOW: the n8n runbook still says the approved contract is pending reapproval

**File:** `n8n/README.md:3`.

The runbook says:

```text
PM reapproval is pending
```

That statement was true when the candidate contract was generated, but it is false at handover. PM reapproved the byte-identical contract in commit `75089d2`; `README.md:17`, `docs/final-report.md:55`, `docs/agent-process.md:38,57`, and `orchestration/handoffs/pm-phase6-handoff.md:51` all correctly call it approved. The exact current contract hash is still:

```text
197c842c9df2066cb40adb73ed5d7195f97d801dc4a0159fc548ce082234fb32
```

This stale line does not change workflow behavior, but it makes the linked import/setup runbook contradict the final handover and obscures whether the workflow contract may be relied on.

**Violated requirement:** README and n8n setup accuracy; internally consistent handover documentation.

**Smallest fix:** replace the pending sentence with the exact approval status and link to `orchestration/handoffs/pm-phase5-contract-reapproval-pass.md`. Do not edit the approved contract blob or historical evidence whose hashes depend on its bytes.

## Documentation assessment

### README and clone flow

The clone URL, repository name, install command, Convex initialization-before-placeholders rule, backend environment ownership, anonymous evidence boundary, n8n link, demo-admin process, fictional-data plan, and verification commands match the repository. The anonymous clean-archive sequence passed independently. The only setup-order defect is the missing two-terminal instruction above.

The README correctly states that public `main` is not the final candidate. Independent checks found:

```text
public repository HTTP: 200
visibility: public
default branch: main
origin/main: 8ac5fc1b705e9789e24f835f4cb2b4c385049294
candidate: e32a48fce419a82a1ff5c8520e4cb81670bbe3ae
```

No publication or default-branch match is claimed.

### Production notes

`docs/production-notes.md` is consistent with source and Compose:

- It separates local, staging, and production targets and labels staging/production NOT DEPLOYED.
- Its environment matrix covers Clerk browser/server values, Convex CLI/backend values, both automation origins, the shared HMAC secret, n8n encryption, host/protocol/editor/cookie settings, and UTC scheduling.
- It correctly maps `N8N_WEBHOOK_BASE_URL` to both the Convex backend and Compose's n8n `WEBHOOK_URL` input.
- It treats the current shared bidirectional key as take-home-only and requires split keys, versions, dual-key rotation, a replay store, and secret-manager access before production.
- Its 65,536-byte limit, no-encoding rule, freshness window, raw-byte HMAC, duplicate-first semantics, and narrow error distinction match source and the approved contract.
- Backup, restore, retention, monitoring, alert ownership, TLS, editor restriction, deployment, rollback, and incident-response sections describe required future controls rather than deployed controls.
- It warns against blind Convex rollback after schema/data changes and against rollback to a compromised key.

No production, staging, backup, restore, alert, rotation, rollback, or incident exercise is falsely claimed.

### Final report and acceptance checklist

The checklist has 81 unique requirement rows with the exact stated distribution:

- 54 plain PASS;
- two bounded PASS states that retain hosted and account-backed NOT RUN limits;
- 23 live Clerk/browser BLOCKED rows;
- one publication-pending row;
- one optional row.

The final report covers all 16 master checklist items and distinguishes backend/source evidence from live UI evidence. The named source, tests, QA sections, workflow files, hashes, and commands resolve. The statuses remain conservative except for the practical completeness behind `DEL-06`: its anonymous setup evidence is valid, but the normal development startup instructions need the finding above fixed before handover publication.

`DEL-14` correctly remains `PENDING: PUBLICATION`. Publishing alone must not clear the 23 browser-blocked rows or hosted integration limit.

### Process, roles, skills, and history

All 46 explicit commit references parsed from `docs/agent-process.md` resolve to commits with matching subjects. The chronology preserves original Reviewer, QA, and PM issue artifacts and identifies later fixes rather than rewriting failures.

The role ownership table matches `AGENTS.md` and `.audit/agent-launches.json`. The skill table is conservative: it lists use only where a handoff or audit row provides evidence. Assignment in the launch file is not promoted to proof.

PStack `swarm` is represented truthfully as NOT USED / NOT CLAIMED. Repository history contains HerdR role fan-out evidence, but no PStack swarm invocation evidence. `no-mistakes` is represented truthfully as NOT AVAILABLE. No executable, package, configuration, skill, or initialized marker was found, and no document marks it PASS.

The audit has six fields on every row and is append-only relative to `db25e20`. Phase 6 rows preserve publication, live browser, hosted integration, and account-backed setup limits.

## Integrity, security, and writing checks

- All 36 relative links and Markdown anchors in the reviewed handover files resolved.
- All 19 Markdown tables in the reviewed handover files had consistent column counts.
- Explicit repository paths in the final report and PM handoff resolved.
- Contract, workflow, and exported verifier hashes matched the final report exactly.
- Changed-document, tracked-file, workflow, and high-confidence secret scans found no credential or private-key material.
- No generated signature or active environment file remained after execution.
- The public repository was reachable, but its default branch remained the documented old SHA.
- No material vague AI filler, speculative feature, fake role claim, or fake live/hosted/production claim was found. Some documents use long sentences and dash punctuation, but the content is concrete and does not create another handover defect.

## Independent command evidence

| Check | Result |
|---|---|
| Exact candidate and ancestry | PASS; `e32a48f` directly follows final QA `db25e20` |
| Full-history and candidate `git diff --check` | PASS |
| Relative links and anchors | PASS; 36/36 |
| Reviewed Markdown table shapes | PASS; 19/19 |
| Checklist identity and status counts | PASS; 81 unique rows, exact PM distribution |
| Agent-process commit identities | PASS; 46/46 explicit refs resolve |
| Audit shape and append-only prefix | PASS; 218 rows before this review, six fields each, `db25e20` prefix preserved |
| Contract and workflow identities | PASS; all reported SHA-256 values match |
| `npm ci` | PASS; 513 installed, 514 audited, zero vulnerabilities |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS; 3 files, 35/35 tests |
| `npm run build` | PASS; nine routes and Clerk proxy |
| `npm audit --audit-level=high` | PASS; zero vulnerabilities |
| n8n static, exact freshness, evidence comparison, and version checks | PASS |
| Compose configuration with placeholders | PASS |
| Fresh n8n Docker import/publish/execution | PASS; two workflows, 19 signed requests, expected effects and visible terminal failure |
| Clean-archive anonymous Convex setup | PASS; nine indexes and 5/5 generated files identical |
| Plain `npx convex dev` followed by next-command sentinel | ISSUES; watcher remained active, next command did not run |
| Public repository and default SHA | PASS for documented pending state; HTTP 200, public, `main=8ac5fc1` |
| PStack swarm claim scan | PASS; no invocation claim or evidence |
| `no-mistakes` availability | NOT AVAILABLE; not run or marked PASS |
| Secret and residue cleanup | PASS; zero containers, volumes, networks, listeners, env files, and scratch directories |

## External limits retained

- **BLOCKED:** live Clerk/provider/browser acceptance.
- **NOT RUN:** hosted Convex-to-real-n8n.
- **NOT RUN:** interactive account-backed Convex initialization.
- **NOT DEPLOYED:** staging and production.
- **PENDING:** public final-candidate publication and post-publication anonymous clone/SHA verification.
- **NOT AVAILABLE:** `no-mistakes`.

## Publication recommendation

**DO NOT PUBLISH THIS CANDIDATE FOR FINAL CLEAN-CLONE VERIFICATION YET.** Fix the two documentation lines above, re-run link/table/status checks, and perform a focused Reviewer re-review. After that, the Lead may publish the corrected candidate and run the documented anonymous clone/default-branch verification. Publication will not clear the live Clerk/browser or hosted integration limits.
