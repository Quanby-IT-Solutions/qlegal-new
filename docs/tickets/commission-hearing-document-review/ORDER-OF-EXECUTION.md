# Commission Hearing Document Review — Order of Execution

Goal: the summary hearing exists so the **ENA can review the documents and qualifications the ENP
submitted**. Today the meeting room sidebar only has **Participants | Chat** — there is no way to view
the submitted documents during the hearing. Add a **Documents** tab to the meeting room showing the
application's submitted requirements (good moral, passport photo, filing fee proof, ENF video
certification) plus the qualifications statement / undertakings, with view + download.

Reference rule: the ENA grants the application only if it is "sufficient in form and substance" and
"the applicant proves the allegations contained in the application" — i.e. the ENA must see the
submitted documents and statement during the hearing.

## Scope note: backend NOT required

Everything needed already exists and is reused as-is:

- **Document fetch / view:** `GET /v1/files/{fileObjectId}` (blob, or `?variant=signed` for a 1-hour
  presigned URL) — `apps/backend/src/modules/v1/files/files.controller.ts:128-149`,
  `files.service.ts:281-292`.
- **Access control already authorizes the application's applicant + admins/ENA** —
  `files.service.ts:245-272` (`getActiveRecordForUser`). No backend change.
- **Application + documents data:** `enpCommissionApplication.get` returns the documents
  (requirementKey + fileObjectId + mimeType) — `enp-commission-applications.schema.ts:32-37`.
- **Hearing DTO exposes `applicationId`** to link room → application —
  `commission-hearings.schema.ts:11`, `commission-hearings.service.ts:521`.
- **View/download helpers:** `apps/web/features/enp-commission-application/lib/commission-application-file-actions.ts`
  (`openCommissionApplicationFile` / `downloadCommissionApplicationFile`).

See `backend/README.md`.

> Confidentiality: per the rules, application info is for the ENA (and the applicant's own view).
> The Documents tab is shown to **ENA + applicant only** — NOT to oppositors.

## Tickets

### Frontend

- [x] **F01** — `frontend/F01-hearing-documents-hook.DONE.md` — hook to load the hearing's application + documents
- [x] **F02** — `frontend/F02-documents-tab.DONE.md` — Documents tab in the meeting sidebar (view/download + statement)

## Execute in order

F01 → F02.

## Execution Rule

After EACH ticket: `pnpm lint && pnpm typecheck`; ONE commit (only that ticket's files), subject
`feat(commission-hearing): ... [F01]`; rename to `.DONE.md` and tick the box.
Commit trailer: `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
