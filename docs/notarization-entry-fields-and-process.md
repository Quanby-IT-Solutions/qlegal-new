# QLegal: document entry, upload, quotation, and notarization

Based on the repository implementation reviewed on October 5, 2026. This describes the application workflow; it does not confirm deployment readiness or replace the notary's assessment of a document.

## 1. What happens after creating an entry?

The normal flow is:

**Upload document → submit review request → notary receives or claims it → notary reviews and sends quotation → client selects the offered schedule, accepts, and settles payment → signing/notarial session → notary completes the act → notarized PDF becomes available.**

Uploading a file alone does not create a booking or complete notarization. The file must be attached to a submitted **document review request**.

The recipient is an **Electronic Notary Public (ENP)** authorized to perform the act. A general lawyer account does not automatically qualify as a notary. A secretary can assist an assigned ENP with quotation and preparation under the application's permission rules.

| Routing choice | What happens | Initial review status |
| --- | --- | --- |
| Select a specific notary (`enpId`) | The request is assigned to that ENP; relevant secretary users are notified too. | `pending` |
| Submit without a specific notary | Eligible certified ENPs can see an open upload and claim it. It is not automatically assigned to every lawyer. | `open` |
| Submit within a firm workspace | Firm access and routing rules apply. Firm notaries cannot claim general marketplace uploads while acting in firm context. | Depends on assigned ENP and workspace |

For an open upload, the ENP's **Approve/Claim** action means accepting responsibility for reviewing it. It changes the request to `pending`; it does not mean the document is already notarized. The client later accepts the quotation, and the review becomes `approved`.

## 2. Entry fields for a direct QLegal submission

These are the fields accepted by `POST /api/v1/document-review-requests`. Required means required for a notarization request; consultation has separate rules.

### Main entry

| Field | Required | Format/default | Meaning |
| --- | --- | --- | --- |
| `title` | Yes | String, 1–255 characters | Name of the request, e.g. “Contract of Lease — Unit 12”. |
| `documents` | Yes | Array; 1–100 attached files for notarization | References to files already uploaded to QLegal. |
| `enpId` | No | ENP user ID | Specific notary to receive the entry. Omit for the open pool; firm rules still apply. |
| `note` | No | String, up to 2,000 characters | Instructions, context, or questions for the notary. |
| `sessionMode` | No | `remote` (default), `in_person`, `hybrid` | Remote video, physical appearance, or mixed appearance. |
| `appointmentPurpose` | No | `notarization` (default), `consultation` | Use `notarization` when the file needs a notarial act. |
| `notarizationType` | No | See the types below | Client's requested act; the ENP classifies documents when quoting. |
| `proposedSlots` | No | Up to 3 timestamp strings; default `[]` | Suggested availability. Use ISO 8601 timestamps with timezone/UTC. |
| `expectedSessionSignerCount` | No | Shared signer-count schema; normally ENP + principal | Expected participants, including the ENP. The ENP refines this in the quotation. |
| `clientRecordingRequested` | No | Boolean, default `false` | Client recording preference for video sessions; ignored for in-person. |
| `clientAppearanceMode` | Hybrid only | `in_person` or `remote` | How the booking principal intends to appear. Hybrid defaults to in-person when omitted. |
| `signingMode` | No | `live` or `pre_signed`; default `live` | Accepted by the API, but the ENP determines the effective per-document mode in the quotation. |
| `documentTypeIds` | No | Up to 10 ENP catalog IDs; default `[]` | Legacy preselected services; ENP sets the services at quotation time. |
| `uploadLimitPaymentIntentId` | No | Successful upload-limit payment ID | Applies a purchased aggregate file-size upgrade to this request. |
| `signerAdmissionMode` | Firm feature only | `shared_room` or `queued_1to1` | Enterprise REN attendance configuration, subject to firm eligibility. |
| `durationMinutes` | Consultation only | Supported consultation duration | Do not send for a notarization request. |

The client ID and ownership are obtained from the authenticated session or delegated user context. They are not entry fields supplied by the caller.

### Each item in `documents`

| Field | Required | Rules | Meaning |
| --- | --- | --- | --- |
| `fileObjectId` | Yes | Nonempty QLegal file ID | Returned by the upload endpoint. A DMS record ID or local file path cannot replace this value. |
| `displayName` | No | 1–255 characters | Readable label for the file. |
| `documentType` | No | 1–255 characters | Instrument label, e.g. “Contract of Lease”; ENP can set/refine classification at quotation. |

Supported notarial-act values are `acknowledgment`, `jurat`, `oath_affirmation`, `copy_certification`, and `signature_witnessing`. Instrument names such as “Affidavit” and “Deed of Sale” are document types, not substitutes for these enum values.

### Upload before submitting

| Upload endpoint | Multipart fields | Use |
| --- | --- | --- |
| `POST /api/v1/files/for-notary` | `file`, `notary_id` | Upload directed to a selected ENP. |
| `POST /api/v1/files/for-open-upload` | `file` | Upload intended for the open pool. |

Upload as the principal/client: request creation checks ownership of attached files. QLegal document storage accepts PDF, DOCX, and images; PDF is the recommended integration format. The default aggregate request cap is 15 MB, with supported paid upgrades to 25 or 50 MB. Do not confuse the upload endpoint's per-file limit with the request's aggregate allowance.

Example request after uploading:

```json
{
  "title": "Contract of Lease — Unit 12",
  "note": "Please review the lease. The lessor and lessee will sign.",
  "sessionMode": "remote",
  "appointmentPurpose": "notarization",
  "documents": [
    {
      "fileObjectId": "REPLACE_WITH_QLegal_UPLOAD_ID",
      "displayName": "contract-of-lease.pdf",
      "documentType": "Contract of Lease"
    }
  ],
  "proposedSlots": []
}
```

This example uses open-pool routing. Add an eligible ENP's `enpId` for a directed request. Fees, quote totals, booking IDs, and notarization completion are generated later; the client does not set them in this entry.

## 3. If the file starts in DMS Orix

Use the handoff flow when DMS should send a file and let the user complete submission in QLegal. It uses a different initial payload from the direct review-request API.

### DMS handoff entry fields

`POST /api/v1/partner/documents`, multipart form data, sent by the DMS backend with its QLegal partner key:

| Field | Required | Rules | Meaning |
| --- | --- | --- | --- |
| `file` | Yes | Maximum 15 MB | Original document to notarize; PDF recommended. |
| `dmsDocumentId` | Yes | Nonempty, up to 200 characters | Original DMS record/document reference, returned with the result. |
| `title` | No | Up to 255 characters | Defaults to uploaded filename. |
| `note` | No | Up to 2,000 characters | Instructions for the notary. |
| `sessionMode` | No | `remote` (default) or `in_person` | Preferred mode; user can confirm/change it before submission. |

The current handoff payload does not include `enpId`, quotation fees, signer details, or `hybrid`. On submission, the handoff service creates an open-pool review request containing the staged file, title, note, and confirmed session mode.

1. DMS sends the file and retains the returned partner document `id` and original `dmsDocumentId`.
2. QLegal returns `handoffUrl`. DMS opens that URL for the user.
3. The user signs in/registers, meets the applicable QLegal booking requirements, reviews the file, and selects **Submit for notarization**.
4. QLegal moves the file into the user's ownership and creates the review request. Before this action, the handoff is `awaiting_user`, not a request received by a notary.
5. The notary review, quotation, payment, and signing flow below runs in QLegal.
6. DMS polls `GET /api/v1/partner/documents/{id}`. Once ready, it retrieves `GET /api/v1/partner/documents/{id}/notarized-file`, or receives the configured return delivery.
7. DMS stores the notarized PDF as a new version linked to `dmsDocumentId`.

Handoff links last seven days and can be submitted by one QLegal user. Account provisioning between QLegal and DMS is a separate feature: creating both accounts does not itself upload a file, authorize delegated notarization calls, or create a booking.

For a DMS interface that performs the entire workflow through APIs, use the direct upload/review endpoints with the partner key **and** a linked user's delegated token. See the full [DMS notarization API guide](integrations/dms-notarization-api.md) for authentication and browser-only steps.

## 4. Notary review and quotation

### Who receives it?

A directed request is assigned to the selected ENP. An open request remains available until an eligible certified ENP claims it through `POST /api/v1/document-review-requests/{id}/claim`. Claiming is exclusive, subject to eligibility and a maximum of three concurrent active exclusive uploads. After an ENP releases a request, that ENP cannot claim the same upload again.

### What does the notary enter?

The ENP reviews the file and sends `POST /api/v1/document-review-requests/{id}/send-quote`. Authorized secretaries may assist on behalf of the ENP.

| Quotation field | Purpose |
| --- | --- |
| `lineItems` | Per-document quotation lines; contract allows up to 10. For notarization, the backend validates lines against the uploaded files. |
| `lineItems[].fileObjectId` | Identifies the uploaded document being quoted. |
| `lineItems[].notarizationType` | Notarial act for that document. |
| `lineItems[].feePhp` | Nonnegative integer fee in Philippine pesos. |
| `lineItems[].documentType` / `enpDocumentTypeId` | Instrument classification or ENP catalog reference. |
| `lineItems[].signingMode` | `live` for unsigned documents; `pre_signed` for eligible previously signed documents. |
| `lineItems[].expectedSessionSignerCount` | Total expected participants for that document, including the ENP. |
| `lineItems[].sessionSignerRoles` | Participant roles: ENP, principal, witness. |
| `lineItems[].sessionSignerSlots` | Role and schedule for each participant; count/roles must agree with other signer fields when supplied. |
| `lineItems[].edstCount` | Number of eDST stamps selected by the ENP. |
| `quoteProposedSlots` | ENP availability choices; up to five. Firm/sub-organization notarization quotes require five valid times; marketplace instant booking uses no availability choices. |
| `durationMinutes` | Quoted duration. |
| `notes` | Quotation explanation, up to 2,000 characters. |
| `enpRecordingRequested` | ENP recording preference for video sessions. |
| `signerAdmissionMode` | Eligible firm REN shared-room or queued attendance setting. |

The quote schema also accepts request-level `notarizationType` and `signingMode`; the per-document values drive document preparation. The request changes to `quote_sent`. An ENP can revise a pending/sent quotation within the service's rules.

The ENP's signing-mode choice determines whether the principal signs electronically or attests to an existing signature. The implementation limits pre-signed handling to eligible act types; it forces live signing for other types. Do not assume every already-signed document is eligible for the pre-signed path.

## 5. Client acceptance, payment, and the notarial session

1. **Review quotation:** the client checks the assigned ENP, document classification, fee, signing mode, participant requirements, and schedule.
2. **Select schedule:** if the quote offers availability times, the client supplies a matching `selectedSlot`. Client suggestions at upload are not confirmed bookings.
3. **Settle payment/accept:** use the quoted appointment/payment workflow, then `POST /api/v1/document-review-requests/{id}/accept-quote` as applicable. For a paid remote/hybrid quote, online payment must be completed before acceptance; payment confirmation can automatically approve the meeting flow. In-person permits cash selection. Zero-fee requests do not need a positive-value checkout.
4. **Follow the approved route:** the response supplies `approvedPath` and the appointment or QuickSign bootstrap information.

| Mode | Approved route | What happens next |
| --- | --- | --- |
| `remote` — REN | `meeting` | Participants meet through the video/lobby flow, complete required checks, and sign/attest; ENP performs the act and completes the electronic notarial book/session. |
| `hybrid` | `meeting` | Video-based workflow with per-participant appearance choices. |
| `in_person` — IEN | `quicksign` | Parties appear physically; ENP prepares/plots the document, distributes signing or attestation links, completes sealing and electronic notarial book steps. Multiple documents progress through the queue. |

Account creation does not remove notarial eligibility requirements. Ordinary QLegal browser requests require authentication and any required session MFA. Creating a review request checks verified KYC and government-ID eligibility. At signing/session time, participant identity, applicable liveness, ENP commission/certification, and other readiness checks still apply. DMS user provisioning may happen before QLegal verification, but notarization submission and signing have their own checks.

Quotation acceptance is not notarization completion. Do not mark a DMS record “notarized” merely because payment succeeded or the review status is `approved`.

## 6. Statuses to display and retain

### QLegal review request

| Status / field | Suggested user label | Meaning |
| --- | --- | --- |
| `open` | Waiting for a notary | Unassigned, eligible for claim. |
| `pending` | With notary for review | Assigned/claimed, awaiting quotation or review action. |
| `quote_sent` | Quotation available | Client must review schedule, price, and acceptance/payment requirements. |
| `approved` | Accepted — notarization in progress | Approved workflow has started; may still need signing and completion. |
| `cancelled` | Cancelled | An unassigned open request was cancelled. |
| `notarizationComplete: true` | Notarization completed | Workflow has completed; retrieve the notarized result. |

`rejected` and `declined` exist in the schema, but current rejection/decline/release flows generally return an assigned request to `open`, exclude its previous ENP, and retain the reason. Cancelling an assigned pending/quoted request can also release it to the pool rather than ending it permanently. Read the returned status rather than guessing from the action name.

### DMS partner document

| Status | Meaning |
| --- | --- |
| `awaiting_user` | File staged; user has not submitted the handoff. |
| `in_progress` | Review request created; notarial workflow ongoing. |
| `notarized` | Notarized result available. |
| `expired` | Handoff expired before submission. |

Retain the DMS record ID, partner document ID (handoff flow), QLegal file IDs, review request ID, quote/approved appointment ID, approved route, assigned ENP, effective schedule, payment state, and final result reference. Track review, payment, and result-return states separately: a notarized file may be ready while delivery back to DMS is still pending or failed.

## 7. Practical entry form and process checklist

For a simple DMS **Send for notarization** screen, collect the file, original DMS document reference, title, note, and remote/in-person preference. After sending, show an **Open QLegal to submit** action using the handoff URL. Do not ask the uploader to invent quotation fees or pretend a notary has received the file before QLegal submission.

For a direct QLegal entry form, collect title, uploaded files, note, session mode, optional eligible notary, and optional availability. The ENP supplies the detailed quotation, classification, and signing requirements after reviewing it.

Before considering the process complete, verify all of the following:

- The file upload succeeded and the review request was submitted.
- An eligible ENP is assigned or has claimed the request.
- The quotation and schedule are accepted, with payment resolved for the selected mode.
- All required parties completed signing/attestation and readiness checks.
- The ENP completed notarization, sealing, and the required electronic notarial book/session steps.
- The final notarized PDF is available and, for DMS handoffs, stored back against the original DMS record.

## Source references

- [Direct entry and quotation schemas](../packages/contracts/src/modules/v1/document-review-requests/document-review-requests.schema.ts)
- [Review-request routes](../packages/contracts/src/modules/v1/document-review-requests/document-review-requests.contract.ts)
- [Workflow implementation](../apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts)
- [DMS handoff implementation](../apps/backend/src/modules/v1/partner/partner-documents.service.ts)
- [DMS handoff API guide](integrations/dms-send-document-api.md)
- [Full notarization API guide](integrations/dms-notarization-api.md)

If an older guide conflicts with current routing or schema behavior, check these contracts and services first. In particular, the current open-pool flow uses exclusive claim followed by quotation, not a mandatory competing-quote timer.
