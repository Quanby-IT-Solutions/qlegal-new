# QLegal External ENP API — Usage Guide

Machine-to-machine HTTP API for partners and external systems to **list** and **fetch** Electronic Notary Public (ENP) profiles.

| Item | Value |
|------|--------|
| Base path | `{host}/api/v1` |
| Auth | API key (`qleg_live_…`) |
| Scope | `enps:read` |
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
      "subOrgKind": "personal"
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
| `401` | Missing / invalid / revoked / expired API key, or missing `enps:read` scope |
| `404` | ENP not found (get-by-id) |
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

---

## 10. Related

- Interactive OpenAPI (non-production): `{host}/api/v1/docs`
- Admin key management UI: **Admin → Integration API keys** (QLegal operators only)
