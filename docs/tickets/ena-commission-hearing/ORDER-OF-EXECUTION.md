# ENA Commission Hearing — Order of Execution

Dedicated hearing session for **commission applications only**, controlled by the **ENA**
(Electronic Notary Administrator), decoupled from the appointment/notarial-session machinery.

## Context

Commission-application summary hearings currently reuse appointment infrastructure
(`appointments` rows with `kind="commission_hearing"`, run through `SessionsService` +
`appointment-meeting-content.tsx`). That drags in KYC/liveness/location gates, payment, document
signing, ENB signing, and an ENP-controlled, document-gated end-session.

The summary hearing legally belongs to the ENA: they run it to assess the applicant's familiarity
with the Rules. It needs **no notarized document** and ends on the ENA's command. We are building a
standalone `commission-hearing` feature.

### Confirmed decisions

1. Reuse LiveKit transport (token service, WS events). Everything else is new and dedicated. No
   payment/document/signing coupling.
2. New dedicated **`ena`** platform role. Host controls gated on `ena` **only**.
3. **Single applicant** per hearing. No oppositor / multi-applicant.
4. Recording = **server-side LiveKit Egress** (new): auto-start on open, auto-stop on end, stored to
   S3 as a `fileObject`. Recording notice still shown to participants. No toggle.
5. ENA-owned controls: invite applicant, end session (no document gate), leave meeting, recording
   ends implicitly with the session. Applicant sees only **leave meeting**.

---

## ⚠️ Execution Rule (apply after EVERY ticket)

> 1. Run `pnpm lint && pnpm typecheck` for the affected workspace. Fix before committing.
>    - DB tickets: also `pnpm --filter @repo/db generate` and confirm `meta/_journal.json` updated.
>    - Contract tickets: also `pnpm --filter @repo/contracts build`.
> 2. **Separate commit** — stage ONLY the files that ticket touched and create ONE conventional
>    commit scoped to that ticket, e.g.:
>    `feat(commission-hearing): add ena platform role [B01]`
>    End the commit message with:
>    `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
>    One ticket = one commit. Do not batch multiple tickets into one commit.
> 3. **Mark done** — rename the ticket file `Bxx-name.md` → `Bxx-name.DONE.md` and tick its box in
>    the checklist below.
> 4. Move to the next ticket in sequence.

---

## Sequence & dependency graph

```
B01 ─ B02 ─ B03            (db)
B04 ─ B05                  (contracts)
B06                        (ena role + guard, needs B01)
B07                        (livekit roles + egress)
B08  ← B02,B03,B05,B06,B07 (backend module)
B09  ← B08                 (rewire scheduling)
F01  ← B05
F02  ← F01,B07
F03  ← F02,B09
B10  ← B09,F03             (cleanup last)
```

## Checklist (tick when DONE + committed + renamed)

- [x] **B01** — DB: add `ena` platform role
- [x] **B02** — DB: commission hearing tables
- [x] **B03** — DB: link application → hearing room
- [x] **B04** — Contracts: commission hearing schemas
- [x] **B05** — Contracts: contract + register in v1
- [x] **B06** — Backend: `ena` role wiring + guard
- [x] **B07** — Backend: LiveKit roles + Egress service
- [x] **B08** — Backend: commission-hearings module
- [x] **B09** — Backend: rewire `scheduleSummaryHearing`
- [x] **F01** — Frontend: API hooks
- [x] **F02** — Frontend: UI components
- [x] **F03** — Frontend: routes + entry points
- [x] **B10** — Backend: cleanup legacy branching

## Final verification (after all tickets)

1. Seed a user `platform_role = 'ena'` and an applicant user.
2. ENA schedules a hearing from `/admin/commission-applications/{id}` → a `commission_hearing_rooms`
   row is created, **no** `appointments` row.
3. ENA opens `/commission-hearings/{roomId}/lobby` → joins → control bar shows Invite / End / Leave;
   recording notice visible; egress running.
4. Applicant joins via the hearing notice CTA → sees Leave only; no KYC/payment/document UI.
5. ENA ends the session with no document present → ends cleanly, egress stops, recording persisted as
   a `fileObject`.
6. Regression: a normal notarial appointment meeting still runs unchanged.
7. Auth: a non-`ena` admin/super_admin is rejected by `assertEnaRole` on host endpoints.
