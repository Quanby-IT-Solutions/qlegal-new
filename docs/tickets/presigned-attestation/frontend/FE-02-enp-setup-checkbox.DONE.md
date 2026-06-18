# FE-02 — ENP setup checkbox: "Document was pre-signed"

**Track:** frontend · **Depends on:** FE-01 · **Skill:** `nextjs-app-router`, `tailwind-shadcn`

## Goal
Give the ENP a checkbox in the QuickSign wizard to mark the document as **pre-signed**,
persisting `signingMode` via create / `setSigningMode`. This is the single source of
truth that drives the attestation text for both roles.

## Context
- QuickSign wizard lives in `apps/web/features/quicksign/components/`. The
  notarization-type selection is in the **Upload Document** step (per the
  quicksign-stepper-refactor: "Upload Document — PDF + notarization type"). Locate the
  step component that renders the `notarizationType` selector and place the checkbox
  beside it.
- Checkbox + Label primitives: `@/core/components/ui/checkbox`, `@/core/components/ui/label`
  (see usage in `apps/web/features/appointments/components/ien-attestation-prompt.tsx`).
- Use `size-*` Tailwind utilities for any square icons (per tailwind rule).

## Changes
1. Add a checkbox: **"This document was signed before this session (pre-signed)."** with
   a short helper line: *"The principal and you will confirm the signatures already
   affixed, instead of signing live."*
2. Bind it to wizard state. Persist either:
   - in the **create** payload (`signingMode: checked ? "pre_signed" : "live"`), or
   - if the project already exists at that step, via
     `useSetQuicksignSigningModeMutation`.
   (Match how the step currently persists the notarization type.)
3. **Visibility gate:** only show the checkbox when the selected notarization type is
   `acknowledgment` or `oath_affirmation`. Hide (and force `live`) for `jurat` /
   `signature_witnessing`, mirroring the BE-03 server guard. If the type changes away
   from a supported act while checked, reset to `live`.

## Acceptance criteria
- Toggling the checkbox persists `signingMode` on the project.
- Checkbox is hidden for `jurat` / `signature_witnessing` and the persisted value stays
  `live` for those.
- `pnpm lint && pnpm typecheck` clean.
