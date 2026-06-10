# F02 — frontend: Documents tab in the meeting sidebar

**Layer:** web
**Depends on:** F01

## Problem

Add a **Documents** tab to the hearing meeting room so the ENA (and applicant) can review the
submitted requirements + qualifications statement during the hearing. Not shown to oppositors.

## Reference

- Current tabs (Participants | Chat): `commission-hearing-meeting-content.tsx:247-283`.
- Appointments documents panel pattern: `apps/web/features/appointments/components/meeting/session-documents-panel.tsx`.
- View/download helpers: `apps/web/features/enp-commission-application/lib/commission-application-file-actions.ts`
  (`openCommissionApplicationFile`, `downloadCommissionApplicationFile`).

## Files

- **Create:** `apps/web/features/commission-hearing/components/commission-hearing-documents-panel.tsx`
- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-meeting-content.tsx`

## Implementation

1. `commission-hearing-documents-panel.tsx`: consume the F01 hook (application by `applicationId`).
   Render:
   - The four requirement documents (good moral, passport photo, filing fee proof, ENF video
     certification) each with **View** + **Download** buttons calling the existing file actions.
   - A read-only summary block: qualifications statement, citizenship, ULAS compliance number, and the
     two undertakings (so the ENA can assess "sufficient in form and substance").
   - Use `keepMounted` semantics consistent with the Chat tab if needed.
2. Add a **Documents** tab to the sidebar `Tabs` (alongside Participants | Chat). Render the panel
   only for roles **admin (ENA) and applicant** — hide the tab for `hearing_oppositor`.
   (Role check must be three-way aware; see opposition F04.)

## Acceptance criteria

- [ ] Meeting sidebar has a Documents tab; ENA and applicant see the 4 documents with view/download
      and the qualifications/undertakings summary.
- [ ] Oppositors do NOT see the Documents tab.
- [ ] Participants/Chat tabs unchanged; no layout regression.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add documents tab to hearing room [F02]`
