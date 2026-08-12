# [NPC-3] Split Meeting Route Into Heavy Dynamic Panels

**Epic:** `NPC`  
**Source:** Task 3 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** High  
**Dependencies:** `NPC-1`

## Problem

`apps/web/features/appointments/components/appointment-meeting-content.tsx` statically imports many meeting panels and dialogs. The `meeting/` component folder is about 6,575 lines, and `/appointments/x/meeting` measured `8.3s` compile after the root graph was already warm.

## User Story

As a developer working on meeting pages, I want rarely used meeting panels and dialogs loaded dynamically so that the initial meeting route compile only pays for the core meeting shell.

## Acceptance Criteria

- Given `/appointments/x/meeting` compiles, then large panels and dialogs are loaded through dynamic imports instead of static imports from `appointment-meeting-content.tsx`.
- Given the meeting page renders, then the main shell still appears.
- Given a user opens documents, recordings, payment, invite, signing, plotting, or attestation UI, then the expected UI loads after hydration.
- Given `/appointments/x/meeting` is benchmarked after this change, then compile time is lower than the `8.3s` baseline or the ticket records why it did not improve.
- Given `pnpm --filter @repo/web typecheck` runs, then it passes.

## Scope

Create:

- `apps/web/features/appointments/components/meeting/meeting-dynamic-panels.tsx`

Modify:

- `apps/web/features/appointments/components/appointment-meeting-content.tsx`

## Implementation Notes

Create a client-only dynamic module exporting:

- `DynamicSessionDocumentsPanel`
- `DynamicSessionRecordingsPanel`
- `DynamicMeetingPaymentPanel`
- `DynamicInviteGuestDialog`
- `DynamicEnbSigningModal`
- `DynamicNotarialAttestationDialog`
- `DynamicPlotConfirmDialog`
- `DynamicSignConfirmDialog`

Each export should use `next/dynamic` with `{ ssr: false }` and import the existing component from its current file.

Replace the equivalent static imports and JSX tags in `appointment-meeting-content.tsx`.

## Verification

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Smoke check the meeting route:

- page shell renders
- document panel can load
- recordings panel can load
- payment panel can load
- invite dialog can load
- signing, plotting, and attestation dialogs can load

## Definition Of Done

- Heavy meeting panels are behind dynamic import boundaries.
- Meeting route behavior is preserved.
- Before/after benchmark results are recorded.

