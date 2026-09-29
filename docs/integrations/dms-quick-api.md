# Quanby Legal API for the DMS

This guide covers two things:

1. **QLegal sends you the user** when they register, so you can create their DMS account.
2. **You send a file to that user's QLegal account** so it can be notarized.

---

## What we give you

| Item | Example |
|---|---|
| API base URL | Staging: `https://stg-qlegal.quanbyit.com/api/v1` · Production: `https://quanbylegal.com/api/v1` |
| Web URL | Staging: `https://stg-qlegal.quanbyit.com` · Production: `https://quanbylegal.com` |
| Partner key | `qleg_live_…` (keep it secret, use it only from your server) |
| Client ID | `abc123` |
| Webhook secret | `whsec_…` (used to check that a request really came from QLegal) |

## What we need from you

- **Your endpoint URL** where QLegal sends new users, for example `https://dms.example.com/qlegal/webhook`.

---

## Part 1: Receive the user when they register

### Step 1: Send the user to QLegal

Add a button in the DMS that opens:

```text
https://stg-qlegal.quanbyit.com/register?partner=<CLIENT_ID>
```

If the user already has a QLegal account, use:

```text
https://stg-qlegal.quanbyit.com/login?partner=<CLIENT_ID>
```

### Step 2: QLegal calls your endpoint

When the user finishes registering or signing in, QLegal sends a `POST` to your endpoint:

```http
POST https://dms.example.com/qlegal/webhook
Content-Type: application/json
X-Qlegal-Event: user.registered
X-Qlegal-Signature: t=1759219200,v1=5f2c…
```

```json
{
  "id": "delivery-id",
  "event": "user.registered",
  "createdAt": "2026-09-30T08:00:00.000Z",
  "userId": "qlegal-user-id",
  "data": {
    "user": {
      "userId": "qlegal-user-id",
      "email": "juan@example.com",
      "name": "Juan Dela Cruz",
      "role": "client",
      "identityStatus": "unverified"
    },
    "userToken": "qlu_…"
  }
}
```

Your endpoint should:

1. **Check the signature** (code below).
2. **Create the DMS account** using `data.user` (email, name, QLegal user ID).
3. **Save `data.userToken`** with that account. You need it in Part 2. It is sent only once.
4. **Reply with HTTP 200.** If you don't, QLegal retries for a while.

### Check the signature (Node.js)

```js
const crypto = require("crypto")

function isFromQlegal(rawBody, signatureHeader, webhookSecret) {
  const parts = Object.fromEntries(signatureHeader.split(",").map(p => p.split("=")))
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(parts.t + "." + rawBody)
    .digest("hex")
  return expected === parts.v1
}
```

`rawBody` must be the exact request body text, before any JSON parsing.

### Step 3: KYC updates

The user must finish ID verification (KYC) on QLegal before they can request notarization. Send them to:

```text
https://stg-qlegal.quanbyit.com/profile?focus=kyc
```

When their status changes, QLegal calls your endpoint again with `"event": "user.identity-updated"` and the same `data.user`. The user is ready when `data.user.identityStatus` is `"verified"`.

---

## Part 2: Send a file to the user's QLegal account

Every request uses these two headers:

```http
X-Api-Key: <PARTNER_KEY>
X-Qlegal-User-Token: <userToken saved in Part 1>
```

### Step 1: Upload the file

```http
POST /api/v1/files/for-open-upload
Content-Type: multipart/form-data

file = (the PDF / DOCX / image, up to 50 MB)
```

Response:

```json
{ "fileObjectId": "3f0c2a8e-…" }
```

### Step 2: Create the notarization request

```http
POST /api/v1/document-review-requests
Content-Type: application/json
```

```json
{
  "title": "Deed of Absolute Sale",
  "sessionMode": "remote",
  "documents": [
    { "fileObjectId": "3f0c2a8e-…", "displayName": "Deed of Absolute Sale" }
  ]
}
```

- `sessionMode`: `"remote"` for a video notarization (REN), `"in_person"` for an in-person notarization (IEN).

Response (short version):

```json
{ "id": "request-id", "status": "open", "title": "Deed of Absolute Sale" }
```

The file is now in the user's QLegal account, waiting for a notary.

### Step 3: Check the status

```http
GET /api/v1/document-review-requests/<request-id>
```

| `status` | Meaning |
|---|---|
| `open` | Waiting for a notary to accept |
| `pending` | A notary accepted it |
| `quote_sent` | The notary sent the price |
| `approved` | Paid and accepted; notarization is in progress |
| `cancelled` | Cancelled |

QLegal also calls your endpoint with `"event": "document-review.updated"` whenever the request changes.

### Example (curl)

```bash
# 1. Upload
curl -X POST "$API/files/for-open-upload" \
  -H "X-Api-Key: $PARTNER_KEY" \
  -H "X-Qlegal-User-Token: $USER_TOKEN" \
  -F "file=@./deed.pdf"

# 2. Create request
curl -X POST "$API/document-review-requests" \
  -H "X-Api-Key: $PARTNER_KEY" \
  -H "X-Qlegal-User-Token: $USER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Deed of Absolute Sale","sessionMode":"remote","documents":[{"fileObjectId":"3f0c2a8e-…"}]}'
```

---

## Errors

| HTTP | Meaning | What to do |
|---|---|---|
| 401 | Wrong partner key, or the user token is invalid or revoked | Ask the user to sign in again via `/login?partner=<CLIENT_ID>` |
| 403 | The user hasn't finished KYC, or the route isn't allowed | Send the user to `/profile?focus=kyc` |
| 400 | Invalid input | Read the `message` field |
| 413 | File too large | Max 50 MB per file, 15 MB total per request |
| 429 | Too many requests | Wait and retry |

Error body:

```json
{ "status": 403, "message": "Complete identity verification on your Profile before booking an appointment." }
```

---

The full reference (quotes, payment, signing links, REN/IEN) is in `dms-notarization-api.md`.
