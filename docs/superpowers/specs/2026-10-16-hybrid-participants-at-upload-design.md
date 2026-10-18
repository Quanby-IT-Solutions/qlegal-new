# Hybrid: participants chosen at upload, confirmed on quote, locked at payment

Scope: **hybrid session mode only**. Remote and in-person flows are unchanged.

## Goal

Move "additional witness/principal" setup from the ENP's post-payment `HybridSignerSetupCard` to the client's upload. The ENP reviews it before sending the quote; the client confirms it on the quote; payment locks it.

## Flow

1. **Upload (client).** Hybrid upload form gets "Additional participants": rows of `role` (witness | principal), `email`, and `appearanceMode` (IEN | REN).
   - Default mode per row is the opposite of the client's own mode (client IEN gives REN; client REN gives IEN).
   - Rows the client has not edited follow the client's mode when it changes. Hand-edited rows stay.
   - Participants never choose their own mode (their IEN/REN choice page is removed).
2. **ENP review (before sending quote).** Review screen lists participants with their mode. The ENP can change a mode, add, or remove participants. Seat count feeds `sessionSignerSlots`, so the quote line re-prices. Every participant must have a mode before the quote can be sent.
3. **Client quote review.** The signing setup is shown and editable (participant modes, add/remove, client's own mode). A required checkbox "I confirm the signing setup" gates Accept/Pay. Edits re-price the quote.
4. **Payment.** On successful payment the participant setup is locked server-side; edits are rejected. The client's own mode stays editable until the ENP plots signatures (`hybridSignersLockedAt`).
5. **Delivery.**
   - REN participants: meeting link by email and Qchat immediately on payment.
   - IEN participants: signing link by email and Qchat after the ENP plots signatures, same as normal IEN.
   - Qchat is skipped for participants with no account; email still goes out.

## Labels

Everywhere a participant's mode is shown (upload, ENP review, quote review, post-payment read-only view) use `Hybrid - REN` / `Hybrid - IEN`.

## Components touched

- `packages/contracts`: document-review-requests schema (participants on the request, `appearanceMode` per row), quote/confirm fields, hybrid setup schemas.
- `packages/db`: persist participants and the setup-confirmed/locked-at marker on the review request/quote.
- Backend `document-review-requests` service: seed slots from participants; ENP edit and send-quote validation; client quote edit and confirmation; reject edits after payment. `finalize-document-review-quote-payment.ts`: create guest invites from the confirmed setup, send REN link (email + Qchat via `MessagesService` system DM). IEN link path unchanged, with Qchat added where the plot-confirm sends the email.
- Backend `hybrid-signer-setup.service.ts` / `hybrid-signer-seats.ts`: stop ENP post-payment guest invitation; participants read-only; remove participant self-choice.
- Web: `upload-mode-section.tsx` / hybrid upload form (participant rows), ENP review UI, client quote UI (editable setup + checkbox), `hybrid-signer-setup-card.tsx` (read-only participants), remove guest choice page.

## Error handling

- Duplicate emails, or the client's or ENP's own email as a participant, are rejected (reuse `validateHybridGuests` and party-email checks).
- Sending a quote with a participant lacking a mode fails with a clear message.
- Pay is blocked without the confirmation checkbox, and the backend verifies it.
- Edits after payment return `BAD_REQUEST` (setup locked).
- Invite delivery failure on payment is logged and does not roll back payment; a retry path re-sends (reuse existing remove-on-failure logic).

## Testing

- Unit: default-opposite-mode helper; seat/slot building from participants; lock checks.
- Service: ENP edit validation; client confirm gating; finalize-payment creates invites and sends REN email + Qchat, and skips Qchat without an account; IEN sends after plotting.
- Update `hybrid-signer-setup.service.spec.ts` and `finalize-document-review-quote-payment.spec.ts`.

## Out of scope

Remote and in-person sessions; changing quote pricing rules beyond seat count; Qchat for non-account guests.
