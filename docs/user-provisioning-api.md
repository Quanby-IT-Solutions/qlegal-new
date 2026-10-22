# External user creation API

QLegal can create DMS accounts with its unique `qlegalUserId`, an email, and either a password or a fresh Google ID token.
The account receives the **User** role and can immediately sign in through the normal
DMS login page using those credentials. This is account provisioning, not single sign-on
or ongoing password synchronization.

## Endpoint and headers

```http
POST /api/v1/integrations/users
Authorization: Bearer YOUR_DMS_API_KEY
Content-Type: application/json
```

Use the DMS API origin (currently `https://orix-metro.quanbyit.com`; locally
`http://localhost:3000`). Use HTTPS in production. Make the request from the source
system's backend; keep the bearer key in its server-side secret configuration. No DMS browser session or cookie
is needed for this endpoint. A user session token is not an integration API key.

## Environment and URL setup

Keep the existing database, authentication secret, storage, and deployment-security
settings. The examples below cover URLs and the integration credential, not a complete
fresh deployment. The integration key is stored as a hash in the DMS database; do not
replace `BETTER_AUTH_SECRET` with this key or add a shared bearer secret to DMS's `.env`.

### Local development on one machine

In `apps/web/.env`:

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3001
NEXT_PUBLIC_API_BASE_URL=http://localhost:3000/api
NEXT_PUBLIC_API_VERSION=v1
```

In `apps/backend/.env`, retain the existing credentials and set the URL-related values:

```dotenv
PORT=3000
ALLOWED_HOSTS=localhost:3000,localhost:3001,127.0.0.1:3000,127.0.0.1:3001
CORS_ORIGINS=http://localhost:3001,http://localhost:3000
BETTER_AUTH_BASE_URL=http://localhost:3000/api/v1
BETTER_AUTH_TRUSTED_ORIGINS=http://localhost:3001,http://localhost:3000
```

In **QLegal's backend** configuration, use these proposed integration variables:

```dotenv
DMS_API_BASE_URL=http://localhost:3000/api/v1
DMS_API_KEY=REPLACE_WITH_RAW_KEY_FROM_DMS_INTEGRATIONS
```

Set `DMS_API_KEY` to the raw `rmis_live_...` secret, without the `Bearer ` prefix.
QLegal's implementation must read these variables, append `/integrations/users` to
`DMS_API_BASE_URL`, and set `Authorization: Bearer <DMS_API_KEY>`. These variable names
are a convention for the QLegal implementation; adding them alone does not install
the integration or change QLegal's signup flow. Never prefix the key with `NEXT_PUBLIC_`.

`localhost` refers to the machine or container making the request. If QLegal runs on
another server, use a DMS address reachable from that server. In Docker, use the
appropriate service address or published gateway for the actual network topology.

### Deployment behind one public DMS domain

The current public DMS website is `https://orix-metro.quanbyit.com`. The reverse
proxy must route `/api/*` to the DMS backend. Configure these values for this deployment:

In **QLegal's backend** environment (or the other system creating users):

```dotenv
DMS_API_BASE_URL=https://orix-metro.quanbyit.com/api/v1
DMS_API_KEY=rmis_live_REPLACE_WITH_YOUR_FULL_RAW_KEY
```

Use the complete raw key issued by **DMS → Integrations**, with no spaces around
`=` and no `Bearer ` prefix. `rmis_live_****` is a masked example and will not
authenticate. Store the real key only in server-side secret configuration; never
commit it or expose it to browser code. The key must have the `users:manage` scope.

| Location       | Variable                      | Example value                                    |
| -------------- | ----------------------------- | ------------------------------------------------ |
| DMS web        | `NEXT_PUBLIC_APP_URL`         | `https://orix-metro.quanbyit.com`                |
| DMS web        | `NEXT_PUBLIC_API_BASE_URL`    | `https://orix-metro.quanbyit.com/api`            |
| DMS web        | `NEXT_PUBLIC_API_VERSION`     | `v1`                                             |
| DMS backend    | `ALLOWED_HOSTS`               | `orix-metro.quanbyit.com`                        |
| DMS backend    | `CORS_ORIGINS`                | `https://orix-metro.quanbyit.com`                |
| DMS backend    | `BETTER_AUTH_BASE_URL`        | `https://orix-metro.quanbyit.com/api/v1`         |
| DMS backend    | `BETTER_AUTH_TRUSTED_ORIGINS` | `https://orix-metro.quanbyit.com`                |
| QLegal backend | `DMS_API_BASE_URL`            | `https://orix-metro.quanbyit.com/api/v1`         |
| QLegal backend | `DMS_API_KEY`                 | The raw secret generated in this DMS environment |

The final request URL is `https://orix-metro.quanbyit.com/api/v1/integrations/users`.
`ALLOWED_HOSTS` takes hostnames with an optional port, without a scheme or path.
Trusted origins and CORS origins take the scheme and host, without `/api` or other paths.
The web API base ends in `/api`; the QLegal integration base above includes `/api/v1`.
Do not append the API version twice.

If the backend uses a separate public hostname, use that hostname for the API base
URLs and `BETTER_AUTH_BASE_URL`; allow that API hostname in `ALLOWED_HOSTS` and retain
the DMS website origin in CORS and trusted origins. When using this repository's Docker
Compose setup, the public `NEXT_PUBLIC_*` build values come from the root `.env`.
`INTERNAL_API_BASE_URL` is an optional existing web-server routing override, not a
QLegal setting; if configured, it must still point to the intended DMS backend.

QLegal does not need to send its website URL, browser cookies, or an `Origin` header.
Make the request directly from its backend. Its website origin does not need to be
added to DMS's browser trusted-origin list for this integration. Use the deployed API
gateway so existing production edge controls apply; `NODE_ENV=production` also requires
the database, edge, storage, backup, and OCR settings documented in
`apps/backend/.env.example` and `docs/DEPLOYMENT_SECURITY.md`.

Restart the backend after environment changes. Rebuild/redeploy the web app when its
public URL values change, and reload QLegal's backend configuration after setting its
API URL and secret. Generate a separate key in each DMS environment you connect to.

## Create the bearer key

1. Sign in to DMS as a Superadmin or an administrator with all of
   `integrations:manage`, `users:manage`, and `users:manage-global`.
   `integrations:*` also satisfies `integrations:manage`.
2. Open **Integrations**. Enter a key name such as `QLegal user provisioning` and
   an owner such as `QLegal`. Select the `users:manage` scope and optionally a future
   expiration date.
3. Select **Create API key**, then **Copy Bearer**. The full secret is shown only
   once; DMS stores its SHA-256 hash. Store the copied value securely in QLegal.
4. To rotate a key, create a replacement, update QLegal, then revoke the old key.

Administrators can also use the session-authenticated key-management endpoints:
`GET /api/v1/integrations/api-keys`, `POST /api/v1/integrations/api-keys`, and
`DELETE /api/v1/integrations/api-keys/{id}`. Key creation accepts:

```json
{
	"name": "QLegal user provisioning",
	"owner": "QLegal",
	"scopes": ["users:manage"],
	"expiresAt": null
}
```

`name` and `owner` are required, trimmed, and limited to 120 characters each.
`expiresAt` is optional: use a future ISO 8601 UTC timestamp or `null` for no expiry.
The creation response is `{ "key": { "...": "key metadata" }, "secret": "rmis_live_..." }`.
The `secret` value goes after `Bearer ` in the Authorization header.

Integration keys also support the resource actions listed below through dedicated
`/api/v1/integrations/*` routes. Select only the actions the connected system needs.
Key management and normal browser routes still require a DMS session. Existing keys
do not gain newly available scopes automatically; create a replacement key when needed.

Creating any key requires `integrations:manage`. Each resource scope also requires
the creator's corresponding DMS permission. Provisioning additionally requires
`users:manage-global`. QLegal callbacks require `integrations:manage`. Superadmin
satisfies these permission checks. Unavailable choices are disabled in the UI.
Revoked, expired, disabled-owner, and insufficiently scoped keys are rejected. The
creator's current permissions and division boundaries are checked on every call;
a scope does not grant access to another division or bypass record lifecycle rules.

### Available scopes and routes

All paths below start with `/api/v1/integrations`. Supply the same bearer header.

| Scope                    | Supported actions                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `users:manage`           | `POST /users` (new accounts only)                                                  |
| `records:read`           | `GET /records`, `GET /records/{id}`, routing choices                               |
| `records:create`         | `POST /records`                                                                    |
| `records:edit`           | `PUT /records/{id}`                                                                |
| `records:delete`         | `DELETE /records/{id}` (soft deletion, subject to lifecycle rules)                 |
| `divisions:read`         | `GET /divisions`                                                                   |
| `divisions:create`       | `POST /divisions`                                                                  |
| `divisions:edit`         | `PATCH /divisions/{id}`                                                            |
| `divisions:delete`       | `DELETE /divisions/{id}`                                                           |
| `scanning:read`          | `GET /scanned-documents/{uid}/intake`, `GET /scanned-documents/{uid}/intake/pdf`   |
| `scanning:upload`        | `POST /scanned-documents/upload`, `DELETE /scanned-documents/{uid}/intake`         |
| `workflows:read`         | `GET /workflows`                                                                   |
| `workflows:create`       | `POST /workflows`                                                                  |
| `workflows:edit`         | `PATCH /workflows/{id}`                                                            |
| `workflows:delete`       | `DELETE /workflows/{id}`                                                           |
| `audit:read`             | `GET /audit-trails`, `GET /audit-trails/records/{recordId}`                        |
| `notarizations:callback` | `POST /qlegal/notarizations/{requestId}/events`, using a QLegal-bound callback key |

`GET /scanned-documents/{uid}/original` requires **both** `scanning:read` and
`records:read`. Scanning uses the existing upload validation, storage limits, and
ownership checks. Upload is multipart form data with a `file` part, not JSON.
Approval, signing, permanent deletion, and other unlisted actions are not exposed
through these resource keys. Record creation runs as the key creator; it does not
impersonate a user by email or `qlegalUserId`.

### Example: create a division

Create a key with `divisions:create`, plus `divisions:read` if the caller needs to
retrieve division IDs. Division codes must be unique.

```sh
curl --request POST "$DMS_API_BASE_URL/integrations/divisions" \
  --header "Authorization: Bearer $DMS_API_KEY" \
  --header "Content-Type: application/json" \
  --data '{"name":"Legal Department","code":"LEGAL","status":"active"}'
```

### Example: create a record

Use `records:create`. `classification` is required; other record fields follow the
shared `CreateRecordSchema`. The existing service validates classification,
retention, routing, and division rules. A minimal metadata request is:

```sh
curl --request POST "$DMS_API_BASE_URL/integrations/records" \
  --header "Authorization: Bearer $DMS_API_KEY" \
  --header "Content-Type: application/json" \
  --data '{"title":"QLegal agreement","classification":"YOUR_CONFIGURED_CLASSIFICATION","copyType":"Hard Copy"}'
```

For a soft copy, first upload its PDF to `/integrations/scanned-documents/upload`
with a key containing `scanning:upload`, then include the returned document UID as
`scannedDocumentUid` when creating the record. Use the same key creator for both
requests. See the shared schemas and protected API docs for resource request fields.

For DMS users sending a record for notarization, see
[DMS ↔ QLegal notarization](qlegal-notarization-integration.md). That flow uses the
logged-in user's verified QLegal mapping and separate outbound QLegal credentials.

## User fields

| Field          | Required | Type           | Requirements / default                                                                                                                                                              |
| -------------- | -------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `qlegalUserId` | Yes      | string         | QLegal's stable user ID; trimmed, 1–128 characters, begins with a letter or digit and contains only letters, digits, `.`, `_`, `:`, `@`, or `-`. Must not already be mapped in DMS. |
| `email`        | Yes      | string         | A valid email address; surrounding whitespace is removed and the address is lowercased. Must not already belong to a DMS account.                                                   |
| `password`     | Password flow only | string         | 8–128 characters. Send the user's original password over HTTPS, not the QLegal password hash. DMS hashes it using Better Auth. Do not trim or alter it.                             |
| `name`         | No       | string         | If supplied, 1–120 characters after trimming. Defaults to the normalized email address.                                                                                             |
| `divisionId`   | No       | string or null | An existing, active **DMS division ID**, not its name or a QLegal department ID. Defaults to `null`.                                                                                |

Google provisioning additionally accepts `authProvider: "google"` and `googleIdToken` instead of `password`, as shown below.

No other fields are accepted. Do not send `role`, `roleNames`, `emailVerified`, a DMS `id`,
account status, or permissions. DMS always assigns **User**; clients cannot select a role.
Password accounts start with email verification false. Google accounts are verified through the signed Google token. No login session is created during provisioning.

An account without a division can sign in. An administrator must assign its division
before it can use features requiring division-scoped record access. To grant appropriate
access immediately, map the source department to a DMS division and include `divisionId`.
Do not map an unknown department to an arbitrary division.

### Minimum request

```json
{
	"qlegalUserId": "qlegal-user-123",
	"email": "person@example.com",
	"password": "Example-only-password-42!"
}
```

### Request with optional fields

```json
{
	"qlegalUserId": "qlegal-user-123",
	"email": "person@example.com",
	"password": "Example-only-password-42!",
	"name": "Juan Dela Cruz",
	"divisionId": "YOUR_EXISTING_DMS_DIVISION_ID"
}
```

### curl example

```sh
curl --request POST "$DMS_API_BASE_URL/integrations/users" \
  --header "Authorization: Bearer $DMS_API_KEY" \
  --header "Content-Type: application/json" \
  --data '{"qlegalUserId":"qlegal-user-123","email":"person@example.com","password":"Example-only-password-42!","name":"Juan Dela Cruz"}'
```

The passwords above are examples only. In the source application, send the password
the user entered during account creation. Never include passwords or bearer keys in
logs. Existing password hashes cannot be converted back into login passwords.

## Successful response

HTTP **201 Created**:

```json
{
	"id": "generated-dms-user-id",
	"qlegalUserId": "qlegal-user-123",
	"name": "Juan Dela Cruz",
	"email": "person@example.com",
	"divisionId": null,
	"role": "User"
}
```

Save `id` as the source system's DMS user reference. The response never contains the
password, its hash, the bearer secret, or a login session. The account, credential,
role assignment, unique QLegal mapping, audit entry, and successful key-usage record
commit atomically. DMS generates its own ID; it does not reuse QLegal's primary key.

## Errors and retries

| HTTP status | Meaning                                                                                                                            | Source system action                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `400`       | Invalid or missing fields, unknown fields, invalid JSON, or an inactive/unknown division.                                          | Correct the request.                                                              |
| `401`       | Missing/malformed/invalid bearer key, expired/revoked key, or disabled/missing key owner.                                          | Check or rotate the integration credential.                                       |
| `403`       | Missing `users:manage` key scope, insufficient current key-owner permissions, or request rejected by deployment security controls. | Check the key scope, owner access, and deployment configuration.                  |
| `409`       | The normalized email or QLegal account mapping already exists, including concurrent duplicate requests.                            | Reconcile the account; do not reset its password, role, or mapping automatically. |
| `429`       | Request rate limit exceeded.                                                                                                       | Respect `Retry-After` and retry with backoff.                                     |
| `503`       | The default User role is missing or a required service is unavailable.                                                             | Have a DMS administrator restore configuration; retry when available.             |
| `500`       | Unexpected server failure.                                                                                                         | Use the response request ID to investigate; retry with backoff.                   |

Errors use the backend's common JSON error envelope with `message`, `code`, and
`requestId`. Deployment middleware may also reject an invalid request host (`400`)
or requests that do not pass through the configured production edge (`403`).

A repeated request never overwrites an existing account. After a timeout, retrying
may return `409` if the first request committed. A `409` does not prove that the
existing account belongs to this source system or uses the submitted password;
resolve that situation through an administrator instead of treating it as creation success.

## QLegal integration sequence

1. Validate the signup fields against both systems' requirements before creating
   the QLegal account, including the DMS password length.
2. Create the QLegal account and obtain its stable ID. From QLegal's backend, call
   this endpoint with that `qlegalUserId` while the original password is available.
3. Record the returned DMS user ID and mark provisioning complete on `201`.
4. If provisioning fails, show or track a pending DMS setup state and reconcile the
   failure. The QLegal and DMS databases are separate; this call is not a distributed
   transaction. Avoid persisting plaintext passwords for background retries.

Later changes to a QLegal password, email, role, or disabled status do not synchronize
automatically. This endpoint creates accounts only. DMS never links existing accounts
by email through provisioning. An administrator can use **Integrations → Link QLegal
account** after verifying the user's external ID. The server checks that the remote
account is active and its email matches, prevents reassignment, and audits the action.

**Breaking change:** requests without `qlegalUserId` now return `400`. Update QLegal's
payload before deploying this requirement. Apply the migration
`20260929120000_qlegal_notarization` with the normal migration account on a database
with a verified migration baseline, and ensure the User role is seeded. The configured
development/staging database has already received the selective setup documented in
[QLegal staging setup](qlegal-staging-setup.md); do not replay its old migrations.
Provisioning needs no outbound QLegal credential and works with `QLEGAL_ENABLED=false`; verified
administrator linking and document transfers require the server-only QLegal settings
in [the notarization setup guide](qlegal-notarization-integration.md). Protected API
docs are available at `/api/v1/docs`.

Run `pnpm integrations:check` to check DMS database and QLegal transfer prerequisites.
Missing QLegal URLs or an outbound key block document transfers, not bearer-based
user provisioning or the other resource endpoints. After changing environment files,
restart the backend before testing requests.

## QLegal registration behavior

QLegal reads these settings from `apps/backend/.env`. When both DMS variables are set, every successful email/password registration starts backend provisioning, including ordinary registrations without a partner link. Restart the backend after changes. Use literal values without Markdown backslashes.

Provisioning runs in the background and records its outcome and returned DMS user ID in `dms_user_provisioning`. DMS failures do not undo QLegal registration. Conflicts require administrator reconciliation; passwords are not saved for later retries. New Google registrations also provision DMS using the fresh ID token captured during the successful OAuth request. The request includes `authProvider: "google"` and `googleIdToken`, and omits `password`. Successful Google sign-ins also recover missing or failed DMS provisioning using the fresh token from that login. Completed provisioning and conflicts are skipped, so returning users do not create duplicate DMS accounts. DMS must deploy the Google provisioning API and configure the same Google OAuth client to verify the token and support Google login. Tokens are never copied into provisioning records or logs. Existing Google users can recover missing provisioning on their next Google login. Later password changes are not synchronized.

### Google provisioning payload

```json
{
  "qlegalUserId": "qlegal-google-user-456",
  "email": "person@example.com",
  "authProvider": "google",
  "googleIdToken": "FRESH_GOOGLE_ID_TOKEN"
}
```

This Google payload follows the updated DMS contract. DMS validates the token signature, audience, expiry, issue time (at most five minutes old), verified email, and email match. QLegal captures the token from Better Auth account creation in the current OAuth request and dispatches only after that request establishes a session for the newly created user. Provisioning retries use only in-memory credentials. A DMS deployment that still accepts password-only payloads will reject Google provisioning; that rejection is recorded for reconciliation.
