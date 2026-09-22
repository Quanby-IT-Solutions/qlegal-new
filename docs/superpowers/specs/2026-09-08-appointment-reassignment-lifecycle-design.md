# Appointment Reassignment Lifecycle Design

## Goal

Make an ENP-initiated appointment reassignment continue the client’s booking with the selected replacement ENP after the client accepts, while preserving the original cancellation as an auditable historical record.

## Problem

An ENP cancellation currently creates a cancelled source appointment and lets a secretary propose a replacement ENP. Client acceptance creates a replacement appointment, but the experience does not make the distinction clear:

- Shared appointment UI can show the client-only “Lawyer Change Requested” panel, including accept and deny actions, to an ENP.
- ENPs can see client-facing wallet-credit cancellation copy.
- The secretary Requests page excludes accepted reassignment sources, so it has no reassignment history or a dedicated Reassigned tab.
- The live replacement appointment is not explicitly surfaced as the record the proposed ENP should use to begin the meeting.

## Product Rules

### Source and replacement records

- The original appointment remains `cancelled` after an ENP cancellation. It is the permanent audit record for the original ENP, cancellation reason, and cancelled timestamp.
- When the client accepts a pending replacement proposal, the system uses the replacement appointment as the active record. It retains the original title, description, schedule, duration, session mode, notarization type, attached documents, document fee snapshots, and eligible QuickSign setup.
- The replacement has the selected proposed ENP as its assigned ENP.
- A successful online payment transfers to the replacement record; no wallet credit is created merely because the client accepts reassignment.
- Cash and successful online-payment replacements are `confirmed`. A quoted-but-unpaid replacement is `quote_sent`. An unquoted replacement is `pending`.
- The proposed ENP must be able to see and start a confirmed replacement at the original scheduled time under the existing meeting-start rules.
- Denial keeps the source cancelled and makes the eligible client payment credit available through the existing cancellation-credit workflow.

### Role-specific copy and actions

- Only the client/principal receives the pending ENP-change panel and can accept or deny it.
- The original ENP and proposed ENP never receive accept or deny controls for a reassignment proposal.
- A client cancellation notice may explain the client’s wallet credit and its automatic application to future eligible online quotes.
- An ENP cancellation notice must not claim that “your notary” cancelled the appointment or mention the client’s wallet. It states that the appointment was cancelled, identifies the reason when available, and directs the ENP to reassignment status or the secretary workflow.

### Secretary Requests reassignment visibility

- Add a `Reassigned` view at `/secretary/requests`.
- The Reassigned view includes both pending and accepted proposals within the authenticated secretary’s assigned sub-organization scope.
- Pending rows are labelled `Awaiting client`; they show the original ENP, proposed ENP, client, appointment schedule, and any secretary note. They do not expose a second reassignment action.
- Accepted rows are labelled `Reassigned`; they show the same audit context plus the replacement appointment’s ID, scheduled time, assigned ENP, and live appointment status.
- The existing `Cancelled` view contains only ENP-cancelled appointments with no accepted reassignment, so it remains an actionable queue for secretary work.
- Secretary filters, search, pagination, and ENP scoping apply equally to reassignment rows.

## Architecture

Continue using `appointments` as the live booking record and `appointment_reassignment_proposals` as the reassignment audit record. Do not add a new appointment status and do not reactivate a cancelled source appointment.

Extend the secretary contract with a reassignment-history list response that joins each proposal to its source and, for accepted proposals, its replacement appointment. The backend must enforce the same assigned-sub-organization scope used by the current secretary cancellation and appointment queries. The web Requests screen consumes that endpoint via a TanStack Query hook and renders a dedicated table.

Keep payment transfer and replacement appointment creation in the existing transactional `acceptEnpReassignment` service method. Tighten the client UI so the proposal panel is gated by the authenticated viewer being the source appointment’s client. Make cancellation notice content accept the viewer role or ownership context rather than assuming the viewer is the client.

## Error Handling and Security

- The accept and deny service operations remain client-only and must verify that the proposal belongs to the source appointment and is still pending.
- Secretary reassignment history must never return appointments outside the secretary’s assigned ENP sub-organizations.
- The source appointment stays inaccessible for meeting start because it remains cancelled. The replacement, not the source, determines lobby access and meeting start.
- If an accepted proposal has no replacement appointment due to legacy/corrupt data, return an explicit null replacement field and render `Replacement unavailable` rather than incorrectly showing it as actionable.

## Testing Requirements

- Backend service tests cover accepted reassignment creation, status preservation for paid/cash/quoted/unquoted sources, payment transfer, and meeting eligibility on the replacement.
- Backend secretary tests cover pending and accepted reassignment history, source/replacement fields, ENP scope, and exclusion of accepted sources from the actionable Cancelled list.
- Contract schema tests cover the reassignment-history response including nullable replacement data.
- Web tests cover client-only accept/deny controls, ENP-safe cancellation copy, Reassigned tab query and display states, and accepted replacement status rendering.
