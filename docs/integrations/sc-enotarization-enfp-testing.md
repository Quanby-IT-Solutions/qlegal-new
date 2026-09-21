# SC ENF(P) — API testing environment

SC only publishes **prod**: `https://enotary.judiciary.gov.ph/prod`. There is no separate sandbox in the Integration Guide. Treat every live call as production.

## Do I just Sync?

| Goal | What to run |
|------|-------------|
| Prove credentials + commission | Smoke: auth + `/public-use/cs` (safe) |
| Prove full act create | Smoke `--consolidated` **or** app Registry **Sync** |
| Prove PDF upload | App Registry **Sync** on an act that has a notarized PDF |

**App Sync** (`syncNotarialActToSupremeCourt`) is the real end-to-end test: Cognito → `/cs` → `/consolidated` → upload (if PDF).  
Use smoke first so you do not create junk registry rows while debugging auth.

---

## 1. Local env (testing “environment”)

In `apps/backend/.env`:

```env
SUPREME_COURT_API_URL=https://enotary.judiciary.gov.ph/prod
SUPREME_COURT_AUTH_URL=https://cognito-idp.ap-southeast-1.amazonaws.com/
SUPREME_COURT_CLIENT_ID=5d71mm5mth3tm6a3udat7o38ol
SUPREME_COURT_USERNAME=<enfp email>
SUPREME_COURT_PASSWORD=<password after Hosted UI change>
SUPREME_COURT_NFN=<your NFN>

# For smoke commission check (use a real Active ENP)
SC_SMOKE_NPN=NPN-…
SC_SMOKE_RN=RN-…
```

Restart `pnpm dev:backend` after saving.

First-time password: open Cognito Hosted UI Login / Change Password (see [sc-enotarization-enfp.md](./sc-enotarization-enfp.md)).

---

## 2. CLI smoke (recommended first)

From `apps/backend`:

```bash
# Safe: Cognito IdToken + POST /public-use/cs
pnpm sc:smoke

# Creates a real SC notarial row (prod!) — only when ready
pnpm sc:smoke -- --consolidated
```

Script: [`apps/backend/scripts/sc-enfp-smoke.mjs`](../../apps/backend/scripts/sc-enfp-smoke.mjs)

Expect:

- `✓ Cognito auth OK (IdToken, …)`
- `✓ /public-use/cs → { commissionStatus: "Active" }` (or similar Active status)

---

## 3. Postman

Import:

- [`postman/collections/SC-ENOTARIZATION.postman_collection.json`](../../postman/collections/SC-ENOTARIZATION.postman_collection.json)
- [`postman/collections/SC-ENOTARIZATION.postman_environment.json`](../../postman/collections/SC-ENOTARIZATION.postman_environment.json)

Order:

1. **Cognito InitiateAuth**
2. **Check Commission Status**
3. (optional) **Consolidated Create**
4. (optional) Upload: presign → PUT file → confirm

---

## 4. In-app Sync (full E2E including PDF)

1. ENP profile has NPN + RN (same notary you expect Active on `/cs`).
2. Complete a notarization (IEN/REN/QuickSign) so a **registry act** exists with a document/PDF.
3. Open **Notarial Registry** → **Sync** (`ScSyncButton` → `registry.bulkScSync`).
4. Confirm act `scStatus` becomes `synced` and `scExternalRef` looks like `NRID-…|NRN-…` (not `NRID-STUB-…`).

Auto path: after meeting end, `tryScSyncRegistryActAfterInsert` also calls the same sync (when SC env is configured).

---

## Failure cheat sheet

| Result | Meaning |
|--------|---------|
| Stub NRID in UI | `SUPREME_COURT_*` incomplete / backend not restarted |
| Cognito fail | Wrong password / still on temporary password |
| `/cs` 400 Invalid NPN/RN | Wrong `SC_SMOKE_*` or ENP profile credentials |
| Consolidated `Rejected.` | Notary or facility not Active |
| Sync OK, no PDF on SC | Upload failed after create — check backend logs for `SC PDF upload failed` |
