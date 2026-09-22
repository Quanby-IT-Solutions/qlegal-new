# Sales-prefilled enterprise form runbook

## Rollout decision

This feature does not introduce a separate rollout flag. The safe rollback path is:

1. Hide or remove the sales UI entry point that generates new links.
2. Leave prepared-form tables and public token handlers deployed so already-sent active links can be revoked or completed.
3. Keep `/register?type=enterprise` and `/register/business` routed to Talk to Sales so rollback never reopens the old public self-submission wizard.

Do not delete prepared-form rows during rollback.

## Runtime controls

- `ENTERPRISE_PREPARED_FORM_LINK_TTL_HOURS` controls the customer link validity window. Default: `168` hours.
- `ENTERPRISE_PREPARED_FORM_RATE_LIMIT_MAX` controls anonymous resolve/upload/submit attempts per token hash and IP. Default: `60`.
- `ENTERPRISE_PREPARED_FORM_RATE_LIMIT_WINDOW_MS` controls the rate-limit window. Default: `60000`.

Public handlers never log raw customer tokens. Operators should identify records by sales lead ID, prepared form ID, link ID, and submitted enterprise application ID.

## Observability and audit events

Prepared-form lifecycle events are emitted with redacted payloads:

- `enterprise_prepared_form.draft_created`
- `enterprise_prepared_form.draft_updated`
- `enterprise_prepared_form.link_generated`
- `enterprise_prepared_form.link_revoked`
- `enterprise_prepared_form.link_resolved`
- `enterprise_prepared_form.submit_rejected`
- `enterprise_prepared_form.submit_completed`

Payloads include IDs, status, reason, and expiry timestamp only. They must not include raw tokens, customer form values, document base64, signatures, or uploaded file contents.

## Manual acceptance flow

1. Submit a Talk to Sales inquiry for an enterprise account.
2. Sign in as a `sales` user and open `/sales/leads`.
3. Open the inquiry detail page.
4. Prepare a draft with the authorized signatory full name populated and locked.
5. Generate a customer link.
6. Open the link in a clean browser session.
7. Confirm locked values are read-only and customer-editable fields can be changed.
8. Attempt direct payload tampering for a locked field such as `signatoryFullName`; expect rejection.
9. Upload all required PDFs.
10. Sign, accept terms, and submit.
11. Confirm exactly one enterprise application is created on the same sales inquiry and duplicate submit/replay attempts fail.

## Support procedures

### Replace a link

1. Open the sales inquiry detail page.
2. Revoke the active link.
3. Confirm the audit log has `enterprise_prepared_form.link_revoked`.
4. Generate a replacement link.
5. Send only the new customer URL to the customer through the existing sales communication channel.

Expired or revoked links should show a generic public message and should not disclose whether a token was valid.

### Correct a sales-entered value

If the customer has not submitted:

1. Revoke the active link.
2. Update the draft value in the sales detail page.
3. Generate and send a replacement link.

If the customer already submitted, do not edit the prepared form. Follow the enterprise application correction process for the submitted application record.

### Customer opened an expired or revoked link

1. Verify the sales lead ID and prepared form ID in internal records.
2. Do not ask the customer to forward the raw token into tickets or chat.
3. Revoke any remaining active replacement links if needed.
4. Generate a new link from the sales inquiry detail page.

## Disposable database verification

Before production rollout, apply migrations against a disposable database copied from a sanitized recent snapshot:

1. Run the migration set that adds prepared forms, links, and document staging associations.
2. Confirm foreign keys from prepared forms to sales leads and submitted applications.
3. Confirm the partial uniqueness constraint prevents multiple simultaneously active pending links per prepared form.
4. Confirm historical `enterprise_applications` reads and document downloads still work.
5. Exercise the manual acceptance flow above.
6. Confirm audit events can be queried by sales lead ID, prepared form ID, link ID, and application ID.

## Security notes

- `signatoryFullName` is permanently locked and cannot be customer editable.
- Unknown or locked customer-submitted fields are rejected during conversion.
- Customer submission is final; link/form rows are marked submitted in the same transaction that creates the enterprise application.
- Public rate limiting is keyed by token hash and IP, not raw token.
