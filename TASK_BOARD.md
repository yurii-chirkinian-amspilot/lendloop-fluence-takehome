# LendLoop task board

Source of truth: `docs/master-brief.md`. The lead updates phase state only after evidence-backed gates.

| Phase | Owner(s) | State | Gate |
|---|---|---|---|
| 0. Repository and traceability | Lead | PASS | New standalone public repo; ignore/env/audit rules; no tracked secret |
| 1. Product and technical plan | PM, Developer review | IN PROGRESS | PRD, architecture, acceptance matrix and precise signing/idempotency contract approved |
| 2. Data model and authorization | Developer, Reviewer | PENDING | Permission tests pass; no unresolved critical/high review issue |
| 3. Borrowing flow and UI | Developer, QA | PENDING | Non-automation acceptance paths reproducibly pass |
| 4. Automation and workflows | Developer, n8n Builder, Reviewer | PENDING | Two workflows parse/import; HMAC and idempotency evidence; no secret |
| 5. Final quality gate | QA, Reviewer, Lead | PENDING | Full checks and requirements evidence; no unresolved critical/high issue |
| 6. Handover | Lead, PM | PENDING | Clone-to-run README path and public repository verified |

## Current hand-off

Phase 0 passed at commit `6fd7494`. PM now executes Phase 1. Other agents perform bounded preflight only until handed an approved contract.
