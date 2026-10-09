# MUL-2 — A multi-page capture is one document, combined on the server

**Status:** Accepted · **Decided:** 2026-10-09 (Miguel Isorena) · **Ticket:** PAL-94 (MUL-2) · **Related:** PAL-95 (MUL-3), PAL-99 (MUL-7)

## Decision

A document the client photographs page by page is **one document**. The phone uploads each page as it does today, then asks the server to join them, in the order taken, into one stored PDF, and books that one file. The join happens on the server, never on the phone.

## Context

`DocumentIntake.take` returned one `fileObjectId` per captured page, and the request carried one `documents[]` row per id, all under one `displayName`. Each row became its own `appointmentDocuments` entry, so a two-page deed was booked as two notarisations: two QuickSign projects, two plots, two signature rounds, two fees, two register entries. That is a billing and record-keeping fault, and the most likely origin of the reported two-document appointment.

The alternative, many documents, would have had to tell the client before sending that a three-page capture books three separately notarised documents, and name them distinctly. "Deed of Sale, page 1 of 3" is not a document name on a notarial register. A photographed deed is one instrument, the notary plots one set of fields on it, and the register records one act.

Why the server joins the pages: the client must not assemble a PDF it will later be asked to attest to, and each page has already been converted to PDF on the server when it was uploaded (`asPdfIfConvertible`).

## What was built

- **Backend:** `POST /api/v1/files/combine` (`FilesController.combinePages`), body `{ fileObjectIds: string[], title?: string }`, answering `{ fileObjectId, mimeType, sourceFileObjectIds }`.
  - It accepts 2 to 20 pages, each used once (`bookingDocuments` allows 1 to 20 files).
  - Every page must be the caller's own, live, stored as a PDF, and not infected. A missing page and someone else's page get the same "not found".
  - The pages are joined in order with `pdf-lib` (`lib/combine-pdf-pages.ts`), then stored through `uploadOpenDocumentForClient`, so the result is compressed, stored and scanned like any other client upload.
  - The source pages are kept. They are named in the answer and in the server log, because `file_objects` has no column for them and adding one means a migration plus the repair-file entry.
- **Mobile:**
  - `HttpPageCombiner` calls the route.
  - `DocumentIntake` uses it whenever a capture produced more than one page, and returns one id.
  - A 404 or 405 (a server without the route) keeps the pages as every earlier build did, so the app keeps working until the route is deployed.
  - Any other failure is a failed upload, never pages booked as separate documents.

## Deviations from the ticket

- **TS-05 (published contracts only).** The route is a `files` controller route, not an oRPC contract. That is how the upload routes the app already uses are served (`files/for-open-upload`, `files/uploads/:id/complete`), so it follows the existing file-transfer shape rather than starting a second one.
- **Source pages are recorded in the answer and the log, not on the stored file.** If the register needs to trace a combined document back to its pages later, the column is the follow-up.
- **No migration or report of existing split captures** (ticket change 3). Identifying them (`appointmentDocuments` sharing a `displayName` and a creation second) is a query for whoever owns the data. Nothing is merged automatically, and never a signed one.

## Consequences

- Once the route is deployed, the review step and the quote count a capture as one document and the server books one (MUL-3, MUL-7), so the fee the client is shown before sending matches what is booked. The phone needs no second release for it.
- **Until then the two disagree on that server:** the review shows the capture as one document, while the request still carries one row per page and books one document per page, as every earlier build did. The backend deploy closes it.
