# LendLoop acceptance checklist

## Use of this checklist

This matrix maps every requirement in `docs/master-brief.md`, section 1, to planned implementation and evidence. `PLANNED` means the contract covers the requirement but implementation evidence is not complete. `PASS` requires the full evidence named in the row. `BLOCKED: LIVE CLERK/BROWSER` means executable backend or source evidence may pass, but the row still requires provider-backed browser execution that could not run without external development credentials and a browser runtime.

A reviewer may change an item to `PASS` only with a committed artifact and reproducible command, test output, trace, screenshot, import result, or public repository check. Browser-dependent rows remain blocked until real browser evidence exists. JSON parsing is not n8n import or execution evidence. A failure is `ISSUES`; a missing external prerequisite is `BLOCKED`, not PASS. A bounded `PASS` names the exact unexecuted external path in the status itself. Publication evidence applies to the exact tested SHA it names; a later documentation-only closeout head requires its own post-push SHA check.

## Stack and public experience

| ID | Requirement | Planned artifact | Required future evidence | Current evidence state |
|---|---|---|---|---|
| S-01 | Next.js with App Router | `app/**`, package configuration | Production build plus route inspection | PASS |
| S-02 | TypeScript with strict boundary validation | TypeScript configuration, application and Convex source | Strict typecheck command and boundary tests | PASS |
| S-03 | Clerk authentication | Clerk provider, middleware, sign-in route, Convex auth configuration, authenticated shell initialization | Sign-in trace, shell-before-protected-query trace, and unauthenticated denial tests | BLOCKED: LIVE CLERK/BROWSER |
| S-04 | Convex data layer and backend logic | `convex/**` | Typecheck, behavior tests, and local query/mutation evidence | PASS |
| S-05 | Self-hosted n8n through Docker Compose | `docker-compose.yml`, `n8n/**` | Fresh container startup, recorded n8n version, health/access evidence | PASS |
| PUB-01 | Public brand is `LendLoop` | Public App Router page | Browser screenshot or trace | BLOCKED: LIVE CLERK/BROWSER |
| PUB-02 | Public page has a short tagline | Public App Router page | Browser screenshot or trace | BLOCKED: LIVE CLERK/BROWSER |
| PUB-03 | Public read-only list comes from Convex and includes available tools | Public page and allowlisted public Convex query | Query behavior test plus browser evidence with fixture | BLOCKED: LIVE CLERK/BROWSER |
| PUB-04 | Public list shows only tool name and category | Public Convex projection | Exact response-shape test proving owner and extra fields are absent | BLOCKED: LIVE CLERK/BROWSER |
| PUB-05 | Public page does not reveal owner details | Public Convex projection | Adversarial response inspection and automated omission test | BLOCKED: LIVE CLERK/BROWSER |
| PUB-06 | Clerk-backed “Sign in to lend or borrow” entry point | Public page and Clerk sign-in route | Browser trace from entry point to Clerk | BLOCKED: LIVE CLERK/BROWSER |

## Authenticated experience

| ID | Requirement | Planned artifact | Required future evidence | Current evidence state |
|---|---|---|---|---|
| APP-01 | Create a listing with name, category, condition, and short description | Listing form and owner-derived Convex mutation | Valid create test and browser trace | BLOCKED: LIVE CLERK/BROWSER |
| APP-02 | Edit only own listings | Owner-authorized Convex mutation and edit UI | Own success and other-owner denial tests | BLOCKED: LIVE CLERK/BROWSER |
| APP-03 | Delete only own listings for a normal user | Soft-delete mutation and My listings UI | Own success, other-owner denial, and preservation of active-loan return/reminder behavior | BLOCKED: LIVE CLERK/BROWSER |
| APP-04 | Request another user's available tool for a date range | Request form and intent-specific Convex mutation | Valid request, own-tool denial, inactive/conflict denial, and date validation tests | BLOCKED: LIVE CLERK/BROWSER |
| APP-05 | Approve requests for own tools | Intent-specific owner mutation | Owner success and non-owner denial tests | BLOCKED: LIVE CLERK/BROWSER |
| APP-06 | Decline requests for own tools | Intent-specific owner mutation | Owner success and non-owner denial tests | BLOCKED: LIVE CLERK/BROWSER |
| APP-07 | Mark an approved loan returned when the user owns the tool | Intent-specific owner mutation | Owner success, borrower denial, other-user denial, and wrong-state tests | BLOCKED: LIVE CLERK/BROWSER |
| APP-08 | See all active tools with derived availability status | Authenticated catalog query and All tools view | Fixtures for available, future-reserved, current, and overdue tools plus browser evidence | BLOCKED: LIVE CLERK/BROWSER |
| APP-09 | Filter tools by category | All tools category control | Browser or component behavior test | BLOCKED: LIVE CLERK/BROWSER |
| APP-10 | Separate My listings view | Owner-scoped query and route/view | Cross-user fixture test plus browser evidence | BLOCKED: LIVE CLERK/BROWSER |
| APP-11 | Separate My requests view | Borrower-scoped query and route/view | Cross-user fixture test plus browser evidence | BLOCKED: LIVE CLERK/BROWSER |
| APP-12 | Separate Incoming requests view | Owner-scoped query and route/view | Cross-user fixture test plus browser evidence | BLOCKED: LIVE CLERK/BROWSER |
| APP-13 | Interface is simple, minimal, and usable | App Router pages and focused components | QA desktop/mobile basic usability check; no animation or design-system dependency | BLOCKED: LIVE CLERK/BROWSER |

## Roles, permissions, and state

| ID | Requirement | Planned artifact | Required future evidence | Current evidence state |
|---|---|---|---|---|
| AUTH-01 | Exactly two application roles: `user` and `admin` | Convex profile validator and schema | Schema/type inspection and invalid-role test | PASS |
| AUTH-02 | User creates, edits, and deletes only own listings | Server-side identity and owner checks | Unauthenticated, own, and other-owner behavior tests | PASS |
| AUTH-03 | User acts only on a request where they are lender or borrower, as appropriate | Intent-specific loan functions and scoped queries | Owner, borrower, unrelated-user, and invalid-state matrix tests | PASS |
| AUTH-04 | Admin can remove any listing | Admin-authorized soft-delete path | Normal-user denial, admin success on another user's listing, and historical-loan preservation tests | PASS |
| AUTH-05 | Admin can view all loans | Admin-only query and Admin view | Normal-user denial, admin complete-result test, and browser evidence | BLOCKED: LIVE CLERK/BROWSER |
| AUTH-06 | Admin can mark a lender Trusted Lender | Admin-only one-way profile mutation and Admin view | Normal-user denial, admin success, and repeated-safe-state test | PASS |
| AUTH-07 | Admin additions do not silently grant edit-any or loan-transition-any | Permission rules in `docs/PRD.md` and Convex checks | Admin-as-unrelated-user denial tests | PASS |
| AUTH-08 | Authorization is enforced in sensitive Convex queries | Convex query modules | Independent authorization inventory and denial tests | PASS |
| AUTH-09 | Authorization is enforced in Convex mutations | Convex mutation modules | Independent authorization inventory and denial tests | PASS |
| AUTH-10 | Authorization is enforced in Convex actions | Internal/public action boundaries | Export inventory, source review, and direct-call denial tests where callable | PASS |
| AUTH-11 | Authorization is enforced in Convex HTTP endpoints | Signed automation routes | Unsigned, bad-signature, stale, future, schema, and state rejection tests | PASS |
| AUTH-12 | React visibility is not treated as authorization | UI plus Convex enforcement | Direct function/HTTP adversarial tests that bypass UI | PASS |
| AUTH-13 | Authenticated profile initialization has one idempotent owner | No-argument `profiles.ensureCurrent`, indexed subject lookup, and authenticated dashboard-shell gate | Unauthenticated rejection; default `user` and false trusted flag; repeat returns same unchanged profile; concurrent first calls store one profile; caller cannot choose subject, role, or trusted status | BLOCKED: LIVE CLERK/BROWSER |
| STATE-01 | Tool state and availability are server-owned | Tool lifecycle and availability functions | Soft-delete, conflict, current status, and no-client-boolean tests | PASS |
| STATE-02 | Request/loan transitions are controlled and minimal | `pending`, `approved`, `declined`, `returned` validators and intent mutations | Full valid/invalid transition table tests | PASS |
| STATE-03 | Invalid date ranges reject cleanly | UTC date parser and request mutation | Past start, malformed date, end-before-start, and overlap tests | PASS |

## Borrow request notification workflow

| ID | Requirement | Planned artifact | Required future evidence | Current evidence state |
|---|---|---|---|---|
| N8N-B-01 | Export an importable borrow-request notification workflow | `n8n/workflows/borrow-request-notification.json` | JSON parse and fresh n8n import result with version | PASS |
| N8N-B-02 | Trigger when a borrow request is created or changes status | Convex source events and webhook workflow | Creation, approve, decline, and return execution evidence | PASS |
| N8N-B-03 | Convex calls the n8n webhook | Convex internal delivery action and configured webhook URL | Recorded signed request and successful n8n execution | PASS (EXECUTABLE CONTRACT); HOSTED CONVEX-TO-REAL-N8N NOT RUN |
| N8N-B-04 | n8n notifies the relevant user | Signed write-back and persisted in-app mock notification | Lender recipient test on create; borrower recipient tests on status changes | PASS |
| N8N-B-05 | Notification path sends only required fields | Contract in `docs/architecture.md` and workflow mapping | Captured payload field inspection and no-owner-data test | PASS |
| N8N-B-06 | Public app never receives listing-owner details | Public projection | Public query omission test and browser/network inspection | BLOCKED: LIVE CLERK/BROWSER |

## Daily overdue reminder workflow

| ID | Requirement | Planned artifact | Required future evidence | Current evidence state |
|---|---|---|---|---|
| N8N-D-01 | Export an importable daily overdue reminder workflow | `n8n/workflows/daily-overdue-reminder.json` | JSON parse and fresh n8n import result with version | PASS |
| N8N-D-02 | Workflow runs daily on a schedule | n8n schedule trigger configured for documented timezone | Imported node inspection and manual scheduled-path execution | PASS |
| N8N-D-03 | Workflow gets overdue active loans from a Convex HTTP endpoint | Signed `POST /automation/overdue-loans` | Positive call plus fixtures excluding pending, returned, not-yet-due loans | PASS |
| N8N-D-04 | Workflow sends a reminder to each borrower | Per-item processing and signed reminder write-back | Multi-loan execution with recipient-scoped notification checks | PASS |
| N8N-D-05 | Workflow writes reminder status back to Convex | `POST /automation/overdue-reminders` and automation event | Success response and stored outcome inspection | PASS |

## Integration security and reliability

| ID | Requirement | Planned artifact | Required future evidence | Current evidence state |
|---|---|---|---|---|
| SEC-01 | Convex-to-n8n payloads use HMAC SHA-256 with a shared secret | Signed-envelope code and n8n verification step | Known valid vector and tampered-body/header rejection | PASS |
| SEC-02 | n8n verifies Convex signatures before processing | Borrow workflow verification before side effects | Valid and invalid manual workflow executions; no side effect on failure | PASS |
| SEC-03 | n8n-to-Convex write-backs use HMAC SHA-256 | Workflow signing and Convex HTTP verification | Valid borrow/reminder write-back vectors | PASS |
| SEC-04 | Convex verifies n8n signatures | Signed HTTP route helper | Unsigned, malformed, and wrong-secret tests | PASS |
| SEC-05 | Timestamp is inside the signed envelope | Envelope contract and both implementations | Body/header equality tests and tamper rejection | PASS |
| SEC-06 | Exact canonical string and clock window are documented | `docs/architecture.md`, signed-envelope protocol | Cross-implementation test vectors and README agreement review | PASS |
| SEC-07 | Messages stale by more than 300 seconds reject | Both verifiers | Boundary test at 300 seconds and rejection at 301 seconds old | PASS |
| SEC-08 | Messages more than 300 seconds in the future reject | Both verifiers | Boundary test at 300 seconds and rejection at 301 seconds future | PASS |
| SEC-09 | Real secrets stay only in ignored `.env` files or n8n credentials | `.gitignore`, `.env.example`, Convex/n8n setup docs | Tracked-file and Git-history secret scans | PASS |
| SEC-10 | Workflow JSON contains no serialized secret | Both workflow exports | Secret-pattern scan and manual credential-field inspection | PASS |
| REL-01 | Reminder write-backs are idempotent under retry | Server-derived per-loan/day event ID, indexed processing event, duplicate-first atomic Convex mutation | Validly signed alternate-ID rejection; concurrent first calls create one notification/event; success then return then retry yields HTTP 200 duplicate; first invalid state reserves no ID | PASS |
| REL-02 | Borrow notification write-backs are safe under retry | Server-derived source/write-back ID, indexed processing event, duplicate-first atomic Convex mutation | Validly signed alternate-ID rejection plus repeated and concurrent calls proving one notification/event and safe duplicate response | PASS |
| REL-03 | Retries, an error workflow, or both are configured | n8n workflow settings/routes and `n8n/README.md` | Imported workflow inspection and forced failure execution | PASS |
| REL-04 | Failures are visible in n8n and documented, not swallowed | n8n execution behavior and docs | Failed execution screenshot/trace or exact blocker; docs review | PASS |
| OPT-01 | Recent automation activity on a loan | Optional UI only if core is complete | UI evidence if implemented | OPTIONAL, NONBLOCKING |

## Repository and handover deliverables

| ID | Requirement | Planned artifact | Required future evidence | Current evidence state |
|---|---|---|---|---|
| DEL-01 | Application source code | `app/**`, `components/**`, `convex/**`, configuration | Tracked-file inspection, lint, typecheck, tests, and build | PASS |
| DEL-02 | Borrow workflow at exact required path | `n8n/workflows/borrow-request-notification.json` | Existence, parse, import, and execution result | PASS |
| DEL-03 | Daily workflow at exact required path | `n8n/workflows/daily-overdue-reminder.json` | Existence, parse, import, and execution result | PASS |
| DEL-04 | Docker Compose configuration for n8n without embedded secrets | `docker-compose.yml` | `docker compose config`, startup, version, and secret scan | PASS |
| DEL-05 | Placeholder-only environment example | `.env.example` | Placeholder inspection and secret scan | PASS |
| DEL-06 | README has local setup | `README.md` | Clone-to-run test in a clean checkout | PASS (ANONYMOUS CLEAN ARCHIVE); ACCOUNT-BACKED INIT NOT RUN |
| DEL-07 | README lists environment variables | `README.md` | Cross-check against code and Compose references | PASS |
| DEL-08 | README documents architecture | `README.md`, `docs/architecture.md` | Documentation review against implementation | PASS |
| DEL-09 | README documents security and data minimization | `README.md`, `docs/architecture.md` | Documentation and projection review | PASS |
| DEL-10 | README documents n8n import and setup | `README.md`, `n8n/README.md` | Fresh import following only documented steps | PASS |
| DEL-11 | README lists verification commands | `README.md` | Commands run in clean checkout with recorded exit codes | PASS |
| DEL-12 | Production changes are documented | `docs/production-notes.md` | Required topics review, including secret split/rotation and replay defense | PASS |
| DEL-13 | Multi-agent process, decisions, factual skills, and evidence are documented | `docs/agent-process.md`, `.audit/lendloop-decisions.tsv` | Artifact review against commits and command evidence | PASS |
| DEL-14 | Working public GitHub repository exists only for this take-home | [Public repository](https://github.com/yurii-chirkinian-amspilot/lendloop-fluence-takehome), [decision log](../.audit/lendloop-decisions.tsv), [final report](final-report.md#publication-and-anonymous-clone-evidence) | GitHub HTTP 200; public `origin/main` and anonymous HTTPS clone both matched tested SHA `9bbc021edf0a715e4bcdcc95e6ff03ba0d03ddaa` | PASS |
| DEL-15 | No client repository, code, data, token, or screenshot is used | Git history and tracked files | Provenance review and secret/content scans | PASS |

## Final verification set

The final gate must record commands, exit codes, and counts where available for:

- dependency installation from the lockfile;
- lint;
- strict TypeScript checking;
- automated behavior tests;
- production build;
- public and authenticated browser checks;
- authorization denial checks;
- profile initialization denial, default values, unchanged repeat, forbidden input, shell ownership, and concurrent single-record checks;
- both workflow JSON parse checks;
- both workflow imports into the documented n8n version;
- positive and negative HMAC checks in both directions;
- 300-second boundary and 301-second stale/future rejection;
- validly signed write-backs with mismatched derived event IDs;
- duplicate-first write-backs after mutable loan-state change, concurrent first calls, and invalid-first no-reservation behavior;
- forced n8n failure visibility;
- Docker Compose configuration and startup;
- tracked-file, workflow-export, and Git-history secret scans;
- clean-clone README execution;
- public GitHub visibility and commit match.
