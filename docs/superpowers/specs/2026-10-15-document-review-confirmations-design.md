# Document Review Confirmation and IEN Plotting Design

## Goal

Make the client-selected document type, signing status, and requested schedule explicit review points for ENPs and authorized secretaries before a document-review quote is sent, while allowing authorized secretaries to plot signatures for IEN requests.

## Confirmed understanding

The client supplies an initial document type, signing status, and preferred notarization date/time during upload. The ENP or an authorized secretary reviews those values. They must confirm the document type and signing status, or change them when incorrect. They may accept the client’s requested time or provide an alternative preferred time. The reviewer-confirmed values become authoritative for the quote and downstream appointment/session data.

“SA SIGNING STATUS CONFIRM NA LANG SA SIDE NG ENP KUNG MALI THEN CHANGE ANG SELECTION” means the signing status is confirmed on the ENP side; if the client’s value is wrong, the ENP changes the selection before sending the quote.

## Actors and permissions

- Clients can propose document type, signing status, and preferred time during upload.
- Assigned ENPs can review and change those values and send the quote.
- Secretaries authorized to act for the assigned ENP receive the same review and confirmation controls.
- Authorized secretaries can access IEN signature plotting for eligible IEN QuickSign reviews.
- Unauthorized users cannot confirm quotes, change reviewer-authoritative values, or plot signatures.

## Workflow

```text
Client upload
  ├─ proposed document type
  ├─ proposed signing status
  └─ proposed time
          ↓
ENP / authorized secretary review
  ├─ confirm or change document type
  ├─ confirm or change signing status
  ├─ accept client time OR propose an alternative
  └─ for IEN, plot signatures when the review is eligible
          ↓
Quote sent with reviewer-authoritative values
          ↓
Client reviews and accepts the quote
          ↓
Appointment / REN / IEN session uses the confirmed values
```

## Data model and contract behavior

The existing client proposal fields remain available so older requests and open-pool uploads continue to work. Quote submission adds explicit reviewer decisions rather than silently reusing client values.

The quote input should carry, per uploaded document:

- the authoritative document type name and, when applicable, the ENP catalog document-type ID;
- the authoritative signing status (`live` or `pre_signed`);
- a required confirmation indicator that proves the reviewer checked the document type;
- a required confirmation indicator that proves the reviewer checked the signing status.

The quote input should carry schedule intent at the request level:

- the client’s proposed time, retained for comparison/audit;
- whether the reviewer accepted the client time;
- an alternative reviewer-proposed time when the client time is not accepted.

The server must validate that a reviewer-proposed alternative is present when the client time is rejected and that all times are valid ISO datetimes. Server-side authorization remains the source of truth for ENP and secretary access.

Persist reviewer decisions with the request/file or quote records that already own the corresponding values. Do not use UI-only confirmation state. Existing data without confirmation metadata should remain readable and require confirmation before a new quote can be sent.

## ENP and secretary UI

In Send Quote:

- Restore the ENP document-type selector, seeded from the client’s selected type and the ENP’s configured catalog.
- Show the client’s original selection and make the reviewer’s selection explicit.
- Require a “Document type confirmed” checkbox.
- Show signing status with the client’s proposed value selected initially.
- Require a “Signing status confirmed” checkbox; changing the selection resets the checkbox.
- Show the client’s requested date/time.
- Provide “Accept client time” and “Propose another time” states. The latter requires a date/time input.
- Render the same controls for secretaries acting for an ENP; labels should identify that the secretary is confirming on behalf of the ENP.

The quote submit action remains disabled until required confirmations and schedule requirements are satisfied.

## IEN secretary plotting

For an IEN review after the quote/payment flow makes a QuickSign project eligible:

- authorized secretaries see the existing IEN plotting action in the secretary/review surface;
- plotting opens the existing QuickSign plotting workflow rather than creating a second signature-placement implementation;
- access is guarded by the existing secretary-to-ENP authorization helper and the same review/project eligibility checks used by ENPs;
- live and pre-signed signing rules remain enforced by the existing QuickSign/session logic;
- plotting completion is persisted through the existing project state and is visible to the ENP/client.

## Client-facing behavior

The client quote review should distinguish:

- “You requested” values (the original document type, signing status, and time); and
- “Confirmed by your notary” values (the reviewer-authoritative selections and schedule).

If the ENP proposes a different time, the client must see and accept that time before the appointment is finalized. The client should not be able to edit reviewer-confirmed document type or signing status from the quote acceptance surface.

## Error handling and compatibility

- A quote cannot be sent with missing document-type or signing-status confirmation.
- A rejected client time cannot be sent without a valid alternative time.
- Existing open requests without a client time may continue through the quote flow without schedule confirmation, subject to current marketplace behavior.
- Existing requests without a client document type should require the reviewer to choose one before quoting.
- Authorization failures must be returned as normal forbidden responses and must not expose another ENP’s requests or plotting links.
- Legacy quote data remains readable; new reviewer confirmation fields are required only when sending or changing a quote.

## Testing requirements

- Contract tests for required confirmation combinations and schedule validation.
- Backend service tests for ENP and authorized secretary quote submission, rejected schedule handling, and unauthorized access.
- UI tests for confirmation reset after changing a selection, accepted versus alternative schedule, and secretary parity.
- IEN plotting authorization and eligibility tests for ENP, authorized secretary, and unauthorized users.
- Client quote tests proving reviewer-confirmed values are displayed as authoritative and are not editable.
- Regression tests for consultation/open-pool requests and legacy requests without proposed times.

## Scope boundaries

This design does not change the underlying QuickSign plotting algorithm, introduce a new signature editor, or require a new client upload wizard. It integrates the confirmation state into the existing quote and secretary/IEN workflows.
