# LendLoop task board

Source of truth: `docs/master-brief.md`. The lead updates phase state only after evidence-backed gates.

| Phase | Owner(s) | State | Gate |
|---|---|---|---|
| 0. Repository and traceability | Lead | PASS | New standalone public repo; ignore/env/audit rules; no tracked secret |
| 1. Product and technical plan | PM, Developer review | PASS | PRD, architecture, acceptance matrix and precise signing/idempotency contract approved |
| 2. Data model and authorization | Developer, Reviewer | PASS | Permission tests pass; no unresolved critical/high review issue |
| 3. Borrowing flow and UI | Developer, QA | PASS (EXECUTABLE); LIVE BROWSER BLOCKED | Non-automation code/tests pass; genuine Clerk/browser evidence awaits external development credentials/runtime |
| 4. Automation and workflows | Developer, n8n Builder, Reviewer | IN PROGRESS | Two workflows parse/import; HMAC and idempotency evidence; no secret |
| 5. Final quality gate | QA, Reviewer, Lead | PENDING | Full checks and requirements evidence; no unresolved critical/high issue |
| 6. Handover | Lead, PM | PENDING | Clone-to-run README path and public repository verified |

## Current hand-off

Phases 0-2 passed. Executable Phase 3 passed after QA fix/retest and PM acceptance (`2ca3d55`); live Clerk/browser rows remain blocked, not waived. Developer now publishes the Phase 4 Convex automation implementation/contract before n8n workflow construction.
