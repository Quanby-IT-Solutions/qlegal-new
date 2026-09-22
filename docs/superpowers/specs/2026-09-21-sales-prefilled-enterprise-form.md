# Sales-prefilled enterprise application

## Purpose and scope

Enterprise prospects will no longer submit the public registration wizard. They begin with a public sales inquiry. The sales team collects the prospect's source documents, prepares the enterprise application, and sends the prospect a unique customer link to review, complete the specifically permitted fields, sign, accept the terms, and submit.

The `sales` platform role is the primary operator for this workflow. `super_admin` has full oversight access to the same sales inquiries, prepared forms, link state, and final application, but it is not the day-to-day operator role. Existing sales routes and their role guard pattern (`sales` and `super_admin`) are the authorization model for prepared-form management.

Customer submission is final. It creates the completed application without a later sales approval or qualification step. This feature does not alter historical enterprise applications or their document downloads.

## Actors and authorization

| Actor | Allowed actions |
| --- | --- |
| Anonymous customer with a valid link | Resolve its sanitized prepared form; upload a required document when the link permits it; provide mandatory signature and terms acceptance; submit once. |
| `sales` | Create and edit a prepared form for a sales inquiry; enter document-derived values; select permitted customer-editable business fields; attach/verify documents; create, revoke, and replace links; view submitted outcome. |
| `super_admin` | All sales actions for oversight, including viewing and managing prepared forms and links. |
| All other roles | No prepared-form or link-management access. |

The public customer routes are deliberately anonymous: the communication model is a link sent by sales. No account creation, sign-in redirect, or session restoration occurs in this flow.

## Data model and conversion boundary

A prepared form is a new draft-backed record associated with one existing `sales_leads` row. It stores normalized application values, the explicit customer-editable business-field keys, operator audit fields, and its own lifecycle. A separate link record stores only a SHA-256 hash of an opaque random token. The raw token is returned only when a link is generated and is never stored or returned by a later read.

On successful customer submission, one database transaction must:

1. Re-resolve the prepared form and active link from the token hash and lock them for the conversion decision.
2. Validate the persisted field policy, locked values, required compliance evidence, and the complete existing enterprise-application schema.
3. Create one new `enterprise_applications` row associated with the original `salesLeadId`, attach every verified document row, and persist the actual signature and terms acceptance timestamp.
4. Mark the prepared form and link submitted with the final application ID.

If any validation or persistence operation fails, the transaction rolls back: no final application is created and the link remains unconsumed. A subsequent successful call consumes the link; every later submit attempt is rejected as already submitted. The conversion never creates a second sales lead and never updates a historical completed application.

## Field policy

The server owns the field registry and persists the selected editable keys on each prepared form. The web client may render a field as read-only, but that is not authorization. Submit accepts only keys explicitly permitted by the persisted policy, plus the mandatory customer compliance inputs listed below. Unknown keys and altered locked values are rejected before mutation.

Default policy is conservative and deterministic: every configurable business field starts **locked**. Sales explicitly opts in only the fields the customer needs to correct or complete. `signatoryFullName` is permanently locked and cannot be added to the editable key list by any sales request, UI, or API client.

### Configurable business fields

These existing `CreateEnterpriseApplicationSchema` keys may be selected by sales as customer-editable; otherwise they are locked to the prepared value:

| Group | Existing keys | Initial state |
| --- | --- | --- |
| Company | `registeredCorporateName`, `tradeDbaName`, `secDtiRegistrationNumber`, `tin`, `taxRegistrationType`, `registeredHeadOfficeAddress`, `primaryCorporateWebsite`, `whitelistedEmailDomains` | Locked; sales may opt in each key. |
| Authorized-signatory contact | `signatoryCorporateTitle`, `signatoryEmail`, `signatoryPhone`, `signatoryIdTypeAndNumber` | Locked; sales may opt in each key. |
| Company administrator | `adminFullName`, `adminCorporateTitle`, `adminEmail`, `adminPhone` | Locked; sales may opt in each key. |
| Scope | `primaryObjective`, `estimatedMonthlyVolume`, `deploymentMethods`, `inHouseLegalTeamStatus` | Locked; sales may opt in each key. |
| Training | `trainingScheduleOption`, `standardSlotTuesday`, `standardSlotThursday`, `standardSlotSaturday`, `customSchedule1`, `customSchedule2`, `customSchedule3`, `approximateAttendees` | Locked; sales may opt in each key. |

### Always locked identity field

| Existing key | Rule |
| --- | --- |
| `signatoryFullName` | Always locked. Sales must populate it from the authorized-signatory documentation before a link can be activated. The customer link may display it but never submit a replacement value. The server rejects a changed value even if a caller tampers with the request. |

### Mandatory compliance inputs and server-managed values

These fields are explicitly outside the sales-configurable business-field policy. They must not silently fall through to a UI default.

| Existing key | Classification | Final-conversion requirement |
| --- | --- | --- |
| `signatureDataUrl` | Customer-supplied, mandatory, not sales-prefillable | Customer must provide a real signature image through the customer link in the same active session before final submit. It must pass the existing image/data-size validation. Sales cannot insert a placeholder or a copied signature on the customer's behalf. |
| `acceptedTerms` | Customer-supplied, mandatory, not sales-prefillable | Customer must actively accept the then-current Terms of Use and Privacy Policy at submit. The API requires `true` and records `acceptedTermsAt` at successful conversion. Sales cannot pre-check, infer, or fabricate acceptance. |
| `signatoryPrintedName` | Server-derived compliance value | At conversion the server derives this exactly from the final, locked `signatoryFullName`; the customer does not edit it. This is a derived copy of verified identity data, not a placeholder. |
| `designatedCorporateTitle` | Server-derived compliance value | At conversion the server derives this from the final `signatoryCorporateTitle`, after any permitted customer edit. It is not independently editable and is never a placeholder. |
| `signedAtDate` | Server-managed compliance value | At conversion the server records the successful submission date using the authoritative server clock in the format required by the existing application schema. It is not supplied by sales or the browser. |
| `documentStagingIds.sec_dti_certificate` | Server-managed verified attachment | A real SEC/DTI certificate must be attached to this prepared form before conversion. |
| `documentStagingIds.articles_of_incorporation` | Server-managed verified attachment | A real latest Articles of Incorporation and By-Laws document must be attached before conversion. |
| `documentStagingIds.mayors_business_permit` | Server-managed verified attachment | A real current Mayor's/Business Permit must be attached before conversion. |
| `documentStagingIds.bir_2303` | Server-managed verified attachment | A real BIR Certificate of Registration (Form 2303) must be attached before conversion. |
| `documentStagingIds.secretary_certificate` | Server-managed verified attachment | A real original notarized Secretary's Certificate authorizing the named representative must be attached before conversion. |
| `documentStagingIds.signatory_government_id` | Server-managed verified attachment | A real front-and-back government photo ID for the authorized signatory must be attached before conversion. |

Sales may attach documents it already received, or the anonymous customer link may provide a dedicated document-upload action for a missing required document. In either case, the server binds the upload to the prepared form and document type; the customer never submits arbitrary staging IDs. The customer resolve response exposes only safe document completion metadata (type and presence/file metadata as needed), never document contents or IDs usable outside that form.

An active form cannot be finally submitted until all six required document types are present, distinct, unexpired, PDF uploads that satisfy the current application upload checks. A missing, expired, mismatched, duplicated, or unverified document produces a validation error and no conversion.

No actor may substitute empty strings, synthetic document IDs, a generic signature image, `true` for consent without the customer's action, an arbitrary printed name/title, a made-up date, or any other fabricated placeholder to satisfy final conversion. The old public wizard's compliance requirements remain mandatory; this workflow changes who supplies the business data, not the evidentiary standard.

## Link lifecycle and security contract

Prepared-form status is `draft`, `sent`, or `submitted`. `draft` has no active usable customer link. Generating a link moves it to `sent`; an unrevoked, unexpired, unsubmitted link for a sent form is `active` for customer access. Successful conversion moves it to `submitted`.

Each link has a separate lifecycle: `active` → `submitted`, `revoked`, or `expired`. `revoked` and `expired` are terminal. A submitted link is terminal and replay-protected. Sales may revoke an active link idempotently and may replace it: replacement revokes the prior active link before issuing a new opaque token. A prepared form may have at most one active link.

Tokens must be cryptographically random, high-entropy, opaque values. The database stores only the token hash; logs, analytics, list views, and later management reads must not expose the raw token. Resolve and submit look up by hash and return indistinguishable public invalid-link responses for unknown/revoked tokens, while expiry and already-submitted states may receive clear non-sensitive recovery guidance. Anonymous resolve, upload, and submit are rate limited by token and client IP. Token expiry uses the configured TTL and is checked by the server on every operation.

## Sales and customer experience contract

Sales operates from `/sales/leads/[id]`; `/admin/sales-leads/[id]` exposes the same form/link information for super-admin oversight. From a sales inquiry, an operator creates or resumes a prepared form, enters verified values, attaches source documents, explicitly selects any customer-editable business keys, and creates or replaces the link. The UI must explain that `signatoryFullName` is permanently locked because it comes from the authorized-signatory documentation.

The customer route is tokenized and excluded from navigation and sitemap generation. It displays only the sanitized prepared values and the exact persisted policy. Locked values are rendered read-only; editable fields render normal controls. It also renders missing-document upload controls, a signature control, and terms acceptance only when required. A successful final submit shows a receipt/result state and disables further submissions.

The old public enterprise wizard and all public enterprise CTAs redirect prospects to `/talk-to-sales`; tokenized links are the sole public application route.

## Migration and rollout

Add new prepared-form and link tables; do not migrate, modify, or require backfill for existing `enterprise_applications` or their documents. The tables need a foreign key to `sales_leads`, audit actor IDs, token hash, expiration/revocation/submission timestamps, persisted values, persisted editable keys, and the final application ID. Add a database-supported partial unique constraint/index or transaction-safe equivalent to enforce one active link per prepared form.

Deploy in this order: migrate database and deploy backend/contracts; deploy sales management UI; deploy anonymous token page and uploads; switch public enterprise CTAs/wizard route to `talk-to-sales`; monitor token failures, submission failures, and conversion integrity. Rollback of the public CTA change returns prospects to sales inquiry rather than re-enabling a partially retired public application flow. Existing final applications remain readable throughout.

## Acceptance criteria

- A `sales` user can operate the workflow from an existing inquiry; `super_admin` can oversee it; other roles cannot.
- A prepared form has an explicit persisted policy, and no customer business field is editable until sales selects it.
- `signatoryFullName` is always rejected if changed by a customer request.
- A valid anonymous link is opaque, expires, can be revoked/replaced, and cannot be replayed after successful submission.
- Final submission atomically creates exactly one application tied to the original sales lead and consumes the link, with no sales approval state.
- Final conversion fails safely unless the customer supplied a real signature and consent and all six real required documents are present. No placeholder data is created.
