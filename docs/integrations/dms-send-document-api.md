# Quanby Legal Partner API: DMS Document Notarization

Version 1.0

This API lets a Document Management System (DMS) send a document to Quanby Legal (QLegal) for notarization and receive the notarized PDF back, so the DMS can store it as a new version of the original record.

## Flow

```
1. DMS user clicks "Notarize" on a document
2. DMS server  → POST /partner/documents (file + dmsDocumentId)    → QLegal returns handoffUrl
3. DMS         → redirects the user's browser to handoffUrl
4. User        → logs in / registers on QLegal, reviews, clicks "Submit for notarization"
5. Notary      → quotes, schedules, and notarizes the document on QLegal
6. QLegal      → POST {DMS return URL} with the notarized PDF + dmsDocumentId
                 (or the DMS pulls it: GET /partner/documents/{id}/notarized-file)
7. DMS         → saves the notarized PDF as a new version of dmsDocumentId
```

---

## Environments

| Environment | Base URL                                  |
| ----------- | ----------------------------------------- |
| Staging     | `https://stg-qlegal.quanbyit.com/api/v1` |
| Production  | `https://quanbylegal.com/api/v1`          |

## Authentication

Every request must include your partner API key:

```
X-Api-Key: qleg_live_xxxxxxxxxxxxxxxx
```

- Keys are issued by Quanby Legal, one per environment.
- Call the API from your **server only**. Never expose the key in a browser or mobile app.
- A missing, revoked, or expired key returns `401`. A key without the `notarization` permission returns `403`.

## Error format

All errors use this JSON shape:

```json
{
	"success": false,
	"error": {
		"code": "BadRequestException",
		"message": "`dmsDocumentId` is required"
	},
	"timestamp": "2026-09-30T05:46:06.812Z"
}
```

---

## 1. Send a document

Upload a document and get a link that sends the user to QLegal.

```
POST /partner/documents
Content-Type: multipart/form-data
```

### Request fields

| Field           | Type   | Required | Rules                          | Description                                                               |
| --------------- | ------ | -------- | ------------------------------ | ------------------------------------------------------------------------- |
| `file`          | file   | yes      | Max 15 MB. PDF recommended.    | The document to notarize.                                                 |
| `dmsDocumentId` | string | yes      | Max 200 characters             | Your ID for the original document. Returned with the notarized file.      |
| `title`         | string | no       | Max 255 characters             | Title shown to the user and notary. Defaults to the file name.           |
| `note`          | string | no       | Max 2000 characters            | Instructions or context for the notary.                                   |
| `sessionMode`   | string | no       | `remote` \| `in_person`        | Preferred notarization mode. Default `remote`. The user can change it.   |

### Example

```bash
curl -X POST "https://stg-qlegal.quanbyit.com/api/v1/partner/documents" \
  -H "X-Api-Key: qleg_live_xxxxxxxxxxxxxxxx" \
  -F "file=@contract-of-lease.pdf" \
  -F "dmsDocumentId=DOC-12345" \
  -F "title=Contract of Lease" \
  -F "note=Two signers: lessor and lessee" \
  -F "sessionMode=remote"
```

### Response `201 Created`

```json
{
	"id": "0d91c08c-5b0c-4a7e-9d3f-2b1e6f7a8c90",
	"dmsDocumentId": "DOC-12345",
	"title": "Contract of Lease",
	"fileName": "contract-of-lease.pdf",
	"status": "awaiting_user",
	"reviewStatus": null,
	"handoffUrl": "https://stg-qlegal.quanbyit.com/partner-handoff/qlh_xxxxxxxx",
	"expiresAt": "2026-10-07T05:00:00.000Z",
	"notarizedAt": null,
	"returnStatus": "not_ready",
	"returnedAt": null,
	"createdAt": "2026-09-30T05:00:00.000Z"
}
```

- Store `id`. You need it to check status and download the notarized file.
- `handoffUrl` is returned **only in this response**. Redirect the user to it right away.

### Rules

- The link is valid for **7 days** and can be claimed by **one** QLegal user.
- Sending the same `dmsDocumentId` again creates a new link and cancels any older link that nobody has opened yet.

### Errors

| Status | When                                                                  |
| ------ | --------------------------------------------------------------------- |
| `400`  | `file` or `dmsDocumentId` missing, a field too long, bad `sessionMode` |
| `401`  | Missing or invalid API key                                            |
| `403`  | API key lacks the `notarization` permission                           |
| `413`  | File larger than 15 MB                                                |

---

## 2. Redirect the user

Send the user's browser to `handoffUrl`:

```
HTTP/1.1 302 Found
Location: https://stg-qlegal.quanbyit.com/partner-handoff/qlh_xxxxxxxx
```

On QLegal the user:

1. Logs in or creates an account (and completes identity verification if required).
2. Sees the document, confirms remote or in-person notarization.
3. Clicks **Submit for notarization**. The document moves into their QLegal account and the notary takes it from there.

---

## 3. Get the document status

```
GET /partner/documents/{id}
```

### Example

```bash
curl "https://stg-qlegal.quanbyit.com/api/v1/partner/documents/0d91c08c-5b0c-4a7e-9d3f-2b1e6f7a8c90" \
  -H "X-Api-Key: qleg_live_xxxxxxxxxxxxxxxx"
```

### Response `200 OK`

Same shape as the create response. `handoffUrl` is always `null` here.

```json
{
	"id": "0d91c08c-5b0c-4a7e-9d3f-2b1e6f7a8c90",
	"dmsDocumentId": "DOC-12345",
	"title": "Contract of Lease",
	"fileName": "contract-of-lease.pdf",
	"status": "notarized",
	"reviewStatus": "approved",
	"handoffUrl": null,
	"expiresAt": "2026-10-07T05:00:00.000Z",
	"notarizedAt": "2026-10-01T09:30:00.000Z",
	"returnStatus": "succeeded",
	"returnedAt": "2026-10-01T09:30:05.000Z",
	"createdAt": "2026-09-30T05:00:00.000Z"
}
```

### `status` values

| Value           | Meaning                                                   |
| --------------- | --------------------------------------------------------- |
| `awaiting_user` | Link sent; the user has not submitted it yet.             |
| `in_progress`   | The user submitted it; notarization is in progress.       |
| `notarized`     | The notarized PDF is ready.                               |
| `expired`       | The link expired before the user submitted it.            |

### `returnStatus` values

| Value            | Meaning                                                            |
| ---------------- | ------------------------------------------------------------------ |
| `not_ready`      | Not notarized yet.                                                 |
| `pending`        | Notarized; delivery to your return URL is queued or being retried. |
| `succeeded`      | Delivered to your return URL.                                      |
| `failed`         | Delivery failed after 10 attempts. Use the download endpoint.      |
| `not_configured` | No return URL is set for your key. Use the download endpoint.      |

`reviewStatus` is QLegal's internal request status (for example `open`, `pending`, `quote_sent`, `approved`). It is informational only.

### Errors

| Status | When                                         |
| ------ | -------------------------------------------- |
| `401`  | Missing or invalid API key                   |
| `404`  | No document with this `id` for your API key  |

---

## 4. Download the notarized PDF

```
GET /partner/documents/{id}/notarized-file
```

Available when `status` is `notarized`. Returns the PDF bytes (`Content-Type: application/pdf`).

```bash
curl -o contract-of-lease-notarized.pdf \
  "https://stg-qlegal.quanbyit.com/api/v1/partner/documents/0d91c08c-5b0c-4a7e-9d3f-2b1e6f7a8c90/notarized-file" \
  -H "X-Api-Key: qleg_live_xxxxxxxxxxxxxxxx"
```

| Status | When                                                   |
| ------ | ------------------------------------------------------ |
| `200`  | PDF returned                                           |
| `401`  | Missing or invalid API key                             |
| `404`  | Unknown `id`, or the notarized document is not ready   |

---

## 5. Return of the notarized PDF (QLegal → DMS)

When a document is notarized, QLegal pushes the PDF to the DMS automatically. **The DMS implements this endpoint.**

```
POST {DMS return URL}
Content-Type: multipart/form-data
Authorization: Bearer <DMS API key>
X-Api-Key: <DMS API key>
User-Agent: QLegal-DocumentReturn/1.0
```

### Fields sent

| Field              | Type   | Description                                             |
| ------------------ | ------ | ------------------------------------------------------- |
| `file`             | file   | The notarized PDF (`<title>-notarized.pdf`)             |
| `dmsDocumentId`    | string | Your original document ID from step 1                   |
| `qlegalDocumentId` | string | QLegal `id` from step 1                                 |
| `title`            | string | Document title                                          |
| `originalFileName` | string | File name of the document you sent                      |
| `notarizedAt`      | string | ISO 8601 timestamp of notarization                      |

### Return URL

- Set per API key by Quanby Legal. It can contain `{dmsDocumentId}`, which is replaced with the URL-encoded document ID. Example: `https://orix-metro.quanbyit.com/api/v1/documents/{dmsDocumentId}/versions`
- The DMS API key is sent in both `Authorization: Bearer` and `X-Api-Key`. Check whichever one your API uses.

### Expected response

- Any `2xx` status means success.
- Any other status, a timeout (60 seconds), or a connection error is retried with increasing delays, up to **10 attempts**. After that `returnStatus` becomes `failed` and the file can still be downloaded with endpoint 4.
- Redirects are not followed. Return a `2xx` from the URL itself.
- The same document may be delivered more than once (for example after a timeout). Use `qlegalDocumentId` to avoid creating duplicate versions.

---

## Checklist for the DMS team

**To send documents (available now)**

- [ ] Store the QLegal API key on the DMS server.
- [ ] Call `POST /partner/documents` with `file` and `dmsDocumentId`; save the returned `id`.
- [ ] Redirect the user to `handoffUrl`.
- [ ] Either poll `GET /partner/documents/{id}` and download the file when `status` is `notarized`, or implement the return endpoint below.

**To receive notarized files automatically (send us these)**

1. The return endpoint URL (method `POST`, full path).
2. Confirmation that it accepts the multipart fields in section 5, or your field names so we can map them.
3. Which header your API checks for the key (`Authorization: Bearer` or `X-Api-Key`).
4. The DMS API key for that endpoint, sent privately.
