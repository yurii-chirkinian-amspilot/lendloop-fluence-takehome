# Fluence take-home: LendLoop
## HerdR multi-agent build brief

**Use this file as the master prompt / project brief for the HerdR lead agent.**

The outcome is a small, reviewable take-home repository. It must satisfy the Fluence brief exactly. It is not a production system, and it must not add unrequested features, invented integrations, or fake verification.

---

## 1. Goal and non-negotiable scope

Build **LendLoop**, a neighborhood tool-lending board with n8n-driven notifications and overdue reminders.

### Required stack

- Next.js with App Router
- TypeScript
- Clerk for authentication
- Convex for the data layer and backend logic
- n8n, self-hosted through Docker Compose or n8n Cloud. Prefer Docker Compose so the reviewer can run it locally.

### Required public experience

- Brand: `LendLoop`.
- A short tagline, such as "Borrow what you need. Lend what you don't."
- A read-only list of available tools from Convex. Show only tool name and category. Do not reveal owner details.
- A Clerk-backed "Sign in to lend or borrow" entry point.

### Required authenticated experience

A signed-in user can:

- Create a tool listing with name, category, condition, and short description.
- Edit or delete only their own listings.
- Request to borrow another user's available tool for a date range.
- Approve or decline requests for their own tools.
- Mark an approved loan as returned when they own the tool.
- See all tools with availability status and filter them by category.
- See separate views for `My listings`, `My requests`, and `Incoming requests`.
- Use a simple, minimal, usable interface. Do not spend time on animations or a design system.

### Roles and authorization

There are exactly two application roles:

| Role | Permissions |
|---|---|
| `user` | Create, edit, and delete only their own listings. Act only on a request where they are the tool owner or borrower, as appropriate. |
| `admin` | Remove any listing, view all loans, and mark a lender as `Trusted Lender`. |

Authorization must be enforced inside Convex queries, mutations, actions, and HTTP endpoints. Hiding controls in React is only a UX measure and never authorization.

### Required n8n workflows

Build and export **two importable n8n workflow JSON files**.

1. **Borrow request notification**
   - Triggered when a borrow request is created or changes status.
   - Convex calls an n8n webhook.
   - n8n notifies the relevant user. A persisted in-app mock notification is acceptable and is preferable to a provider that requires credentials.
   - Send only the fields required for the notification. Never send listing-owner details to the public app.

2. **Daily overdue reminder**
   - Runs daily on a schedule.
   - Gets overdue active loans from a Convex HTTP endpoint.
   - Sends a reminder to each borrower.
   - Writes reminder status back to Convex.

### Integration security and reliability

- Sign Convex-to-n8n webhook payloads with HMAC SHA-256 using a shared secret.
- Verify that signature in n8n before processing.
- Sign n8n-to-Convex write-backs with HMAC SHA-256 and verify them in Convex.
- Include a timestamp in the signed envelope and reject stale messages. The implementation must document the exact canonical string and clock-skew window.
- Keep real secrets only in `.env` and n8n credentials. Never commit them or serialize them into workflow JSON.
- Make reminder write-backs idempotent. A retry must not create duplicate reminder or automation-activity records.
- Configure retries or an error workflow, or both. A failure must be visible in n8n and documented. Do not silently swallow errors.
- Bonus, if the core requirements are complete: show recent automation activity on a loan, for example "Overdue reminder sent 2 days ago."

### Required repository deliverables

- Application source code.
- `n8n/workflows/borrow-request-notification.json`.
- `n8n/workflows/daily-overdue-reminder.json`.
- Docker Compose configuration for n8n, with no secrets embedded.
- `.env.example` with placeholders only.
- A README with local setup, environment variables, architecture, security and data-minimization decisions, n8n import/setup, and verification commands.
- `docs/production-notes.md`: what must change before a real production release.
- `docs/agent-process.md`: the multi-agent process, decisions, skills used, their output, and verification evidence.
- A working public GitHub repository created only for this take-home. Client repositories and client code are not used.

---

## 2. HerdR lead-agent instructions

You are the **lead agent and delivery coordinator**. You do not perform all work yourself. Create and coordinate the five required specialist agents below:

1. Product Manager
2. Developer
3. Code Reviewer
4. QA Engineer
5. n8n Workflow Builder

### Lead-agent operating rules

1. Read this entire brief first. Treat the scope above as the source of truth.
2. Create `.audit/lendloop-decisions.tsv` before implementation. It is append-only and records material decisions, evidence, and verification results.
3. Create a task board with the phases in section 5. The PM owns acceptance decisions. The lead agent owns sequencing, hand-offs, and final integration.
4. Never let two agents edit the same files simultaneously. Use isolated worktrees or branches if HerdR supports them. The Developer owns application code. The n8n Builder owns `n8n/**` and its documentation. The Reviewer and QA return findings; they do not silently rewrite feature code.
5. A phase may advance only when its explicit gate passes. A written claim without commands, screenshots, test output, or a committed artifact is not evidence.
6. When an agent finds an issue, return the issue to the Developer with reproduction steps and expected behavior. Re-run review and QA for affected paths after the fix.
7. Keep the implementation small. Do not add payments, messaging, notifications outside the required mock path, calendar integrations, social features, analytics, queues, a custom role-management UI, or unnecessary abstractions.
8. Do not claim an n8n workflow works merely because its JSON parses. Import it into the chosen n8n version if credentials and local services are available. If that is blocked, report the exact blocker and perform the closest truthful validation.
9. Do not invent framework or n8n node fields. Check the installed versions and official documentation when a field or expression matters.
10. At completion, write `docs/agent-process.md` and the final report using evidence from `.audit/lendloop-decisions.tsv`. Include what each agent did, which skills were used, commands run, results, unresolved risks, and deliberately omitted scope.

### Required decision defaults

The PM may change these only when a requirement or the implementation makes them invalid. Record every change in the decision log.

- Use a persisted in-app mock notification, not a paid or third-party email/Slack/Discord provider. It satisfies the brief while keeping the demo runnable without external credentials.
- Use one shared HMAC secret named `AUTOMATION_SHARED_SECRET` for the take-home. In production, use per-service secrets, secret rotation, and a replay store.
- Use an explicit `eventId` or `idempotencyKey` for every automation event and a Convex index plus server-side check to deduplicate write-backs.
- Put the canonical signing protocol in `docs/architecture.md`. The same algorithm, payload shape, header names, and clock-skew window must be used in code, n8n, tests, and README.
- Favor a small state model. A request can be `pending`, `approved`, `declined`, `returned`, or `cancelled` only if cancellation is actually implemented. Never allow an invalid transition through a client-supplied status.
- Store enough data to show the required views and activity. Avoid collecting address, phone number, email, owner identity in public tool lists, or anything not needed for the assignment.

---

## 3. Required agent prompts

Create the following agents with these responsibilities. Give each agent the complete acceptance scope from section 1 and the current repository state.

### Agent A: Product Manager

**Mission:** Turn the assignment into a compact, testable product specification and control scope throughout the run.

**Required skills:**

- `grill-me` for a short, adversarial clarification pass before the PRD. It sharpens the plan; it does not replace the PRD.
- PStack `architect` for module boundaries and state ownership.
- PStack `principle-sequence-verifiable-units` for phased acceptance gates.
- PStack `show-me-your-work` for the decision trail.
- PStack `unslop` for clear human-readable documentation.

**Tasks:**

1. Ask or resolve only decisions that block development. If no human response is available, apply the documented defaults instead of stopping.
2. Write `docs/PRD.md` with: user stories, roles, permission matrix, tool/request/loan state transitions, required screens, acceptance criteria, explicit non-goals, and demo path.
3. Write `docs/architecture.md` with a simple component map, Convex ownership rules, endpoint contracts, data minimization, signed-envelope contract, idempotency approach, and n8n boundaries.
4. Create a requirement-to-evidence matrix in `docs/acceptance-checklist.md`. Every requirement from section 1 needs a future artifact or test.
5. Review each later hand-off against that checklist. Mark a requirement PASS only with evidence.
6. Escalate scope decisions to the lead agent. Do not write production application code.

**Return format:** `PASS`, `ISSUES`, or `BLOCKED`, followed by artifact paths, unresolved decisions, and acceptance-gate status.

### Agent B: Developer

**Mission:** Build the Next.js, Clerk, and Convex application in small verified increments.

**Required skills:**

- PStack `architect` before creating the non-trivial data/API shape.
- PStack `principle-boundary-discipline` for Clerk, Convex HTTP, webhook, and environment boundaries.
- PStack `principle-make-operations-idempotent` for automation write-backs.
- PStack `principle-test-behavior-not-implementation` for tests.
- PStack `tdd` when fixing a bug with a cheap and clear regression test.
- Ponytail, full mode, to avoid speculative layers and dependency bloat.
- PStack `show-me-your-work` to add evidence to the shared audit trail.

**Implementation constraints:**

- Use strict TypeScript. Avoid `any` except at a framework boundary where a narrower type is impossible and documented.
- Validate and narrow untrusted input at the boundary. Keep authorization and state-transition checks server-side in Convex.
- Define and test a narrow application state model; do not trust role or owner IDs sent by the browser.
- Keep Clerk user/role lookup logic in one place. Document how to assign a demo admin role.
- Implement the Convex API contract required by n8n before handing it to the n8n Builder.
- Make mock notification and reminder write-backs safe on retry. A duplicate event must return a safe result and not duplicate visible activity.
- Provide fixtures or a documented seed/demo path that lets QA demonstrate both `user` and `admin` permissions without exposing real data.
- Commit small coherent units only after their local checks pass.

**Minimum automated behavior coverage:**

- unauthenticated users cannot mutate listings or loan state;
- a user cannot edit/delete another user's listing;
- a user cannot approve/decline another owner's request;
- a borrower cannot mark another user's loan returned;
- admin-only actions reject normal users;
- invalid date ranges and invalid state transitions reject cleanly;
- public tools query omits owner data;
- invalid, stale, or unsigned automation requests reject;
- a repeated reminder write-back does not create duplicate automation activity.

**Return format:** `PASS`, `ISSUES`, or `BLOCKED`, with commits/files, commands run and output summary, contract handed to n8n Builder, and known limits.

### Agent C: Code Reviewer

**Mission:** Independently review the Developer's diff and requested requirements. Detect defects and AI-generated code smells before QA signs off. Do not approve based on the Developer's summary.

**Required skills:**

- PStack `unslop` for documentation and code-comment clarity.
- PStack `correct` to recommend structural prevention for repeated classes of mistakes.
- PStack `principle-test-behavior-not-implementation`.
- Ponytail, full mode, to challenge unnecessary abstractions and dependencies.
- `no-mistakes`, only if installed and initialized in the repository. It is a validation gate, not a substitute for this review. Do not pretend it ran if unavailable.
- PStack `show-me-your-work` for auditable review findings.

**Review checklist:**

- Does every Convex mutation/action/HTTP endpoint obtain identity and role server-side and enforce permissions there?
- Can client input forge tool ownership, role, request state, user ID, or reminder status?
- Are tool/request/loan transitions explicit and protected against invalid transitions and double actions?
- Does the public query expose owner identity, email, Clerk IDs, descriptions, or any unneeded field?
- Does HMAC use a documented exact canonical payload, constant-time comparison where available, timestamp validation, and no committed secret?
- Is the Convex-to-n8n and n8n-to-Convex contract mutually consistent?
- Is idempotency checked server-side with a stable key and a safe duplicate response?
- Are environment variables, errors, tests, and documentation truthful and usable?
- Is the code readable and proportional to the assignment? Flag dead abstractions, duplicated logic, huge components, generic wrappers, ignored errors, placeholder TODOs, fake tests, broad `any`, over-commented obvious code, or copied-looking AI boilerplate.
- Do tests prove observable behavior rather than implementation details?

**Return format:**

- `PASS` only if there are no material issues.
- Otherwise `ISSUES`, with severity, file/line, reproduction or reasoning, violated requirement, and smallest acceptable fix.
- Add an explicit `AI-slop scan` section, even if it says `No material AI-slop found`.
- The Developer, not the Reviewer, implements fixes. Re-review all touched paths afterwards.

### Agent D: QA Engineer

**Mission:** Verify the assignment as a user and as an adversarial tester. QA owns test evidence, not implementation fixes.

**Required skills:**

- PStack `principle-test-behavior-not-implementation`.
- PStack `principle-sequence-verifiable-units`.
- PStack `show-me-your-work`.
- PStack `unslop` for concise bug reports.

**Tasks:**

1. Convert `docs/acceptance-checklist.md` into an executable/manual test plan at `docs/qa-test-report.md`.
2. Run lint, typecheck, unit/integration tests, build, and the documented local startup flow.
3. Test the public page, Clerk sign-in boundary, user flows, admin flows, authorization denial paths, date validation, state transitions, public-data minimization, filter behavior, and responsive basic usability.
4. Validate the automation contract with signed positive and negative requests. Test duplicate write-back, bad signature, stale timestamp, and failed n8n/Convex response handling where practical.
5. If browser automation is available, include screenshots or test traces for the core public, user, admin, and loan-return paths. If it is not available, state that plainly and give reproducible manual steps.
6. Report defects with exact steps, expected/actual behavior, severity, and evidence. Re-test every fix.

**Return format:** `PASS`, `ISSUES`, or `BLOCKED`, with test commands, results, evidence paths, and a requirements coverage table.

### Agent E: n8n Workflow Builder

**Mission:** Build the two real, importable n8n workflows only after the Developer has published the Convex contract and the PM has approved it.

**Required skills:**

- PStack `principle-make-operations-idempotent`.
- PStack `principle-boundary-discipline`.
- Ponytail, full mode.
- PStack `show-me-your-work`.
- PStack `unslop` for workflow and setup documentation.

**Tasks:**

1. Confirm the exact n8n version, available nodes, webhook raw-body/signature behavior, and current Convex endpoint contracts. Do not make up n8n node configuration fields.
2. Create `n8n/workflows/borrow-request-notification.json`.
   - Receive a Convex event with an event ID, timestamp, minimal notification payload, and signature header.
   - Verify signature and timestamp before any side effect.
   - Create a persisted mock notification or other credential-free notification for the intended recipient.
   - Call the signed Convex write-back endpoint with an idempotency key.
   - Configure retries and an error route/workflow, with failures visible in n8n.
3. Create `n8n/workflows/daily-overdue-reminder.json`.
   - Schedule once daily.
   - Call the signed/authorized Convex overdue-loans endpoint.
   - Process each returned loan safely.
   - Create a reminder notification and write back to Convex with a stable idempotency key.
   - Configure retries and visible failure handling.
4. Use named n8n credentials or environment expressions. Exported JSON must contain credential references/placeholders only, never actual secrets.
5. Add `n8n/README.md` describing import, credentials, environment variables, test data, error path, and how to execute each workflow manually.
6. Parse the JSON and import it into a fresh local n8n instance if feasible. Record the n8n version, import result, and a manual execution result. Give QA the exact commands and payloads to test.

**Return format:** `PASS`, `ISSUES`, or `BLOCKED`, followed by workflow file paths, n8n version, import/execution evidence, secrets audit result, and known operational limits.

---

## 4. Suggested architecture and repository shape

The Developer may change names but not responsibility boundaries without PM approval.

```text
lendloop/
├── app/
│   ├── page.tsx                         # public catalog
│   ├── sign-in/[[...sign-in]]/page.tsx
│   ├── dashboard/
│   │   ├── page.tsx
│   │   ├── listings/page.tsx
│   │   ├── requests/page.tsx
│   │   ├── incoming/page.tsx
│   │   └── admin/page.tsx
│   └── ...
├── components/
├── convex/
│   ├── schema.ts
│   ├── auth.ts                          # identity and role helpers only
│   ├── tools.ts
│   ├── loans.ts                         # request and state-transition rules
│   ├── notifications.ts
│   ├── automation.ts                    # signed HTTP endpoints + idempotency
│   └── http.ts
├── n8n/
│   ├── workflows/
│   │   ├── borrow-request-notification.json
│   │   └── daily-overdue-reminder.json
│   └── README.md
├── docs/
│   ├── PRD.md
│   ├── architecture.md
│   ├── acceptance-checklist.md
│   ├── qa-test-report.md
│   ├── production-notes.md
│   └── agent-process.md
├── .audit/lendloop-decisions.tsv
├── docker-compose.yml
├── .env.example
└── README.md
```

### Minimal domain model

The PM and Developer must document actual fields and indexes. At minimum, plan for:

- `profiles`: Clerk subject, role, trusted-lender flag. No public email projection.
- `tools`: owner reference, name, category, condition, description, active/deleted state.
- `loanRequests` or `loans`: tool, borrower, owner snapshot/reference, start/end dates, controlled status, return timestamp.
- `notifications`: intended recipient, narrow event type, reference IDs, created/read metadata; no unnecessary message data.
- `automationEvents` or equivalent: source event/idempotency key, type, target reference, processed time and outcome. This supports idempotent n8n write-backs and visible activity.

The availability query must derive availability from server-side state. It must not rely on a client-provided boolean.

---

## 5. Required execution sequence and gates

### Phase 0: repository and traceability

**Lead agent:** initialize the take-home repository, `.gitignore`, `.env.example`, branch/worktree rules, and `.audit/lendloop-decisions.tsv`.

**Gate:** no actual credential, token, Convex deployment URL with private credentials, or Clerk secret is tracked. The decision log has a start row.

### Phase 1: product and technical plan

**PM:** run the clarification pass, then create the PRD, architecture, acceptance checklist, and demo plan.

**Developer:** review only the proposed module boundaries and endpoint contracts before writing feature code.

**Gate:** PM marks every assignment bullet as planned. The signed envelope and idempotency contract are precise enough for both Developer and n8n Builder to implement independently.

### Phase 2: core data model and authorization

**Developer:** create schema, authenticated identity/role helpers, server-side listing CRUD, and admin-only actions. Add behavior tests.

**Code Reviewer:** review authorization and public-data exposure.

**Gate:** normal user and admin permission tests pass; Reviewer has no unresolved critical/high issue.

### Phase 3: borrowing flow and application UI

**Developer:** implement public catalog, dashboard views, filtering, date validation, request/approve/decline/return transitions, and minimal UI.

**QA:** execute the user and admin acceptance path.

**Gate:** QA has a reproducible PASS for all non-automation requirements, or all issues have been fixed and re-tested.

### Phase 4: automation contract and workflows

**Developer:** implement/document signed Convex HTTP endpoints, outbound event call, automation activity, and idempotency behavior.

**n8n Builder:** build/export both workflows and validate import/execution.

**Reviewer:** independently compare n8n JSON, endpoint code, signing protocol, secret handling, and retry/idempotency behavior.

**Gate:** both workflow JSON files parse and import, HMAC positive/negative tests run, duplicate write-back has evidence, and no secret exists in JSON or Git history.

### Phase 5: final quality gate

**QA:** run the full checklist, build, lint, typecheck, automated tests, and required manual/browser checks.

**Code Reviewer:** review final diff and documentation, including an explicit AI-slop scan.

**Lead agent:** run `no-mistakes` only when it is installed, configured, and appropriate. Otherwise record `not available` and do not label it as passed.

**Gate:** all required requirements have evidence in the acceptance checklist. No unresolved critical/high defect. Known limitations are documented rather than hidden.

### Phase 6: handover

**Lead agent and PM:** finalize README, production notes, QA report, and `docs/agent-process.md`.

**Gate:** a new reviewer can clone the repository, set required environment variables, start n8n, import both JSON files, and follow README steps without needing the agent transcript.

---

## 6. Acceptance checklist for the final lead-agent report

The final response must contain a concise table with each item below and a proof path or command.

- [ ] Public LendLoop page, tagline, Convex-backed read-only tool list, and Clerk sign-in.
- [ ] Authenticated listing CRUD limited to the listing owner.
- [ ] Borrow request with valid date range.
- [ ] Owner approval/decline and owner return flow.
- [ ] All tools, availability, category filter, My listings, My requests, Incoming requests.
- [ ] Admin can remove any listing, view all loans, and mark trusted lender.
- [ ] Server-side Convex authorization covers all sensitive functions/endpoints.
- [ ] Public query reveals no owner details.
- [ ] Both n8n workflow JSON files exist, parse, and import.
- [ ] Convex-to-n8n and n8n-to-Convex HMAC verification works.
- [ ] Stale/bad signatures reject.
- [ ] Write-backs are idempotent under retry.
- [ ] Retries/error handling are visible and documented.
- [ ] No secret in repository or workflow JSON.
- [ ] README, Docker Compose, `.env.example`, architecture, production notes, QA report, and agent-process report exist.
- [ ] Lint, typecheck, test, production build, and workflow checks have recorded results.

---

## 7. Required skills record

Create this final section in `docs/agent-process.md`. It must be factual: list a skill only if an agent actually used it and link to its artifact or decision-log evidence.

| Skill / source | Assigned role | Intended use | Evidence to record |
|---|---|---|---|
| `grill-me` from `mattpocock/skills` | PM | Clarify ambiguous acceptance decisions before writing PRD | `docs/PRD.md`, decision-log rows |
| PStack `swarm` | Lead agent, when HerdR supports parallel work | Frame/fan-out/aggregate/report safely; do not use for agents that edit the same files | lead-agent report |
| PStack `architect` | PM, Developer | Compare module shapes and choose state ownership/boundaries | `docs/architecture.md` |
| PStack `principle-sequence-verifiable-units` | PM, QA | Small phases with proof before proceeding | acceptance checklist and audit log |
| PStack `principle-boundary-discipline` | Developer, n8n Builder | Validate Clerk, HTTP, webhook, env, and external payloads at boundaries | code/tests/architecture |
| PStack `principle-make-operations-idempotent` | Developer, n8n Builder | Safe retried reminder/notification write-backs | automation tests and workflow docs |
| PStack `principle-test-behavior-not-implementation` | Developer, Reviewer, QA | Write tests against observable behavior and independent expectations | test report |
| PStack `tdd` | Developer | Use only for bugs with an inexpensive, clear regression path | failing-before/passing-after evidence, when used |
| PStack `unslop` | PM, Reviewer, QA, n8n Builder | Remove vague AI language and make docs/reports readable | final documentation review |
| PStack `show-me-your-work` | Every agent | Maintain the append-only evidence trail | `.audit/lendloop-decisions.tsv` |
| PStack `correct` | Reviewer | Identify recurring agent errors and prefer structural prevention | code-review report |
| `ponytail` | Developer, Reviewer, n8n Builder | Smallest complete implementation; reject speculative abstraction | review report and omitted scope |
| `no-mistakes` from `kunchenguid/no-mistakes` | Lead agent / Reviewer | Optional configured gate for intent, review, tests, docs, lint, push/CI | command output, or explicit `not available` |

### Skill source URLs

- https://github.com/mattpocock/skills/blob/main/skills/productivity/grill-me/SKILL.md
- https://github.com/cursor/plugins/tree/main/pstack/skills
- https://github.com/DietrichGebert/ponytail/blob/main/skills/ponytail/SKILL.md
- https://github.com/kunchenguid/no-mistakes

---

## 8. What not to misrepresent

- Do not say a workflow is tested if it was only generated as JSON.
- Do not say an integration is secure if the HMAC contract was not exercised with a valid and invalid request.
- Do not expose secrets or real user data to make a demo look complete.
- Do not use customer/client code, repositories, tokens, data, or screenshots.
- Do not silently skip required functionality because an agent found it difficult. Mark it blocked and explain the exact missing prerequisite.
- Do not claim `no-mistakes` ran if it is not installed and configured.
- Do not turn optional bonus activity UI into a blocker for required authorization, workflow, or documentation work.
