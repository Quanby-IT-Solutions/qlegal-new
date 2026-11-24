# NPH existing account linking API

Phase one connects an existing DMS user to an existing NPH client. It grants identity and connection-status access only. It does not create accounts, synchronize passwords, upload documents, or authorize notarization. NPH implementation is local until the migration and application are deployed.

## Configuration and authentication

Use the DMS backend's existing `QLEGAL_API_BASE_URL`, `QLEGAL_API_KEY`, and `QLEGAL_WEB_URL`. The current staging API base is `https://stg-qlegal.quanbyit.com/api/v1`; confirm the deployment before calling the new endpoints. All paths below are relative to that API base.

Server-to-server calls require:

```http
X-Api-Key: <NPH partner key with notarization scope>
Content-Type: application/json
```

`Authorization: Bearer <NPH partner key>` is also supported. Keep the key on the DMS backend. The existing scope name is reused for partner authentication; the new per-user connection still grants no notarization capability.

Do not send `X-Qlegal-User-Token` on these phase-one operations. The partner key authorizes connection management for that partner. Store the returned user token encrypted, but it cannot be used with document, wallet, signing, or other delegated endpoints. Those requests return 403.

`QLEGAL_CLIENT_ID` and `QLEGAL_OAUTH_REDIRECT_URI` remain useful for the older redirect flow, but this flow does not use a callback or redirect URI. NPH returns the consent URL. `NOTARIOPH_APP_URL` controls its origin, falling back to `PUBLIC_APP_URL`; configure it to the intended web deployment for the same database/environment as the API.

NPH requires a valid existing `DATA_ENCRYPTION_KEY` (32-byte raw, hex, or base64 material supported by its envelope-encryption helper). It protects short-code digests and temporary credential recovery. Shared Redis rate limiting must be configured for a multi-instance deployment. No new `DMS_*` settings are required. Do not enable signup provisioning as a linking workaround.

## 1. Request a connection from DMS

Before calling NPH, DMS must require an authenticated Superadmin with `integrations:notario:manage`. Resolve the selected DMS user and organization from authorized server records. Send the selected user's UID, not automatically the Superadmin's UID. Actor identity is an audit assertion from DMS; NPH authenticates the partner, not the DMS human session.

```http
POST /partner/link-requests
```

```json
{
	"externalOrganizationId": "digiplus-main",
	"externalUserId": "dms-user-123",
	"externalUserName": "DMS User",
	"externalUserEmail": "dms-user@example.com",
	"externalActorId": "dms-superadmin-456",
	"nphEmail": "nph-client@example.com",
	"idempotencyKey": "9b3f9975-0479-4c26-8f4b-0dd91f688d2d"
}
```

All fields are required. External IDs and names are nonempty and at most 200 characters; emails are at most 254 characters. Idempotency keys are UUIDs. The target email is trimmed and lowercased; account IDs are retained once resolved. Emails may differ between systems.

Successful response (JSON body, no wrapping `data` object):

```json
{
	"id": "2dc0b3b4-a4e7-4fe3-a177-78d65c2726d9",
	"status": "pending",
	"consentUrl": "https://stg-qlegal.quanbyit.com/connect/dms/2dc0b3b4-a4e7-4fe3-a177-78d65c2726d9",
	"expiresAt": "2026-11-13T07:00:00.000Z",
	"connectionId": null
}
```

Save the request ID and reuse the same idempotency key and payload after a timeout. Changed input with the same key returns `LINK_IDEMPOTENCY_CONFLICT`. A new request requires a new key.

Requests expire 24 hours after creation. Unknown, inactive, or non-client target accounts produce the same pending response; creation never reveals an account match. A request for a nonexistent account cannot later bind to a new registration with that email. DMS should share the returned consent URL with the intended owner; no email is automatically sent.

## 2. Owner approves in NPH

The owner opens `consentUrl`, signs into the existing intended NPH client account, and reviews the registered partner name, DMS organization ID, DMS user's display identity, and the limited permission. The DMS display identity is labelled as partner-supplied.

The NPH UI calls these session-authenticated routes; DMS must not impersonate these calls:

| Method | Path                                          | Purpose                                       |
| ------ | --------------------------------------------- | --------------------------------------------- |
| GET    | `/partner-connect/link-requests/{id}`         | Read consent details for the intended account |
| POST   | `/partner-connect/link-requests/{id}/approve` | Approve and display a code                    |
| POST   | `/partner-connect/link-requests/{id}/reject`  | Reject the request                            |
| GET    | `/partner-connect/connections`                | List the owner's active connection records    |
| POST   | `/partner-connect/connections/{id}/revoke`    | Disconnect an exact connection                |

Approval returns `{ "code": "23456789AB", "expiresAt": "..." }`. The code contains 10 unambiguous uppercase letters/digits, expires after 10 minutes or at request expiry (whichever comes first), and is bound to this request. The owner gives it to the DMS Superadmin. The UI hides it on expiry or confirmation. It is not stored in browser persistent storage, URLs, logs, or audit events.

Generating a replacement invalidates the previous code without resetting the failed-attempt budget. Rejection removes the usable code. Only the resolved NPH account ID can approve, even if its email later changes. An unrelated session sees `LINK_UNAVAILABLE`.

## 3. Confirm the code from DMS

```http
POST /partner/link-requests/2dc0b3b4-a4e7-4fe3-a177-78d65c2726d9/confirm
```

```json
{
	"code": "23456789AB",
	"idempotencyKey": "634950cf-f940-40d9-b286-1099c9fe1678"
}
```

Use a new UUID for this confirmation operation and persist it before dispatch. Surrounding code whitespace is trimmed and lowercase is accepted. Do not include the request ID in the body: it is the path parameter.

Successful response:

```json
{
	"connection": {
		"id": "9ac086c7-b9c3-4a6c-a154-3887bd058986",
		"partnerName": "DIGIPLUS DMS",
		"externalOrganizationId": "digiplus-main",
		"externalUserId": "dms-user-123",
		"externalUserName": "DMS User",
		"externalUserEmail": "dms-user@example.com",
		"nphUser": {
			"id": "nph-user-id",
			"name": "NPH Client",
			"email": "nph-client@example.com"
		},
		"status": "connected",
		"linkedAt": "2026-11-12T07:03:00.000Z",
		"revokedAt": null,
		"capabilities": ["connection:read"]
	},
	"userToken": "qlu_REDACTED",
	"recoveryExpiresAt": "2026-11-12T07:13:00.000Z"
}
```

DMS must check the returned organization/user IDs against its stored pending request and atomically persist the connection ID, immutable NPH user ID, confirmed display identity, and encrypted credential. Never return `userToken` to a browser or log the response body.

Code consumption, link insertion, and encrypted response storage commit together. Five failed confirmations lock the request; an expired code also counts as a failed attempt when the request is otherwise approved. Further approval cannot reset a locked request. Ask the owner to approve a new request instead.

### Lost response recovery

Retry the same request ID, code, and confirmation idempotency key for up to 10 minutes after successful confirmation. NPH returns the same credential, not a replacement. Another idempotency key or code cannot recover it. A revoked/unavailable connection cannot recover a credential.

After the recovery window, NPH returns `LINK_RECOVERY_EXPIRED`. Read the request to obtain its connection ID, explicitly disconnect that connection, and start fresh consent. The cleanup job erases expired encrypted responses and code digests every minute; expiry checks apply even if the job is delayed. Do not use a new confirmation key to try to bypass this process.

## 4. Read status and disconnect

```http
GET /partner/link-requests/{requestId}
GET /partner/connections/{connectionId}
POST /partner/connections/{connectionId}/revoke
```

Request reads return the same safe shape as creation, with status `pending`, `approved`, `confirmed`, `rejected`, `locked`, or `expired`. `connectionId` appears after confirmation. Connection reads return the `connection` object shown above, without a token. States are `connected`, `revoked`, or `unavailable` (for example, a deactivated account or an account no longer eligible as a client). Invalid/revoked partner credentials fail authentication.

Revoke returns `{ "ok": true }` and is idempotent. Refresh connection status on DMS settings load and periodically while displayed. Treat remote authorization failures as unavailable; a local Connected flag is not authorization. No revocation webhook is added in this phase.

Settings → Security in NPH shows the DMS organization, user identity, linked timestamp, status, and Disconnect. Disconnect removes credential authorization and any backing session. Revoked records remain as history. A new connection always requires fresh approval.

## Identity rules and compatibility

- The partner is identified by the existing integration API key record ID. DMS organization/user IDs are namespaced by that partner. Use one stable partner identity for DIGIPLUS and stable organization IDs; do not create a new partner identity per request.
- Within a partner/organization, one DMS user can connect to one NPH client, and one NPH client can connect to one DMS user. Separate organizations can have separate consented connections. Database partial unique indexes enforce this for active links.
- Conflicting active connections return `LINK_CONFLICT` at approval/confirmation. Do not silently replace them. Explicitly disconnect first, then request fresh consent.
- An existing broad legacy partner link must be explicitly disconnected before creating a connection-only link. Conversely, legacy redirect/referral token issuance cannot overwrite an active code-based DMS association. Existing legacy links otherwise retain their behavior.
- Existing phase-one links are excluded from legacy notarization/KYC lists and event fan-out. New document access requires a future explicit capability change and consent design.
- Key rotation must preserve the integration API key row ID and update the credential through a controlled administrative procedure. Creating a new key row creates another partner identity and does not migrate links. Never silently copy links to a new partner.

## Errors and rate limits

oRPC errors use a machine-readable `code` and safe `message`. Parse the HTTP status and code, not message text. Normal request-schema errors use the existing oRPC 400 response. No raw credentials or submitted codes belong in application error logs.

| HTTP | Code                          | DMS handling                                                                                                |
| ---- | ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 400  | `LINK_CODE_INVALID`           | Wrong, expired, replayed, or locked code; allow correction within the attempt budget                        |
| 404  | `LINK_UNAVAILABLE`            | Missing request/connection, wrong partner/owner, unavailable account, or revoked connection during recovery |
| 409  | `LINK_CONFLICT`               | Ask for explicit disconnect/reconnect; preserve the existing link                                           |
| 409  | `LINK_IDEMPOTENCY_CONFLICT`   | Do not reuse a creation key with changed data                                                               |
| 409  | `LINK_RECOVERY_EXPIRED`       | Read connection ID, disconnect, then obtain fresh consent                                                   |
| 401  | Existing authentication error | Check the NPH partner key, scope, expiry, and environment                                                   |
| 403  | `FORBIDDEN`                   | A connection-only token cannot perform delegated notarization operations                                    |
| 429  | `TOO_MANY_REQUESTS`           | Back off; do not create extra requests to evade limits                                                      |
| 503  | `SERVICE_UNAVAILABLE`         | Configuration/rate-limit dependency unavailable; retry later                                                |

Current limits per minute: partner API guard 120 calls; create 20 per partner and source IP, 5 per target-email digest and external user; approval 5 per owner; confirmation 10 per request/partner and 30 per IP; owner request reads 60. Limits are shared through Redis when configured and fail closed on Redis errors. Local development without Redis uses process-local limits and is unsuitable for multi-replica enforcement.

## Migration and rollout

1. Back up the database and pause backend writers, including old replicas. Apply `docs/sql/nph-existing-account-linking.sql` once (the identical versioned migration is `packages/db/src/migrations/20261112160000_nph_existing_account_linking/migration.sql`). Do not apply both as separate rollout steps.
2. Deploy backend and web together. Rebuild `@repo/db` and `@repo/contracts` artifacts before the applications. The migration adds columns/tables and replaces the old unconditional partner/user uniqueness index with a legacy partial index plus DMS-specific indexes. Old code's upsert cannot run during this transition.
3. Confirm the existing encryption key, public consent origin, partner key/scope, and shared Redis configuration. No account seeds or runtime environment changes are included in this patch.
4. Use controlled staging accounts with different emails. Verify correct-owner consent; wrong owner/partner; expired/replayed codes; two simultaneous confirmations; one-to-one conflicts; lost response recovery; role/deactivation checks; and disconnect from either side.
5. Verify legacy redirect consent still works for an unrelated account, and document/KYC webhooks are not sent for connection-only links. Confirm that the DMS UI and encrypted persistence agree with this contract before enabling it for users.

The automated service tests isolate database access; they do not replace staging verification of PostgreSQL locks, migration execution, or both systems together. No live migration or external account operation was performed for this implementation. Do not roll back to old backend code while the partial legacy index is installed; use a forward fix or a reviewed database rollback that handles any new connections.

Audit evidence is stored in `integration_link_events` for requests, approval, rejection, confirmation failures, successful connection, and revocation. Events contain actor/request/connection/partner IDs rather than codes, tokens, or response bodies. Operational review should watch repeated confirmation failures, conflicts, recovery expiry, and cleanup-job failures.
