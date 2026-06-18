# Pre-Signed Notarial Attestation — Execution Order

> Feature: let an ENP mark a document as **pre-signed** (signed before the session)
> so the notarial attestation text shown to the **Principal** and the **ENP** switches
> from the `live` variant to the `pre_signed` variant, each confirmed with a checkbox.
>
> Scope (locked):
> - **Acts:** `acknowledgment` + `oath_affirmation` only (the only acts with a
>   pre-signed variant in the SC rule + existing texts). `jurat` /
>   `signature_witnessing` have **no** pre-signed text → blocked.
> - **Flow:** IEN **QuickSign** (in-person) first. REN meeting path is a phase-2
>   follow-up reusing the same `signingMode` field.
> - **Out of scope:** changing the DocOnChain live-signing / plotting pipeline for
>   pre-signed docs (a pre-signed doc still goes through the existing signing steps).
>   Flagged only; not built here.

---

## Architecture decision (read first)

The pre-signed **attestation texts already exist** and are reachable —
`notarialAttestationTextFor({ ..., signingMode })` returns the `pre_signed` variant
(`packages/contracts/src/modules/v1/ien-attestation/notarial-attestation-texts.ts:125`).
The feature is **dead today** only because:

1. Backend hardcodes `signingMode: "live"` — `ien-attestation.service.ts:357`.
2. Both frontend surfaces call `notarialAttestationTextFor` **without** `signingMode`
   (defaults to `live`) — `quicksign-enb-signing-section.tsx:82` (ENP) and
   `ien-sign-route-entry.tsx:58` (principal/role).
3. There is **no DB column** to store the choice and **no UI** to set it.

**Where `signingMode` lives:** on **`quicksignProjects`** (one row = one document),
NOT on the appointment. Every attestation row is project-scoped
(`ienNotarialAttestations.quicksignProjectId` is `notNull`), and even appointment
attestations resolve through a quicksign project, so the project is the single home
both record paths already hold. `notarizationType` stays on the appointment.

**Single server-driven source for the FE:** expose `signingMode` on
`ListIenAttestationsResponseSchema`. Both FE surfaces already call
`useListAppointmentIenAttestationsQuery`, so they read `signingMode` from there and
feed it into the existing client-side text computation. No new threading through the
appointment query.

**Who sets it:** the **ENP** (it is the ENP's factual determination of the act, like
`notarizationType`). The principal only **confirms** the resulting text. So:
- ENP setup checkbox → writes `project.signingMode`.
- Principal + ENP each get their existing per-role confirm checkbox, now rendering the
  `pre_signed` text.

---

## Dependency graph

```
BE-01 (db column) ─┐
                   ├─> BE-03 (service: read mode + guard) ─> BE-04 (tests)
BE-02 (contracts) ─┘            │
                              (BE-02 also unblocks FE-01)

FE-01 (hooks) ─> FE-02 (ENP setup checkbox) ─┐
             ─> FE-03 (attestation text wiring) ├─> FE-04 (manual verify)
```

## Recommended execution order

Backend first so contract types exist before the FE wires to them.

| # | Ticket | Track | Depends on | Parallel-safe with |
|---|--------|-------|------------|--------------------|
| 1 | BE-01-db-signing-mode-column      | backend  | —              | FE none yet |
| 2 | BE-02-contract-signing-mode       | backend  | —              | BE-01 |
| 3 | BE-03-service-resolve-signing-mode| backend  | BE-01, BE-02   | — |
| 4 | BE-04-backend-tests               | backend  | BE-03          | frontend track |
| 5 | FE-01-api-hooks                   | frontend | BE-02          | — |
| 6 | FE-02-enp-setup-checkbox          | frontend | FE-01          | FE-03 |
| 7 | FE-03-attestation-text-wiring     | frontend | FE-01          | FE-02 |
| 8 | FE-04-manual-verify               | frontend | FE-02, FE-03, BE-04 | — |

## Definition of done (feature-level)

- An ENP can mark a QuickSign document as **pre-signed** via a checkbox; the choice
  persists on `quicksignProjects.signingMode`.
- For `acknowledgment` / `oath_affirmation`, both the ENP complete-notarization dialog
  and the principal/ENP `/ien-sign` page render the **`pre_signed`** statement, each
  gated by its confirm checkbox.
- Pre-signed is **rejected** (server) and **hidden** (UI) for `jurat` /
  `signature_witnessing`.
- `pnpm lint && pnpm typecheck` clean; backend specs pass.
- Skills to load per CLAUDE.md: backend → `drizzle-postgres`, `orpc-contracts`,
  `nestjs-framework`; frontend → `nextjs-app-router`, `tailwind-shadcn`,
  `tanstack-query-orpc`.

## Execution rule (per [[ticket-execution-workflow]])

After EACH ticket: run `pnpm lint && pnpm typecheck`, make ONE conventional commit
staging only that ticket's files (subject scoped e.g. `feat(presigned): … [BE-01]`),
then rename `Bxx-name.md` → `Bxx-name.DONE.md` and tick its box below. One ticket =
one commit. Never batch.

- [x] BE-01-db-signing-mode-column
- [x] BE-02-contract-signing-mode
- [x] BE-03-service-resolve-signing-mode
- [x] BE-04-backend-tests
- [x] FE-01-api-hooks
- [ ] FE-02-enp-setup-checkbox
- [ ] FE-03-attestation-text-wiring
- [ ] FE-04-manual-verify
