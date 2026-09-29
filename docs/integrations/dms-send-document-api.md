# Quanby Legal API: Send a Document from the DMS for Notarization

**How it works**

```
DMS user clicks "Notarize"
  → DMS sends the file to Quanby Legal          (step 1)
  → DMS redirects the user to the link we return (step 2)
  → user logs in / registers on Quanby Legal and submits
  → notary notarizes it
  → Quanby Legal sends the notarized PDF back to the DMS (step 3)
  → DMS saves it as a new version of the original
```

**API URL**

- Staging: `https://stg-qlegal.quanbyit.com/api/v1`
- Production: `https://quanbylegal.com/api/v1`

**Header (required on every call)**

```
X-Api-Key: qleg_live_xxxxxxxx
```

Your DMS API key, given by Quanby Legal. Call these endpoints from your **server**. Never put the key in the browser.

---

## 1. Send the document

`POST /partner/documents` (multipart/form-data)

| Field           | Required | Description                                                |
| --------------- | -------- | ---------------------------------------------------------- |
| `file`          | yes      | The document (PDF recommended, max 15 MB)                  |
| `dmsDocumentId` | yes      | Your document ID. We send it back with the notarized file. |
| `title`         | no       | Document title shown to the user (default: file name)      |
| `note`          | no       | Note for the notary                                        |
| `sessionMode`   | no       | `remote` (default) or `in_person`. The user can change it. |

```bash
curl -X POST "https://stg-qlegal.quanbyit.com/api/v1/partner/documents" \
  -H "X-Api-Key: qleg_live_xxxxxxxx" \
  -F "file=@deed.pdf" \
  -F "dmsDocumentId=DOC-12345" \
  -F "title=Deed of Absolute Sale"
```

Response:

```json
{
	"id": "5b0c…",
	"dmsDocumentId": "DOC-12345",
	"title": "Deed of Absolute Sale",
	"status": "awaiting_user",
	"handoffUrl": "https://stg-qlegal.quanbyit.com/partner-handoff/qlh_…",
	"expiresAt": "2026-10-06T08:00:00.000Z"
}
```

Save `id`. `handoffUrl` is returned **only here**, so use it right away.

## 2. Redirect the user

Redirect the user's browser to `handoffUrl`. They log in or register on Quanby Legal, then click **Submit for notarization**. The document goes into their account.

- The link is valid for 7 days and works for one user only.
- Sending the same `dmsDocumentId` again gives a new link and cancels the old unused one.

## 3. Get the notarized file back

When the document is notarized, Quanby Legal sends it to your API automatically:

```
POST {your return URL}        (multipart/form-data)
Authorization: Bearer <your DMS API key>
X-Api-Key: <your DMS API key>

file              the notarized PDF
dmsDocumentId     DOC-12345
qlegalDocumentId  5b0c…
title             Deed of Absolute Sale
originalFileName  deed.pdf
notarizedAt       2026-10-01T09:30:00.000Z
```

- Tell us your return URL. It can include `{dmsDocumentId}`, e.g. `https://dms.example.com/api/v1/documents/{dmsDocumentId}/versions`.
- Reply with any `2xx` status. Anything else is retried, up to 10 times.

**Or pull it yourself:**

```bash
# Status: awaiting_user | in_progress | notarized | expired
curl "https://stg-qlegal.quanbyit.com/api/v1/partner/documents/5b0c…" \
  -H "X-Api-Key: qleg_live_xxxxxxxx"

# Download the notarized PDF (when status is "notarized")
curl -o deed-notarized.pdf \
  "https://stg-qlegal.quanbyit.com/api/v1/partner/documents/5b0c…/notarized-file" \
  -H "X-Api-Key: qleg_live_xxxxxxxx"
```

---

## What we need from the DMS team

1. Your return URL (the endpoint that receives the notarized PDF) and the field names it expects.
2. Your DMS production domain.
3. A DMS API key for Quanby Legal to call that endpoint. Send it privately, not in chat.
