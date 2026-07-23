# B03 Secretary Monitoring API

## Goal

Add a read-only secretary API module that aggregates assigned ENPs' appointments, document review requests, QuickSign/notarization progress, ENB access requests, registry records, overview metrics, and reports.

## Files To Create Or Modify

- Create `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`
- Create `packages/contracts/src/modules/v1/secretary/secretary.contract.ts`
- Modify `packages/contracts/src/modules/v1/v1.contract.ts`
- Modify `packages/contracts/src/index.ts`
- Create `apps/backend/src/modules/v1/secretary/secretary.module.ts`
- Create `apps/backend/src/modules/v1/secretary/secretary.controller.ts`
- Create `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- Create `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`
- Modify `apps/backend/src/modules/v1/app.module.ts`
- Modify `apps/backend/src/config/contract-types.ts` if required by contract typing

## Requirements

- Load `nestjs-framework`, `orpc-contracts`, `drizzle-postgres`, and `testing-strategies` before implementation.
- Add secretary contract namespace to `v1`.
- Add read-only endpoints:
  - `GET /secretary/enps`
  - `GET /secretary/overview`
  - `GET /secretary/appointments`
  - `GET /secretary/document-review-requests`
  - `GET /secretary/quicksign`
  - `GET /secretary/enb-access-requests`
  - `GET /secretary/registry-acts`
  - `GET /secretary/reports`
- Protect every endpoint with `QlegalSessionGuard`, `RoleGuard`, and `@Roles("secretary")`.
- Every query must derive allowed ENP ids from active `secretaryEnpAssignments`.
- Optional `enpUserId` filters must be accepted only when the ENP is assigned to the secretary.
- Return empty lists and zero metrics when the secretary has no active assignments.
- Support pagination with `limit` max 100 and `offset` min 0 for list endpoints.
- Support status filters and date range filters where the source table has status/date columns.
- Do not expose mutation endpoints in the secretary namespace.
- Do not expose operational secrets, raw document passwords, signing tokens, private file storage keys, or admin-only audit payloads.

## Implementation Notes

- Keep helper functions in `secretary.service.ts` unless a helper is reused by another backend module.
- Suggested shared helper:

```ts
private async assignedEnpIdsForSecretary(secretaryUserId: string): Promise<string[]>
```

- Suggested filter helper:

```ts
private assertRequestedEnpIsAssigned(requestedEnpUserId: string | undefined, assignedIds: string[]): string[]
```

- Appointment rows should include id, title, status, scheduledAt, client id/name, ENP id/name, notarization type, session mode, quote status fields, and createdAt.
- Document review rows should include id, title, status, client id/name, ENP id/name, signing mode, session mode, quote fields, file count, and createdAt.
- QuickSign rows should include id, appointment id, ENP id/name, client/principal identity where available, status, signing mode, notarized-file availability flag, and timestamps.
- ENB access rows should include id, ENP id/name, requester name/user id where available, request type, request mode, outcome, certified true copy flag, and requestedAt.
- Registry rows should include act id, ENP id/name, act number, act type, title, book/page number, SC status, executedAt, and document availability flag.
- Report output should include totals by status, totals by ENP, recent activity counts, and date-bucketed volume for the selected range.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/contracts test
pnpm --filter @repo/backend test -- secretary
pnpm --filter @repo/backend typecheck
```

Test cases:

- Secretary with no assignments receives empty lists and zero metrics.
- Secretary assigned to ENP A sees ENP A appointments and not ENP B appointments.
- Passing `enpUserId` for an unassigned ENP is rejected.
- Date/status pagination filters produce bounded results.
- Non-secretary callers are rejected.
- No endpoint exposes document passwords or signing tokens.

## Done Criteria

- Secretary API namespace is available in contracts and backend.
- All secretary list/report endpoints are read-only and assignment-scoped.
- Backend service tests verify assigned and unassigned ENP boundaries.
- Relevant changes are committed with a focused message such as `feat: implement B03 secretary monitoring api`.
