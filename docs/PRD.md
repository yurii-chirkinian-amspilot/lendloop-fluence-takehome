# LendLoop product requirements

## Status and scope

This document plans the complete acceptance scope in `docs/master-brief.md`, section 1. It does not add production features. LendLoop is a small neighborhood tool-lending board built with Next.js App Router, TypeScript, Clerk, Convex, and self-hosted n8n.

## Clarification pass

The PM challenged the ambiguous parts of the brief before fixing the product contract. None requires a human answer.

| Question | Risk if left open | Decision |
|---|---|---|
| Does an admin inherit normal user behavior? | An admin could be unable to take part in the demo, or could gain undocumented control over other users' loans. | An admin has normal user permissions for their own tools and requests, plus only the three stated powers: remove any listing, view all loans, and mark a lender as trusted. Admin status does not permit editing another listing or changing another owner's request. |
| Can a listing disappear while a request or loan is active? | Hard deletion could orphan an approval, return, or overdue reminder, while a deletion guard would weaken the stated owner and admin powers. | Owner and admin removal is always allowed as a soft delete. It blocks new requests and approval, but existing pending requests remain declineable and approved loans remain returnable and eligible for reminders. Historical records remain. |
| What does availability mean for a date-range request? | A client boolean or a current-only check could allow conflicting approvals. | Convex derives availability. A request date range must not conflict with an approved, unreturned loan. An overdue unreturned loan blocks every date from its start onward. Pending requests do not reserve a tool. Approval repeats the conflict check. |
| Are cancellations required? | Adding cancellation creates an extra transition and notification path. | No. The controlled statuses are `pending`, `approved`, `declined`, and `returned`. There is no cancellation flow. |
| Which dates and recipients drive automation? | Time zones and vague recipient rules would make two independent implementations disagree. | Dates are inclusive `YYYY-MM-DD` calendar dates evaluated in UTC. A created request notifies the lender. Approval, decline, and return notify the borrower. Daily overdue reminders notify each borrower with an approved, unreturned loan whose end date is before the current UTC date. |
| Does trusted-lender management need a role UI? | A role-management page would expand the assignment. | No. Admin may set a listing owner's profile `trustedLender` flag from false to true. There is no custom role editor and no unmark action. Demo admin assignment is documented setup. |
| Is the optional activity display part of the gate? | Bonus UI could displace required security work. | No. Automation events are stored for idempotency and evidence. A recent-activity UI is optional and cannot block acceptance. |

These choices use the master brief defaults: persisted in-app mock notifications, one `AUTOMATION_SHARED_SECRET`, stable event IDs, a small state model, and no unnecessary personal data.

## Product actors

- **Visitor:** a person without an authenticated Clerk session.
- **User:** an authenticated profile with application role `user`.
- **Admin:** an authenticated profile with application role `admin`. The admin retains normal owner and borrower behavior and receives only the stated administrative additions.
- **Automation:** signed requests exchanged by Convex and n8n. Automation has no human role and cannot change tool ownership or loan state.

There are exactly two application roles: `user` and `admin`.

## User stories

### Visitor

1. As a visitor, I can see the LendLoop brand, a short lending tagline, and a Convex-backed list of currently available tools so I can understand the product before signing in.
2. As a visitor, I see only each available tool's name and category, not its owner, description, condition, identifiers, or loan data.
3. As a visitor, I can choose “Sign in to lend or borrow” and enter the Clerk sign-in flow.

### Authenticated user

1. As a newly authenticated Clerk user, I enter the dashboard with one Convex profile initialized to role `user` and `trustedLender: false`; I cannot choose those values.
2. As a user, I can create a listing with a name, category, condition, and short description.
3. As a user, I can edit or soft-delete my listing and cannot change its owner.
4. As a user, I can see all active tools with derived availability and filter them by category.
5. As a user, I can request another user's tool for a valid, conflict-free date range.
6. As a lender, I can approve or decline a pending request for my tool.
7. As a lender, I can mark my approved loan as returned.
8. As a user, I have separate My listings, My requests, and Incoming requests views.
9. As a recipient, I can see persisted in-app notifications created through the borrow-request n8n workflow and daily overdue workflow.

### Admin

1. As an admin, I can perform user actions under the same owner and borrower constraints.
2. As an admin, I can soft-delete any listing while preserving its request and loan history.
3. As an admin, I can view all loans.
4. As an admin, I can mark a lender as Trusted Lender.

## Exact permission matrix

All allow and deny decisions below are enforced in Convex. React controls are only a convenience.

| Operation | Visitor | User | Admin |
|---|---|---|---|
| Read public available-tool projection | Allow | Allow | Allow |
| Read authenticated active-tool catalog and category filter data | Deny | Allow | Allow |
| Initialize or return current profile through `profiles.ensureCurrent` | Deny | Allow with no input fields; existing profile is unchanged | Allow with no input fields; existing role and trusted flag are unchanged |
| Read own profile and notifications | Deny | Own only | Own only |
| Create a listing | Deny | Allow as self | Allow as self |
| Edit a listing | Deny | Own only | Own only. Admin role adds no edit-any power. |
| Delete a listing | Deny | Own only; soft delete | Any listing; soft delete |
| Create a borrow request | Deny | Another user's active tool only | Same rule |
| Read My listings | Deny | Own only | Own only |
| Read My requests | Deny | Requests where self is borrower | Same rule |
| Read Incoming requests | Deny | Requests where self owns the tool | Same rule |
| Approve or decline a request | Deny | Tool owner only, from `pending` | Same rule. No admin override. |
| Mark a loan returned | Deny | Tool owner only, from `approved` | Same rule. No admin override. |
| View all loans | Deny | Deny | Allow |
| Mark a lender Trusted Lender | Deny | Deny | Allow, false to true |
| Change an application role through product UI | Deny | Deny | Deny |
| Call automation HTTP endpoints | Deny | Deny | Deny. A valid signed automation envelope is required instead. |

For the initialization row, the User column includes a Clerk-authenticated principal whose profile does not exist yet. That authentication state is not a third application role. A missing profile always starts as `user`; an existing admin profile is returned unchanged.

Convex obtains the authenticated Clerk subject from server context, resolves its profile and role, and derives owner and borrower references. Browser input cannot supply an authoritative user ID, owner ID, role, availability flag, trusted-lender flag, request status, or automation outcome.

## Domain rules and transitions

### Profile initialization

The authenticated dashboard shell owns the first profile call. After Clerk authentication and before it issues profile-dependent protected queries, the shell calls the public Convex mutation `profiles.ensureCurrent` once. Navigation must not require a new profile. A repeated shell initialization or retry is safe.

`profiles.ensureCurrent` accepts no arguments. It rejects an unauthenticated call. It derives the Clerk subject from Convex identity, returns the existing profile unchanged when found, or creates exactly one profile with `role: "user"` and `trustedLender: false`. It never accepts or overwrites subject, role, or trusted status. Concurrent first calls for one Clerk subject must return the same logical profile and leave exactly one stored profile. Admin promotion remains a documented server-side setup operation.

Other protected queries and mutations do not create profiles as a side effect. They reject a missing profile, so shell initialization has one clear owner.

### Listing inputs

Convex validates and stores trimmed values:

- `name`: 1 to 80 characters.
- `category`: 1 to 40 characters.
- `condition`: one of `excellent`, `good`, `fair`, or `worn`.
- `description`: 1 to 280 characters.

The listing owner comes from the authenticated profile. Tool lifecycle state is `active` or `deleted`.

```text
create -> active
active -> deleted    owner or admin
deleted              terminal; no restore and no new request or approval
```

Deletion is a soft delete. Public and authenticated catalogs omit deleted tools. Existing pending requests remain visible and may be declined by the owner, but cannot be approved. Existing approved loans remain returnable and eligible for overdue reminders. Historical requests remain available to their authorized participants and to admins.

### Availability

Availability is not stored as a client-controlled boolean.

- The public catalog includes an active tool only when it is available on the current UTC date.
- The authenticated catalog includes every active tool and a Convex-derived `available` or `unavailable` current status.
- A proposed inclusive range conflicts with an `approved`, unreturned loan when the ranges overlap.
- If an approved loan is overdue and unreturned, its occupied range extends without an end for conflict checks.
- A future approved range does not make a tool unavailable today before its start date, but it blocks overlapping requests.
- A pending request does not reserve the tool. Convex repeats the conflict check during approval to prevent competing approvals.

### Request and loan inputs

A request uses one record through its loan lifecycle. Convex derives the borrower from Clerk identity and the lender from the tool. Both dates must be strict `YYYY-MM-DD` values. `startDate` must be on or after the current UTC date when the request is created. `endDate` must be on or after `startDate`. The range is inclusive.

A user cannot request their own tool, an inactive tool, or a tool with a conflicting approved loan.

### Request and loan transitions

```text
request another user's tool -> pending
pending  -> approved          tool owner only; availability rechecked
pending  -> declined          tool owner only
approved -> returned          tool owner only; returnedAt set by Convex

declined and returned are terminal
```

No mutation accepts an arbitrary target status. Failed or repeated transitions return a clear error and make no state change. Admin role does not bypass lender ownership for approval, decline, or return.

An active loan for overdue-reminder purposes is `approved` and not returned. It is overdue when `endDate` is earlier than the current UTC date.

## Required screens

| Route or view | Audience | Required content and actions |
|---|---|---|
| Public home | Everyone | LendLoop name, short tagline, Convex-backed available tools showing name and category only, and “Sign in to lend or borrow.” |
| Clerk sign-in | Visitor | Clerk-backed sign-in entry and redirect to the authenticated area. |
| Dashboard / All tools | Signed in | All active tools, condition, short description, derived availability, category filter, own-tool indicator, trusted-lender indicator if applicable, and request entry for eligible tools. No owner identity is needed. |
| Create or edit listing | Signed in | Name, category, condition, and short description fields with validation. Edit is restricted to the owner. |
| My listings | Signed in | Own active listings with edit and delete actions. |
| My requests | Signed in | Requests made by the current user, dates, tool name, and controlled status. |
| Incoming requests | Signed in | Requests for the user's tools with approve or decline for pending requests and return for approved loans. |
| Notifications | Signed in | Persisted in-app mock notifications intended for the current profile. It may be part of the dashboard rather than a separate route. |
| Admin | Admin only | All-loans view, remove-any-listing action, and mark-listing-owner-as-trusted action. No role-management UI. |

The interface must be minimal, responsive enough for basic desktop and mobile use, and usable without animations or a design system.

## Acceptance criteria

### Public and authentication

- **AC-PUB-01:** The public page displays `LendLoop`, a short tagline, and the exact Clerk-backed sign-in entry label.
- **AC-PUB-02:** The public list comes from Convex and includes only currently available active tools.
- **AC-PUB-03:** Each public row has only `name` and `category`; the public response contains no owner, Clerk subject, profile ID, description, condition, status record, or loan data.
- **AC-AUTH-01:** Every non-public query and every mutation resolves Clerk identity and applies server-side authorization.
- **AC-AUTH-02:** The authenticated dashboard shell calls `profiles.ensureCurrent` before profile-dependent queries. The no-argument mutation rejects unauthenticated callers, creates one default `user` profile, returns an existing profile unchanged, and remains single-record safe under concurrent first calls.
- **AC-AUTH-03:** Browser callers cannot choose a Clerk subject, role, or trusted-lender value during profile initialization. Admin promotion remains outside product UI.

### Listings and catalog

- **AC-TOOL-01:** A signed-in user can create all four required listing fields, and Convex derives ownership.
- **AC-TOOL-02:** Only the owner can edit a listing. The owner can soft-delete their listing, and an admin can soft-delete any listing.
- **AC-TOOL-03:** A signed-in user can see all active tools with derived current availability and can filter by category.
- **AC-TOOL-04:** My listings returns only the current user's listings.

### Borrowing

- **AC-LOAN-01:** A user can create a pending request only for another user's active tool and a valid, conflict-free inclusive UTC date range.
- **AC-LOAN-02:** Only the tool owner can approve or decline a pending request. Approval repeats the conflict check.
- **AC-LOAN-03:** Only the tool owner can mark an approved loan returned.
- **AC-LOAN-04:** My requests and Incoming requests are separate and owner-scoped. Invalid and repeated transitions fail without data changes.

### Admin

- **AC-ADM-01:** A normal user cannot access any admin operation.
- **AC-ADM-02:** An admin can remove any listing, view all loans, and set a lender's trusted flag.
- **AC-ADM-03:** Admin role does not permit editing another listing or changing another lender's loan state.

### Automation

- **AC-AUTO-01:** Request creation and each allowed status change produce one stable event for the borrow-request n8n webhook. The lender receives the created event; the borrower receives status events.
- **AC-AUTO-02:** The daily n8n workflow obtains approved, unreturned overdue loans, persists one in-app reminder per borrower and UTC reminder day, and records the write-back outcome.
- **AC-AUTO-03:** Both directions use the signed-envelope contract in `docs/architecture.md`; unsigned, malformed, bad-signature, more-than-300-seconds-old, and more-than-300-seconds-future requests are rejected before side effects.
- **AC-AUTO-04:** After signed-envelope and route-schema verification, Convex recomputes the write-back event ID from route payload fields and requires exact equality with the envelope and header ID before any lookup or side effect.
- **AC-AUTO-05:** A previously successful write-back returns HTTP 200 with `duplicate: true` before mutable loan state is re-evaluated, even if the loan changed afterward, and creates no duplicate notification or automation record.
- **AC-AUTO-06:** A first write-back whose current authoritative state is invalid returns a non-2xx response and does not reserve its event ID. Concurrent valid first calls create one notification and one successful processing event.
- **AC-AUTO-07:** Both exported workflow files import into the documented self-hosted n8n version. Retries or failed executions remain visible and are documented.

### Delivery

- **AC-DEL-01:** The repository contains the required application, workflow, Docker Compose, environment example, README, production notes, process report, architecture, and QA evidence.
- **AC-DEL-02:** No repository file or workflow export contains a real secret. The public repository is a standalone take-home and uses no client code, data, tokens, repositories, or screenshots.
- **AC-DEL-03:** Lint, strict typecheck, tests, production build, workflow parse/import, signed positive and negative calls, and duplicate-writeback checks have recorded results.

## Non-goals

The assignment does not include payments, deposits, messaging, email or chat providers, calendar integration, maps or addresses, phone numbers, analytics, custom queues, a custom role-management UI, social features, ratings, search, pagination, cancellation, restoring deleted tools, unmarking trusted lenders, animations, or a design system.

The recent automation-activity UI is optional. Production secret rotation, separate service secrets, and a durable replay store belong in `docs/production-notes.md`, not this take-home implementation.

## Demo path

The documented seed or setup path must create two normal demo users, one demo admin, several tools, and no real personal data.

1. Open the public page. Confirm the brand, tagline, minimal available-tool projection, and Clerk sign-in entry.
2. Sign in as user A. Confirm the dashboard shell initializes one default user profile without role or trusted-status input. Create and edit a listing. Show All tools, category filtering, My listings, My requests, and Incoming requests.
3. Sign in as user B. Request user A's tool for a valid future date range. Show that an own-tool request and invalid dates fail.
4. Execute the borrow-request workflow. Sign in as user A and show one persisted request notification.
5. As user A, approve the request. Execute the notification workflow and show the status notification for user B. Mark the approved loan returned and show the terminal state.
6. Use an overdue fixture. Run the daily workflow manually, show one reminder for its borrower, retry the same write-back, and show that no duplicate appears.
7. As a normal user, show that admin operations are denied. As the admin, view all loans, mark a listing owner Trusted Lender, and remove another user's listing.
8. Send valid, bad-signature, stale, and future-signed automation requests. Show accepted and rejected results plus visible n8n failure evidence.
