# Supreme Court eNotarization — ENF(P) API

QLegal integrates with the **Supreme Court of the Philippines eNotarization API** as an Electronic Notarization Facility Provider (ENF(P)). When a notarial act is synced, the backend checks commission status, creates the registry record, and optionally uploads the notarized PDF.

**External guide:** SC eNotarization ENF(P) API Integration Guide v1.1 (September 2026)

**Base URL (prod):** `https://enotary.judiciary.gov.ph/prod`

**How to test:** [sc-enotarization-enfp-testing.md](./sc-enotarization-enfp-testing.md) (smoke script, Postman, in-app Sync)

---

## Code map

| Piece | Path |
|-------|------|
| HTTP client (Cognito, CS, consolidated, upload) | [`apps/backend/src/services/sc-registry/supreme-court-client.ts`](../../apps/backend/src/services/sc-registry/supreme-court-client.ts) |
| Sync orchestration | [`apps/backend/src/services/sc-registry/sync-notarial-act.ts`](../../apps/backend/src/services/sc-registry/sync-notarial-act.ts) |
| Nest adapter used by registry | [`apps/backend/src/services/sc-registry/sc-registry-adapter.service.ts`](../../apps/backend/src/services/sc-registry/sc-registry-adapter.service.ts) |
| Unit tests | [`apps/backend/src/services/sc-registry/supreme-court-client.spec.ts`](../../apps/backend/src/services/sc-registry/supreme-court-client.spec.ts) |
| Env schema | [`apps/backend/src/config/env.config.ts`](../../apps/backend/src/config/env.config.ts) (`SUPREME_COURT_*`) |
| Postman collection | [`postman/collections/SC-ENOTARIZATION.postman_collection.json`](../../postman/collections/SC-ENOTARIZATION.postman_collection.json) |
| Postman environment | [`postman/collections/SC-ENOTARIZATION.postman_environment.json`](../../postman/collections/SC-ENOTARIZATION.postman_environment.json) |

If any `SUPREME_COURT_*` credential is missing, sync returns **stub** IDs (`NRID-STUB-…` / `NRN-STUB-…`) and does not call SC.

---

## Environment variables

Set in `apps/backend/.env` (and the same keys in staging/production deploy env):

| Variable | Example / notes |
|----------|-----------------|
| `SUPREME_COURT_API_URL` | `https://enotary.judiciary.gov.ph/prod` |
| `SUPREME_COURT_AUTH_URL` | `https://cognito-idp.ap-southeast-1.amazonaws.com/` |
| `SUPREME_COURT_CLIENT_ID` | Cognito app client ID from SC admin (guide prod: `5d71mm5mth3tm6a3udat7o38ol`) |
| `SUPREME_COURT_USERNAME` | ENF(P) account email from SC |
| `SUPREME_COURT_PASSWORD` | Password **after** first-login change (not the temporary password) |
| `SUPREME_COURT_NFN` | Facility number, e.g. `NFN-2026-00001` |

Also required **per ENP** (profile, not env): Notary Public Number (`NPN-…`) and Roll Number (`RN-…`). Sync fails if those are missing.

Restart the backend after changing env.

---

## Authentication

All SC API calls use:

```http
Authorization: Bearer <Cognito IdToken>
```

QLegal obtains the token via Cognito `USER_PASSWORD_AUTH` (`InitiateAuth`), prefers **IdToken**, caches it in-process (~1 hour, refresh 60s early).

Region: `ap-southeast-1`. Auth flow: `USER_PASSWORD_AUTH`.

### Self-service password (browser only)

No API call. Open these in a browser:

| Action | URL |
|--------|-----|
| Login / Change Password | https://sc-enotarization-prod.auth.ap-southeast-1.amazoncognito.com/login?client_id=5d71mm5mth3tm6a3udat7o38ol&response_type=code&scope=openid+email+profile&redirect_uri=https://enotary.judiciary.gov.ph/prod/callback |
| Forgot Password | https://sc-enotarization-prod.auth.ap-southeast-1.amazoncognito.com/forgotPassword?client_id=5d71mm5mth3tm6a3udat7o38ol&response_type=code&scope=openid+email+profile&redirect_uri=https://enotary.judiciary.gov.ph/prod/callback |
| Logout | https://sc-enotarization-prod.auth.ap-southeast-1.amazoncognito.com/logout?client_id=5d71mm5mth3tm6a3udat7o38ol&logout_uri=https://enotary.judiciary.gov.ph/prod/logout |

Password rules: minimum 12 characters; uppercase, lowercase, number, and symbol.

---

## Sync workflow (what QLegal does)

```text
1. Cognito InitiateAuth          → IdToken
2. POST /public-use/cs           → commission must be Active
3. POST /public-use/consolidated → NRID + NRN
4. (optional PDF)
   POST /upload/presign
   PUT  <presigned S3 URL>
   POST /upload/confirm
```

Before any SC call, sync validates:

- **Book and page numbers** are positive integers (no silent default to 1).
- **Addresses are per party.** Each principal and witness is sent with their own `homeStreet`, `barangay`, `cityProvince` from their client profile (Profile → Personal information). Missing parts are sent as empty strings (logged as a warning) instead of blocking sync; the notary's address is never substituted.

A PDF upload failure does **not** roll back the consolidated create. The result is stored on the act (`sc_upload_status`: `uploaded` / `failed` / `missing_pdf`, plus `sc_upload_error` and `sc_uploaded_file_keys`). Pressing **Sync** again on an act with a failed or missing upload re-runs only presign → PUT → confirm against the saved NRN (no duplicate SC record).

HTTP 429 responses are retried with exponential backoff (honours `Retry-After`).

### Endpoints used

| Step | Method | Path |
|------|--------|------|
| Commission | POST | `/public-use/cs` |
| Create record | POST | `/public-use/consolidated` |
| Presign | POST | `/upload/presign` |
| Upload bytes | PUT | S3 presigned URL (no Bearer) |
| Confirm | POST | `/upload/confirm` |

Guide also documents step-by-step `/public-use/metadata` and `/public-use/principal`; QLegal uses **consolidated** only.

---

## Payload conventions (Guide v1.1)

### Dates

ISO 8601 datetime, e.g. `2026-07-23T10:00:00.000Z` (`formatScDate`).

### `notarialActType` / `notarialDocumentType`

| Internal / registry-ish | Sent to SC |
|-------------------------|------------|
| acknowledgment, deed, SPA, GPA, other, … | `acknowledgments` |
| jurat, affidavit | `jurats` |
| oath, affirmation | `oaths and affirmations` |
| copy certification | `copy certifications` |
| signature witnessing | `signature witnessing` |

Mapper: `mapRegistryActTypeToSc`.

### `modeOfNotarization`

| Session mode | Sent to SC |
|--------------|------------|
| `in_person` | `IEN (In-Person Electronic Notarization)` |
| `remote`, `hybrid`, default | `REN (Remote Electronic Notarization)` |

Mapper: `resolveModeOfNotarization`.

---

## Operator checklist

1. Receive ENF(P) username + temporary password + NFN from SC admin.
2. Open Hosted UI **Login / Change Password**; set a permanent password.
3. Put prod URL, Cognito auth URL, client id, username, password, and NFN into `SUPREME_COURT_*`.
4. Confirm ENP profiles have NPN + RN.
5. Restart backend.
6. Optional smoke test via Postman (below).
7. Run a real notarial sync and confirm NRID/NRN are persisted (not `*-STUB-*`).

---

## Postman smoke test

1. Import:
   - `postman/collections/SC-ENOTARIZATION.postman_collection.json`
   - `postman/collections/SC-ENOTARIZATION.postman_environment.json`
2. Set environment: `username`, `password`, `nfn`, `npn`, `rn`.
3. Run **1. Auth → Cognito InitiateAuth** (saves `id_token`).
4. Run **Check Commission Status** → expect `commissionStatus: Active`.
5. Run **Consolidated Create (Recommended)** → saves `nrid` / `nrn`.
6. Upload folder: presign → PUT PDF to S3 → confirm.

Collection folder **0. Self-Service Password** holds the Hosted UI links for password changes.

---

## Errors (common)

| Symptom | Likely cause |
|---------|----------------|
| Stub NRID/NRN in app | `SUPREME_COURT_*` incomplete |
| `401` / Unauthorized | Expired or wrong token; re-run Cognito auth; ensure IdToken |
| `Invalid Notary Public Number or Roll Number` | Bad NPN/RN on ENP profile |
| `Rejected.` on create | Notary or facility not active |
| `File not found in S3` on confirm | PUT failed or wrong `s3Key` / Content-Type mismatch |

SC error bodies often use `{ "detail": "…" }`; the client surfaces `detail` in thrown messages.

---

## Rate limits (from SC guide)

- Global: 100 req/s; burst 50
- WAF per IP: 2,000 / 5 min
- Upload endpoints per IP: 500 / 5 min

`429` → back off and retry.
