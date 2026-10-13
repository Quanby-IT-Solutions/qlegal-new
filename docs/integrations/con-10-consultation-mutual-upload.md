# CON-10: may the client share a document during a consultation?

**Status:** decided, shipped on the phone 2026-10-13 · **Written:** 2026-10-06 · **Owner:** Miguel Isorena (mobile); the permission itself is the backend's · **Ticket:** CON-10 (Linear PAL-60)
**Refs:** `linkMeetingDocument` (`appointments.service.ts`), web `canUploadMeetingDocuments`, `ConsultationDocumentsSheet`

## Decision

**Yes: the booking client may share a document during their own consultation.** (Written
as "the server must grow that permission first"; see the correction below, it already had.) A consultation is a lawyer reading a document with
you; a client who cannot put a document in front of the lawyer mid-session has a materially
smaller product.

## Correction to the ticket's premise (2026-10-13)

CON-10 was written on the belief that web's client upload fails with a 403 because the only
route is the ENP's `linkMeetingDocument`. **That was inaccurate.** Web's client never calls
that route: `session-documents-panel.tsx` `handleUpload` sends a non-ENP through
`principalUpload` (`uploadPrincipalMeetingDocumentFile`), which posts multipart to
`POST /appointments/{id}/meeting-documents/principal-upload`
(`meeting-documents.controller.ts` `principalUpload`). That route already accepts the
booking client of an `in_session` appointment: it stores the file as an
`appointment_attachment`, then `linkPrincipalMeetingDocument` links it and emits
`appointments:meeting-document-added` to the ENP. No backend change (CON-BE-3, PAL-76) is
needed for the client to share.

## What the phone does now

**The booking client can share one document during an `in_session` consultation, over the
same route as web.** In the live session, the "Documents" button (it read "Documents (view only)" before)
opens the sheet; the client sees a
**Share a document** button there (never the lawyer, never on a notarisation). It asks for a
photo or a file, then:

1. Checks the file on the phone: not empty, at most **25 MB** (`SIGNABLE_DOCUMENT_MAX_BYTES`
   in `file-buckets.ts`, applied to `appointment_attachment`), and one of PDF, Word `.docx`,
   JPG, PNG. The documents bucket accepts any `image/*` (`assertMimeAllowedForBucket`), but
   `CONVERTIBLE_MIMES` in `files.service.ts` converts only JPEG and PNG to PDF server-side
   (`assertConvertibleImage` refuses the others), so WEBP and the like are refused on the
   phone with a plain sentence. The picker already re-encodes HEIC to JPEG. **Images are sent
   as they are**: the phone does not build PDFs (web does, with `pdf-lib`; the server
   conversion makes that unnecessary here, and no dependency was added).
2. Reads `GET /appointments/{id}/booked-document-types`. If the booking carries types, the
   server requires `enp_document_type_id` (`resolveBookedDocumentTypeForUpload`): one type
   is used without asking, several are offered as buttons. With none, the field is omitted.
3. Posts multipart with `file`, `document_name` (the file's name, trimmed, at most 255
   characters), `document_type` (the same name, as web sends it) and the optional type id.
4. Re-reads `GET /appointments/{id}/attachments` and the new document appears in the same
   sheet, with a confirmation. Progress shows while it uploads.

Every failure maps to its own sentence (not in session, too large, already attached, rate
limit, unsupported type, generic). **The server's message is never shown**: a Drizzle error
can begin `Failed query:` and carry SQL and the caller's own values.

The lawyer's phone listens for `appointments:meeting-document-added` (`LiveEvents`) and, for
its own appointment only, re-reads the consultation documents sheet and the open ENP session
documents panel.

Tests: `CON10-T01..T08` in `test/features/session/con_consultation_session_test.dart`
(`CON10-T03` now asserts the new hint instead of "no upload control"), and `CON10-T09..T11`
in `test/features/session/con10_share_document_live_test.dart`.

## Not verified here

Against a deployed server: the phone-to-server upload has been exercised against a fake
transport only. Image conversion also depends on `DOCUMENT_CONVERTER_URL` being set on the
server; without it a JPEG or PNG is stored unconverted (`asPdfIfConvertible`).
