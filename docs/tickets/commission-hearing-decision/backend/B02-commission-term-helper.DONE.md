# B02 — lib: term-end-date helper + unit test

**Layer:** backend util

## Problem

The commission term rule is easy to get off-by-one. Isolate it in a pure, unit-tested helper.

## Rule

Commission is valid 2 years from Jan 1 of the year of commissioning; if granted after Jan 1 of the
first year, the remaining period counts as one full year. ⇒ **termEndDate = Dec 31, 23:59:59 (UTC) of
(commissionYear + 1)**, where `commissionYear = commissionDate.getUTCFullYear()`.

Examples:
- commission 2026-06-10 → year 2026 → term end **2027-12-31**.
- commission 2026-01-01 → year 2026 → term end **2027-12-31**.

## Files

- **Create:** `apps/backend/src/modules/v1/enp-commission-applications/lib/commission-term.ts`
- **Create:** `apps/backend/src/modules/v1/enp-commission-applications/lib/commission-term.spec.ts`

## Implementation

```ts
export function computeCommissionTermEnd(commissionDate: Date): Date {
  const year = commissionDate.getUTCFullYear()
  return new Date(Date.UTC(year + 1, 11, 31, 23, 59, 59, 999))
}
```

Unit test the two examples above + a year boundary (Dec 31) case. Use UTC consistently.

## Acceptance criteria

- [ ] Pure helper, no I/O.
- [ ] Spec covers mid-year, Jan 1, and Dec 31 inputs.
- [ ] `pnpm --filter backend test` (or jest scope) passes; `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add commission term helper [B02]`
