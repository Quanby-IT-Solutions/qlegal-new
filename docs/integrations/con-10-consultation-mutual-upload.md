# CON-10: may the client share a document during a consultation?

**Status:** decided · **Written:** 2026-10-06 · **Owner:** Miguel Isorena (mobile); the permission itself is the backend's · **Ticket:** CON-10 (Linear PAL-60)
**Refs:** `linkMeetingDocument` (`appointments.service.ts`), web `canUploadMeetingDocuments`, `ConsultationDocumentsSheet`

## Decision

**Yes: the booking client may share a document during their own consultation, and the
server must grow that permission first.** A consultation is a lawyer reading a document with
you; a client who cannot put a document in front of the lawyer mid-session has a materially
smaller product.

## Today

- The server refuses it. `linkMeetingDocument` throws "Only the ENP for this appointment may
  upload session documents" for anyone who is not the appointment's ENP
  (`appointments.service.ts:2996-2999` at `c5ec99e42`), and the contract describes the route
  as ENP-only (`appointments.contract.ts`).
- Web offers the control anyway: `canUploadMeetingDocuments` returns true for a consultation
  client who is not a guest (`apps/web/features/appointments/lib/consultation-meeting-access.ts`),
  so on web it fails with a 403.

## What the phone does now

**No client upload control, in any state** (it could only 403). The consultation's documents
are one "Documents (view only)" button in the live session, opening a sheet that lists the
attached files (a PDF opens in the in-app reader) and says: *"Documents are shared by
attaching them when the consultation is booked."* Test `CON10-T03` asserts there is no
upload control and the note is shown.

## Follow-ups

- **CON-BE-3 (Linear PAL-76):** let `linkMeetingDocument` accept the booking client of an
  `in_session` consultation, with a client-side file-ownership assert. Web's control starts
  working when it lands; no web ticket is needed.
- **Mobile, after PAL-76 is deployed:** an in-session share path for the client, reusing
  `DocumentIntake` and the consultation's no-aggregate-cap rule. Until then the note above
  stands.
