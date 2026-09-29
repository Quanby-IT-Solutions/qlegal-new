# Quanby Legal API: Send a Document for Notarization

Use this API to send a file from the DMS to a user's Quanby Legal (QLegal) account so a notary can notarize it.

---

## How the connection works

```text
 DMS server                                         QLegal API
 ──────────                                         ──────────
 1. Upload file         ── API key + user token ──▶  saves file in the user's account
                        ◀── fileObjectId ─────────
 2. Create request      ── API key + user token ──▶  notarization request created
                        ◀── request id ───────────
 3. Check status        ── API key + user token ──▶  open / pending / quote_sent / approved
```

Every call needs **two credentials**:

| Header | Value | What it identifies | Where it comes from |
|---|---|---|---|
| `X-Api-Key` | `qleg_live_…` | The DMS | Given to you by QLegal (one key for the whole DMS) |
| `X-Qlegal-User-Token` | `qlu_…` | The QLegal user who owns the file | Sent to your server when the user registers or signs in through the DMS link (see below) |

> Call the API **from your server only**. Never put the API key or user tokens in a browser or mobile app.

### Getting the user token

1. Send the user to QLegal from the DMS:
   `https://<qlegal-web-host>/register?partner=<CLIENT_ID>`
   (existing QLegal users: `https://<qlegal-web-host>/login?partner=<CLIENT_ID>`)
2. After they register or sign in, QLegal `POST`s to your endpoint (the URL you gave us):

   ```json
   {
     "event": "user.registered",
     "data": {
       "user": { "userId": "…", "email": "juan@example.com", "name": "Juan Dela Cruz", "identityStatus": "unverified" },
       "userToken": "qlu_…"
     }
   }
   ```

3. Save `userToken` with that user in the DMS. It is sent only once.
4. Reply with HTTP `200`.

   Each call includes an `X-Qlegal-Signature` header. Check it with the webhook secret we give you so no one else can post fake users to your endpoint:
   `v1` must equal `HMAC-SHA256(webhookSecret, "<t>.<raw body>")` in hex.

Before the user can send documents, they must finish ID verification (KYC) on QLegal: `https://<qlegal-web-host>/profile?focus=kyc`.

---

## Base URL

| Environment | Base URL |
|---|---|
| Staging | `https://<staging-api-host>/api/v1` |
| Production | `https://<production-api-host>/api/v1` |

---

## 1. Upload the file

```http
POST /api/v1/files/for-open-upload
X-Api-Key: qleg_live_…
X-Qlegal-User-Token: qlu_…
Content-Type: multipart/form-data
```

| Form field | Required | Notes |
|---|---|---|
| `file` | Yes | PDF, DOCX, or image. Max 50 MB. |

**Response**

```json
{ "fileObjectId": "3f0c2a8e-7b1d-4c2a-9f3e-1a2b3c4d5e6f" }
```

> To send the file to a specific notary instead, use `POST /api/v1/files/for-notary` with the extra form field `notary_id`.

---

## 2. Create the notarization request

```http
POST /api/v1/document-review-requests
X-Api-Key: qleg_live_…
X-Qlegal-User-Token: qlu_…
Content-Type: application/json
```

```json
{
  "title": "Deed of Absolute Sale",
  "sessionMode": "remote",
  "note": "Two sellers, one buyer.",
  "documents": [
    { "fileObjectId": "3f0c2a8e-7b1d-4c2a-9f3e-1a2b3c4d5e6f", "displayName": "Deed of Absolute Sale" }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `title` | Yes | Shown to the notary |
| `sessionMode` | No | `remote` = video notarization (default), `in_person` = in-person |
| `note` | No | Message to the notary |
| `documents` | Yes | One or more `fileObjectId` values from step 1 (15 MB total by default) |
| `enpId` | No | Notary's ID, if you used `for-notary` in step 1 |

**Response (short)**

```json
{ "id": "a1b2c3d4-…", "status": "open", "title": "Deed of Absolute Sale" }
```

The document is now in the user's QLegal account, waiting for a notary.

---

## 3. Check the status

```http
GET /api/v1/document-review-requests/{id}
X-Api-Key: qleg_live_…
X-Qlegal-User-Token: qlu_…
```

| `status` | Meaning |
|---|---|
| `open` | Waiting for a notary |
| `pending` | A notary accepted it |
| `quote_sent` | The notary sent the price |
| `approved` | Paid; notarization in progress |
| `cancelled` | Cancelled |

---

## Full example (curl)

```bash
API="https://<qlegal-api-host>/api/v1"
API_KEY="qleg_live_…"
USER_TOKEN="qlu_…"

# 1. Upload
curl -X POST "$API/files/for-open-upload" \
  -H "X-Api-Key: $API_KEY" \
  -H "X-Qlegal-User-Token: $USER_TOKEN" \
  -F "file=@./deed.pdf"
# → {"fileObjectId":"3f0c2a8e-…"}

# 2. Create request
curl -X POST "$API/document-review-requests" \
  -H "X-Api-Key: $API_KEY" \
  -H "X-Qlegal-User-Token: $USER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Deed of Absolute Sale","sessionMode":"remote","documents":[{"fileObjectId":"3f0c2a8e-…"}]}'
# → {"id":"a1b2c3d4-…","status":"open",…}

# 3. Check status
curl "$API/document-review-requests/a1b2c3d4-…" \
  -H "X-Api-Key: $API_KEY" \
  -H "X-Qlegal-User-Token: $USER_TOKEN"
```

---

## Errors

| HTTP | Meaning | What to do |
|---|---|---|
| 400 | Invalid input | Read `message` in the response |
| 401 | Wrong API key, or the user token is invalid or revoked | Check the key; ask the user to sign in again via `/login?partner=<CLIENT_ID>` |
| 403 | The user hasn't finished ID verification (KYC) | Send the user to `/profile?focus=kyc` |
| 413 | File too large | Max 50 MB per file, 15 MB total per request |
| 429 | Too many requests | Wait and retry |

```json
{ "status": 403, "message": "Complete identity verification on your Profile before booking an appointment." }
```

---

## What QLegal gives you / what we need from you

| QLegal gives you | You give QLegal |
|---|---|
| API key (`qleg_live_…`) | Your endpoint URL for receiving the user token |
| Client ID (for the `?partner=` link) | |
| Webhook secret (`whsec_…`) | |
| Base URLs (staging / production) | |
