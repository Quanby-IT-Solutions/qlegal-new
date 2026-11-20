# QLegal External ENP API — Usage Guide

Machine-to-machine HTTP API for partners and external systems to **list** and **fetch** Electronic Notary Public (ENP) profiles, list enterprise clients who have no ENP profile, and read ENP VAT registration for billing.

| Item | Value |
|------|--------|
| Base path | `{host}/api/v1` |
| Auth | API key (`qleg_live_…`) |
| Scope | `enps:read` for ENP directory routes; `billing:read` for enterprise-client routes and `GET /external/billing/enp-tax-status` |
| Rate limit | 120 requests / 60 seconds per key |
| Content type | `application/json` |

---

## 1. Get credentials

1. A QLegal **admin** or **super_admin** opens **Admin → Integration API keys**.
2. They create a key and share the plaintext value (`qleg_live_…`) with you securely.
3. Store it as a secret in your environment — never commit it to source control.

You will also need the QLegal API host for your environment (staging or production).

---

## 2. Environment variables

Suggested names (any names work; these are conventional):

```bash
# Trailing path must include /api/v1
QLEGAL_API_BASE_URL=https://api.example.com/api/v1

# Plaintext key from QLegal admin
QLEGAL_API_KEY=qleg_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

| Variable | Example | Required |
|----------|---------|----------|
| `QLEGAL_API_BASE_URL` | `https://<host>/api/v1` | Yes |
| `QLEGAL_API_KEY` | `qleg_live_…` | Yes |

Local / staging example:

```bash
QLEGAL_API_BASE_URL=http://localhost:3000/api/v1
QLEGAL_API_KEY=qleg_live_…
```

---

## 3. Authentication

Send the key on **every** request using one of:

```http
Authorization: Bearer qleg_live_…
```

```http
X-Api-Key: qleg_live_…
```

`Authorization: Bearer` is preferred.

Missing, invalid, revoked, or expired keys return **401 Unauthorized**.

---

## 4. Postman (copy-paste)

Both endpoints are **GET**. There is **no request body**. Filters go in the **Params** (query) tab only.

### Shared headers

In Postman → **Headers**:

| Key | Value | Required |
|-----|-------|----------|
| `Authorization` | `Bearer qleg_live_…` | Yes (or use `X-Api-Key` instead) |
| `Accept` | `application/json` | Recommended |
| `Content-Type` | — | **Not needed** (no body) |

Alternative auth header (use this **or** `Authorization`, not both required):

| Key | Value |
|-----|-------|
| `X-Api-Key` | `qleg_live_…` |

### Request A — List ENPs

| Setting | Value |
|---------|--------|
| Method | `GET` |
| URL | `http://localhost:3000/api/v1/external/enps` |

**Params** tab (query — all optional):

| Key | Example value | Notes |
|-----|---------------|--------|
| `page` | `0` | 0-based |
| `limit` | `10` | 1–100 |
| `search` | `juan` | email, name, roll no, NPN, or exact user id |
| `certificateStatus` | `certified` | `none` \| `certified` \| `revoked` |
| `scCommissionStatus` | `active` | see values below |
| `subOrgId` | `suborg_…` | |
| `city` | `Manila` | matches `cityProvince` |
| `includeDeleted` | `false` | `true` / `false` |

**Body** tab: leave empty (none / no body).

Minimal smoke test: method `GET`, URL above, only the `Authorization` header — no params needed.

### Request B — Get one ENP

| Setting | Value |
|---------|--------|
| Method | `GET` |
| URL | `http://localhost:3000/api/v1/external/enps/{{enpUserId}}` |

Replace `{{enpUserId}}` with an `id` from the list response (e.g. `user_abc123`).

| Tab | What to send |
|-----|----------------|
| Headers | Same `Authorization` (or `X-Api-Key`) as above |
| Params | None required |
| Body | None |

### Postman environment variables (optional)

| Variable | Initial value |
|----------|----------------|
| `baseUrl` | `http://localhost:3000/api/v1` |
| `apiKey` | `qleg_live_…` |
| `enpUserId` | (from list response) |

Then set:

- URL: `{{baseUrl}}/external/enps`
- Header: `Authorization` = `Bearer {{apiKey}}`

---

## 5. Endpoints (reference)

### 5.1 List ENPs

```http
GET /api/v1/external/enps
```

**Query parameters** (no body)

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `page` | integer ≥ 0 | `0` | 0-based page index |
| `limit` | integer 1–100 | `20` | Page size |
| `search` | string | — | Matches email, first/last name, roll no, NPN, or exact user id |
| `certificateStatus` | `none` \| `certified` \| `revoked` | — | Filter by certification |
| `scCommissionStatus` | see below | — | Supreme Court commission status |
| `subOrgId` | string | — | Firm / personal sub-organization id |
| `city` | string | — | Case-insensitive match on `cityProvince` |
| `includeDeleted` | boolean | `false` | Include soft-deleted accounts when `true` |

`scCommissionStatus` values: `active`, `inactive`, `cancelled`, `revoked`, `disqualified`, `suspended`, `unknown`.

**Example request**

```bash
curl -sS \
  -H "Authorization: Bearer $QLEGAL_API_KEY" \
  -H "Accept: application/json" \
  "$QLEGAL_API_BASE_URL/external/enps?limit=10&certificateStatus=certified"
```

**Example response**

```json
{
  "items": [
    {
      "id": "user_abc123",
      "email": "enp@example.com",
      "isActive": true,
      "firstName": "Juan",
      "lastName": "Dela Cruz",
      "certificateStatus": "certified",
      "cityProvince": "Manila",
      "subOrgName": "Independent",
      "subOrgKind": "personal",
      "accountRoleBadge": "enp",
      "commissionCertificateStatus": "approved",
      "lawyerVerificationStatus": "approved",
      "accountTier": "enterprise",
      "firmSubOrg": {
        "id": "firm_acme",
        "kind": "firm",
        "enterpriseTag": "company",
        "parentId": "ent_root",
        "status": "active"
      }
    }
  ],
  "total": 1,
  "page": 0,
  "limit": 10
}
```

(`items[]` contains the full profile shape — see [Response fields](#6-response-fields).)

---

### 5.2 Get one ENP

```http
GET /api/v1/external/enps/{id}
```

| Path param | Description |
|------------|-------------|
| `id` | ENP user id (same as `items[].id` from the list) |

**Example request**

```bash
curl -sS \
  -H "Authorization: Bearer $QLEGAL_API_KEY" \
  -H "Accept: application/json" \
  "$QLEGAL_API_BASE_URL/external/enps/user_abc123"
```

**Errors**

| Status | When |
|--------|------|
| `404` | Unknown id, or user is soft-deleted (and not requested via list with `includeDeleted`) |

---

### 5.3 List enterprise clients

Users with **no** `enp_profiles` row. Requires the `billing:read` scope. Soft-deleted users are omitted.

A user is included when any of these is true:

- `client_profiles.firm_sub_org_id` points at a firm org (`relation` `client`)
- `users.platform_role` is `sub_org_admin` and they own a firm org (`relation` `sub_org_admin`)
- `users.account_tier` is `enterprise` (`relation` `tier_only` when neither link above applies)

When more than one applies, firm-client membership wins, then firm admin. `enterpriseOrg` is the org for that relation, or `null` for `tier_only`. `accountRoleBadge` is `client`.

```http
GET /api/v1/external/enterprise-clients
```

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `page` | integer ≥ 0 | `0` | 0-based page index |
| `limit` | integer 1–100 | `20` | Page size |
| `search` | string | — | Matches name, email, or exact user id |

**Example response**

```json
{
  "items": [
    {
      "id": "user_client_1",
      "name": "Maria Santos",
      "email": "maria.santos@example.com",
      "accountRoleBadge": "client",
      "accountTier": "enterprise",
      "platformRole": "none",
      "relation": "client",
      "enterpriseOrg": {
        "id": "firm_acme",
        "name": "Acme Law",
        "kind": "firm",
        "enterpriseTag": "company",
        "parentId": "ent_root",
        "status": "active"
      }
    }
  ],
  "total": 1,
  "page": 0,
  "limit": 20
}
```

### 5.4 Get one enterprise client

```http
GET /api/v1/external/enterprise-clients/{id}
```

Requires the `billing:read` scope.

| Status | When |
|--------|------|
| `404` | Unknown id, soft-deleted, has an ENP profile, or not an enterprise client |

---

### 5.5 List ENP tax status

VAT registration and TIN for billing. Requires the `billing:read` scope. A key with only `enps:read` receives **401**.

Returns the same ENPs as `GET /external/enps` with `includeDeleted` left at its default (`false`): soft-deleted users are omitted, and a profile must still have its user and practice org. `enpId` is that list's `items[].id` (the ENP user id), so billing can join the two feeds. `name` is the display name built from `prefix`, `firstName`, `middleName`, `lastName`, and `suffix`.

`vatRegistrationType` is `enp_profiles.vat_registration_type` (`vat` or `non_vat`, default `non_vat`). `vatRegistered` is true only for `vat`. `vatRate` is `0.12` when VAT-registered and `0` otherwise. `tin` is the stored BIR TIN, or `null`. `updatedAt` is the profile `updated_at` in ISO-8601.

```http
GET /api/v1/external/billing/enp-tax-status
```

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `page` | integer ≥ 0 | `0` | 0-based page index, same as the ENP list |
| `limit` | integer 1–100 | `20` | Page size, same as the ENP list |
| `enpId` | string | — | Only this ENP (`items[].id` from `GET /external/enps`) |
| `vatRegistrationType` | `vat` \| `non_vat` | — | Filter by BIR registration |
| `updatedSince` | ISO-8601 | — | Profiles updated at or after this time |

**Example request**

```bash
curl -sS \
  -H "Authorization: Bearer $QLEGAL_API_KEY" \
  -H "Accept: application/json" \
  "$QLEGAL_API_BASE_URL/external/billing/enp-tax-status?limit=20&vatRegistrationType=vat"
```

**Example response**

```json
{
  "items": [
    {
      "enpId": "user_abc123",
      "userId": "user_abc123",
      "name": "Atty. Juan Dela Cruz",
      "vatRegistrationType": "vat",
      "vatRegistered": true,
      "vatRate": 0.12,
      "tin": "123-456-789-000",
      "updatedAt": "2026-03-01T00:00:00.000Z"
    }
  ],
  "total": 1,
  "page": 0,
  "limit": 20
}
```

A non-VAT ENP uses `"vatRegistrationType": "non_vat"`, `"vatRegistered": false`, `"vatRate": 0`, and `"tin": null` when no TIN is stored.

---

## 6. Code examples

### TypeScript / Node

```ts
const baseUrl = process.env.QLEGAL_API_BASE_URL!
const apiKey = process.env.QLEGAL_API_KEY!

async function qlegalGet(path: string) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  })
  if (!res.ok) {
    throw new Error(`QLegal ${path} → ${res.status}: ${await res.text()}`)
  }
  return res.json()
}

// List
const page = await qlegalGet("/external/enps?limit=20&certificateStatus=certified")

// Get one
const enp = await qlegalGet(`/external/enps/${encodeURIComponent(page.items[0].id)}`)
```

### Python

```python
import os
import requests

BASE = os.environ["QLEGAL_API_BASE_URL"].rstrip("/")
KEY = os.environ["QLEGAL_API_KEY"]
HEADERS = {"Authorization": f"Bearer {KEY}", "Accept": "application/json"}

# List
r = requests.get(f"{BASE}/external/enps", headers=HEADERS, params={"limit": 20})
r.raise_for_status()
data = r.json()

# Get one
enp_id = data["items"][0]["id"]
r = requests.get(f"{BASE}/external/enps/{enp_id}", headers=HEADERS)
r.raise_for_status()
enp = r.json()
```

---

## 7. Response fields

Each ENP object (`IntegrationEnpProfile`) includes:

### Account

| Field | Type | Notes |
|-------|------|--------|
| `id` | string | User id (use with get-by-id) |
| `email` | string | |
| `isActive` | boolean | `false` if soft-deleted |
| `userCreatedAt` | ISO-8601 | |
| `userUpdatedAt` | ISO-8601 | |

### Identity / name

| Field | Type |
|-------|------|
| `prefix`, `firstName`, `middleName`, `lastName`, `suffix` | string / nullable |
| `phoneE164` | string \| null |

### Professional / commission

| Field | Type |
|-------|------|
| `rollNo`, `npnCommissionNo` | string \| null |
| `rollDate`, `commissionValidUntil` | ISO-8601 \| null |
| `scCommissionStatus` | enum \| null |
| `scCommissionStatusSyncedAt` | ISO-8601 \| null |
| `scCommissionStatusAdminOverride` | boolean |
| `ptrNo`, `ptrLocation`, `ibpNo`, `ibpDate`, `mcleNo`, `mclePeriod` | string \| null |
| `ptrDate`, `mcleDate` | ISO-8601 \| null |

### Address

| Field | Type |
|-------|------|
| `notaryAddress`, `homeStreet`, `barangay`, `cityProvince` | string \| null |

### KYC / certificate

| Field | Type |
|-------|------|
| `identityStatus` | `unverified` \| `pending` \| `verified` \| `failed` |
| `identityVerifiedAt`, `identityLastExpiredAt` | ISO-8601 \| null |
| `governmentIdValidUntil` | ISO-8601 \| null |
| `governmentIdType` | string \| null |
| `governmentIdExpiryKind` | `dated` \| `none` \| `unknown` |
| `certificateStatus` | `none` \| `certified` \| `revoked` |
| `certificateId`, `certificateFileObjectId` | string \| null |
| `retakeCount` | number |
| `courseCompletedAt`, `kycSkippedAt` | ISO-8601 \| null |

### Directory / firm

| Field | Type |
|-------|------|
| `directoryBaseFeePhp` | number |
| `directorySpecializations` | string[] |
| `directoryOfferedModes` | string[] |
| `subOrgId`, `subOrgName` | string |
| `subOrgKind` | `personal` \| `firm` |
| `subOrgJoinedAt` | ISO-8601 |
| `onboardingPartnerId` | string \| null |
| `onboardingPartnerLocked` | boolean |
| `tokenPurchaseSupplementAcknowledgedAt` | ISO-8601 \| null |
| `profileCreatedAt`, `profileUpdatedAt` | ISO-8601 |

### Billing classification

Additive fields. Existing fields above are unchanged.

| Field | Type | Notes |
|-------|------|--------|
| `accountRoleBadge` | `client` \| `lawyer` \| `enp` | Same rule as the in-app account badge. `client` here is an ENP-profile row that has not been approved as a lawyer and has not finished the course. `lawyer` is an approved lawyer verification, or a course graduate who is not yet an ENP. `enp` requires a completed course, an approved commission certificate, roll number, NPN, and a commission that is not blocked or expired. |
| `commissionCertificateStatus` | `none` \| `pending` \| `approved` \| `rejected` | Superadmin review of the commission certificate |
| `lawyerVerificationStatus` | `none` \| `pending` \| `approved` \| `rejected` | Superadmin review of lawyer credentials |
| `accountTier` | `normal` \| `enterprise` | Admin-assigned account tier |
| `firmSubOrg` | object \| null | Firm membership. `null` when the account is not in a firm |

`firmSubOrg`, when present:

| Field | Type | Notes |
|-------|------|--------|
| `id` | string | Firm sub-organization id |
| `kind` | `personal` \| `firm` | `firm` for a current firm link. Legacy rows whose practice org is itself a firm also return `firm` |
| `enterpriseTag` | `department` \| `client` \| `partner` \| `company` \| null | Null on firms created before tagging |
| `parentId` | string \| null | Parent enterprise. Null on a root enterprise |
| `status` | `active` \| `suspended` \| `archived` | |

Resolution: use the firm linked on the profile. If that link is empty, use the practice org only when that org's kind is `firm` (legacy rows that still sit on the firm directly).

Accounts with an ENP profile stay on the ENP routes above, including enterprise-tier ENPs. Everyone else that billing should classify is on `GET /external/enterprise-clients`.

### Enterprise client object

Returned by `GET /external/enterprise-clients` and `GET /external/enterprise-clients/{id}`.

| Field | Type | Notes |
|-------|------|--------|
| `id` | string | User id |
| `name` | string | Account name |
| `email` | string | |
| `accountRoleBadge` | `client` | No ENP profile, so the shared badge rule returns `client` |
| `accountTier` | `normal` \| `enterprise` | `normal` is possible for a firm client or firm admin |
| `platformRole` | `none` \| `admin` \| `super_admin` \| `sub_org_admin` \| `secretary` \| `warehouse` \| `accounting` \| `sales` | `users.platform_role` |
| `relation` | `client` \| `sub_org_admin` \| `tier_only` | See [§5.3](#53-list-enterprise-clients) |
| `enterpriseOrg` | object \| null | `null` for `tier_only` |

`enterpriseOrg`, when present: `id`, `name`, `kind` (`personal` \| `firm`), `enterpriseTag` (`department` \| `client` \| `partner` \| `company` \| null), `parentId` (string \| null), `status` (`active` \| `suspended` \| `archived`).

### Not included (security)

These are never returned:

- `clientJoinToken`
- `bookingInviteTokenHash`
- `bookingInviteExpiresAt`

Display whatever subset you need; the API always returns the full profile object.

---

## 8. Errors & limits

| HTTP | Meaning |
|------|---------|
| `401` | Missing / invalid / revoked / expired API key, or missing required scope (`enps:read` on ENP directory routes, `billing:read` on enterprise-client routes and `GET /external/billing/enp-tax-status`) |
| `404` | ENP or enterprise client not found (get-by-id) |
| `429` | Rate limit exceeded (120 / min per key) |
| `503` | Rate limiter unavailable (fail-closed when Redis is required) |

Treat 429 with backoff/retry. Do not share one key across many clients if you expect high volume — ask QLegal for additional keys.

---

## 9. Checklist for integrators

1. Receive `QLEGAL_API_BASE_URL` and `QLEGAL_API_KEY` from QLegal.
2. Put them in your secrets / env (not in git).
3. Call `GET /external/enps` with `Authorization: Bearer …`.
4. Cache list results if appropriate; respect rate limits.
5. Use `id` from list results for `GET /external/enps/{id}`.
6. Call `GET /external/enterprise-clients` with a key that includes the `billing:read` scope for enterprise clients who have no ENP profile.
7. Call `GET /external/billing/enp-tax-status` with that same `billing:read` key for ENP VAT registration and TIN. Join rows on `enpId`, which matches `id` from `GET /external/enps`.

---

## 10. Related

- Interactive OpenAPI (non-production): `{host}/api/v1/docs`
- Admin key management UI: **Admin → Integration API keys** (QLegal operators only)
