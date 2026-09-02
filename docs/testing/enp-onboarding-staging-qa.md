# ENP Onboarding (Sub-Org Consolidation) — Staging QA Guide

**Audience:** CTO / release approvers  
**Environment:** Live staging (`https://stg-qlegal.quanbyai.com`)  
**Feature:** Firm sub-organizations are the single source of truth for ENP partner attribution, onboarding volume, and the Apply-as-ENP partner dropdown.  
**Last updated:** 2026-08-29

---

## 1. Executive summary

### What changed

Previously, ENP partner attribution used a **separate** “onboarding partners” catalog and admin nav entries. That has been **consolidated into firm sub-organizations**:

| Before | After |
|--------|--------|
| Admin: Sub-Organizations + ENP Partner Applications + ENP Onboarding Partners | Admin: **ENP Onboarding** only (same route: `/admin/sub-orgs`) |
| Partner dropdown from `onboarding_partners` table | Partner dropdown from **firm `sub_orgs`** (`kind = firm`) |
| Volume on separate partner admin page | Volume columns on **ENP Onboarding** list: **ENP signups** + **Applications** |
| Apply-as-ENP partner dialog only on first click | Partner dialog on **every** Apply/Continue click; partner card visible **throughout** `/onboarding` |

### What did **not** change

- **DocOnChain sub-org join QR** (`/join/dc/{token}`) — still **existing ENPs only** (not clients, not new applicants).
- **Firm client invite** (`/join/firm/{token}`) — still the correct path to onboard **clients** to a firm.
- **ENP Partner Network lead form** (`/enp-partner-network`) — still a public application form (no account required).

### Success criteria (release gate)

- [ ] Migration applied on staging DB without errors.
- [ ] Firm sub-org created in **ENP Onboarding** appears in Apply-as-ENP dropdown and ENP Partner Network form.
- [ ] Apply-as-ENP shows partner dialog for **both** new and in-progress ENPs; selection persists and is visible on `/onboarding`.
- [ ] **ENP signups** increments when an ENP bootstraps under a firm sub-org.
- [ ] **Applications** increments when the public ENP Partner Network form is submitted with that sub-org.
- [ ] DocOnChain join QR **rejects client emails** with the expected error (by design).
- [ ] Firm client invite accepts client emails (separate flow).

---

## 2. Prerequisites

### 2.1 Deployment & database

1. **Deploy** the branch containing ENP onboarding consolidation to staging (web + backend).
2. **Run migrations** against staging `DATABASE_URL` (from deploy host or CI):

   ```bash
   pnpm db:migrate
   ```

   Relevant migration includes `enp_partner_applications.sub_org_id` FK to `sub_orgs`.

3. **Restart** backend and web containers after deploy so API + Next.js pick up changes.

4. **Do not** run blind `pnpm db:push` on staging if prompted to drop unrelated columns — use `db:migrate` only.

### 2.2 Staging URLs

| Surface | URL |
|---------|-----|
| Web app | `https://stg-qlegal.quanbyai.com` |
| Admin ENP Onboarding | `https://stg-qlegal.quanbyai.com/admin/sub-orgs` |
| Apply as ENP (after login) | Header CTA → dialog → `/onboarding` |
| ENP Partner Network form | `https://stg-qlegal.quanbyai.com/enp-partner-network` |
| ENP applications (direct; not in nav) | `https://stg-qlegal.quanbyai.com/admin/enp-partner-applications` |
| Legacy redirect | `https://stg-qlegal.quanbyai.com/admin/onboarding-partners` → `/admin/sub-orgs` |

### 2.3 Test accounts

Prepare **at least four** accounts (or use disposable emails):

| # | Role / purpose | Requirements |
|---|----------------|--------------|
| A | **Super admin** | Access to ENP Onboarding admin, user list, applications |
| B | **New client** | KYC **verified**, never started ENP (`hasEnpProfile = false`) |
| C | **In-progress ENP** | KYC verified, ENP bootstrap started, onboarding **not** complete (e.g. stuck on Practice profile) |
| D | **Existing client** (optional) | Used only to confirm DocOnChain join QR rejection |

**KYC note:** Apply as ENP requires identity verification. Unverified clients see the KYC gate first, then the partner dialog.

### 2.4 Test firm sub-org

Create a dedicated staging firm for traceability, e.g.:

- **Name:** `QA Partner Firm — {date}`
- Complete DocOnChain provisioning as you normally would in ENP Onboarding admin.

Record:

- Firm display name: _______________
- QLegal sub-org id (if shown in admin/API): _______________
- DocOnChain join URL (`/join/dc/...`): _______________
- Firm **client** invite URL (`/join/firm/...`): _______________

---

## 3. Architecture — three flows (do not confuse)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  FLOW A — New / in-progress ENP (partner attribution + onboarding)      │
│  Apply as ENP → partner dropdown (firm sub-org) → /onboarding           │
│  Volume: ENP Onboarding → "ENP signups"                                 │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│  FLOW B — Public lead (no account)                                      │
│  /enp-partner-network → partner dropdown → submit form                  │
│  Volume: ENP Onboarding → "Applications"                                │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│  FLOW C — Existing ENP joins firm (DocOnChain QR)                         │
│  /join/dc/{token} → email must already be ENP on QLegal                   │
│  NOT for clients. NOT for first-time ENP application.                     │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│  FLOW D — Client joins firm (separate invite)                           │
│  /join/firm/{token} → client account                                      │
└─────────────────────────────────────────────────────────────────────────┘
```

**Common mistake:** Using Flow C (DocOnChain QR) with a **client** email and expecting ENP onboarding or client onboarding. Client email on `/join/dc/...` will **always fail by design**.

---

## 4. Detailed test scenarios

### Scenario 1 — Admin nav & page rename

**Actor:** Super admin (Account A)

| Step | Action | Expected result |
|------|--------|-----------------|
| 1.1 | Log in, open admin sidebar | Nav shows **ENP Onboarding** (not “Sub-Organizations”) |
| 1.2 | Confirm removed items | **No** “ENP Partner Applications” or “ENP Onboarding Partners” in sidebar |
| 1.3 | Visit `/admin/onboarding-partners` | Redirects to `/admin/sub-orgs` |
| 1.4 | Open ENP Onboarding | Page title **ENP Onboarding**; table includes **ENP signups** and **Applications** columns |

**Pass / fail:** ___________

---

### Scenario 2 — Create firm sub-org & baseline volume

**Actor:** Super admin (Account A)

| Step | Action | Expected result |
|------|--------|-----------------|
| 2.1 | ENP Onboarding → create firm (e.g. `QA Partner Firm`) | Org appears in list |
| 2.2 | Note **ENP signups** and **Applications** for that row | Both **0** (baseline) |
| 2.3 | Ensure DocOnChain link / invite is provisioned if required for your staging setup | Join URL works for Flow C tests later |

**Pass / fail:** ___________

---

### Scenario 3 — Partner dropdown on Apply as ENP (first-time)

**Actor:** New verified client (Account B)

| Step | Action | Expected result |
|------|--------|-----------------|
| 3.1 | Log in as Account B | Dashboard loads; user is **client**, not ENP |
| 3.2 | Click **Apply as ENP** in header | Dialog: **Choose your partner group** |
| 3.3 | Open partner dropdown | **QA Partner Firm** (and other firm sub-orgs) listed |
| 3.4 | Select QA Partner Firm → **Continue** | Redirect to `/onboarding` |
| 3.5 | On onboarding page | **Partner group** card visible above step content; shows QA Partner Firm |
| 3.6 | Complete **Practice profile** step (minimum required fields) | Saves successfully; advance to next step |

**Admin verification (Account A):**

| Check | Expected |
|-------|----------|
| ENP Onboarding → QA Partner Firm → **ENP signups** | **≥ 1** |
| ENP Onboarding → **Applications** | Still **0** (bootstrap is not an application) |
| Admin → Users → filter ENP + partner filter QA Partner Firm | Account B appears with partner/org column populated |

**Pass / fail:** ___________

---

### Scenario 4 — Partner dialog when ENP setup already in progress

**Actor:** In-progress ENP (Account C) — e.g. `chanomontesor@gmail.com` on Practice profile

This validates the fix for “Continue ENP setup skips partner dialog.”

| Step | Action | Expected result |
|------|--------|-----------------|
| 4.1 | Log in as Account C (ENP in progress) | `/onboarding` or dashboard with **Continue ENP setup** |
| 4.2 | Click **Continue ENP setup** | Dialog opens: **Your partner group** (not silent redirect) |
| 4.3 | Dialog shows current assignment | Current firm name displayed if already assigned |
| 4.4 | Change partner to QA Partner Firm (if not locked) → **Continue to onboarding** | Lands on `/onboarding`; partner card shows new selection |
| 4.5 | Partner card on onboarding | Visible on **every** in-progress step, not only first visit |

**Locked partner (optional):** If partner was set via invite cookie with lock flag, dropdown is read-only and dialog shows “assigned via invite link.”

**Pass / fail:** ___________

---

### Scenario 5 — ENP Partner Network form (Applications volume)

**Actor:** Any browser (logged out or logged in)

| Step | Action | Expected result |
|------|--------|-----------------|
| 5.1 | Open `/enp-partner-network` | Multi-step application form |
| 5.2 | Step 1 — Partner group | Dropdown lists firm sub-orgs including QA Partner Firm |
| 5.3 | Fill required fields across all steps | Validation passes per step |
| 5.4 | Submit application | Success toast; redirect home |

**Admin verification (Account A):**

| Check | Expected |
|-------|----------|
| ENP Onboarding → QA Partner Firm → **Applications** | **≥ 1** |
| `/admin/enp-partner-applications` (direct URL) | New row; partner column = QA Partner Firm |
| Partner filter on applications list | Filter by QA Partner Firm shows submission |
| Export page CSV | Partner column = firm name; Sub-org ID populated |

**Pass / fail:** ___________

---

### Scenario 6 — DocOnChain join QR rejects clients (expected failure)

**Actor:** Existing **client** email (Account D or Account B after reset)

| Step | Action | Expected result |
|------|--------|-----------------|
| 6.1 | Open DocOnChain join URL `/join/dc/{token}` for QA Partner Firm | Join organization page with firm name |
| 6.2 | Enter **client** email (not ENP) + name → **Join organization** | Error: client accounts cannot use this invite; ENPs only |
| 6.3 | Read on-page copy | States invite is for existing Electronic Notary accounts |

**This is correct behavior.** Do not file as bug unless product decides to change policy.

**Pass / fail:** ___________

---

### Scenario 7 — Firm client invite (correct path for clients)

**Actor:** Super admin or firm ENP with client invite QR

| Step | Action | Expected result |
|------|--------|-----------------|
| 7.1 | Obtain **firm client** invite link (`/join/firm/{token}`) from admin clients or ENP profile Invite QR | URL copied |
| 7.2 | Open in incognito; register or sign in as **client** | Client join flow succeeds |
| 7.3 | Client profile / admin firm clients | Client linked to firm |

**Pass / fail:** ___________

---

### Scenario 8 — DocOnChain join QR for existing ENP (happy path)

**Actor:** Certified or in-progress **ENP** email (not client-only)

| Step | Action | Expected result |
|------|--------|-----------------|
| 8.1 | Use ENP account email on `/join/dc/{token}` | Join succeeds (or appropriate ENP-specific next step) |
| 8.2 | ENP linked to firm in QLegal/DocOnChain per existing rules | Firm membership reflected in profile/admin |

**Pass / fail:** ___________

---

### Scenario 9 — Admin filters & exports (regression)

**Actor:** Super admin (Account A)

| Step | Action | Expected result |
|------|--------|-----------------|
| 9.1 | `/admin/users` → Role: ENP → Partner filter | Options are **firm sub-org names** (not legacy partner slugs) |
| 9.2 | Filter by QA Partner Firm | Only ENPs attributed to that sub-org |
| 9.3 | Export page CSV | Partner column uses sub-org name |
| 9.4 | `/admin/enp-partner-applications` → partner filter | Same sub-org list; filter works |

**Pass / fail:** ___________

---

### Scenario 10 — API smoke (optional, for engineering)

**Endpoint:** `GET /api/v1/profile/enp-onboarding-sub-orgs` (anonymous allowed)

| Check | Expected |
|-------|----------|
| Response | `{ items: [{ id, name }, ...] }` |
| Items | All active firm sub-orgs, sorted by name |
| Used by | Apply-as-ENP dialog, ENP Partner Network form, admin filters |

**Bootstrap:** `POST /api/v1/profile/me/bootstrap-role`

```json
{
  "role": "enp",
  "enpOnboardingSubOrgId": "<firm-sub-org-uuid>",
  "enpOnboardingSubOrgLocked": false
}
```

| Case | Expected |
|------|----------|
| New ENP | Creates ENP profile with `sub_org_id` = firm id |
| In-progress ENP + new subOrgId | Updates `sub_org_id` if not locked |
| Invalid subOrgId | 400 Unknown or inactive ENP onboarding group |

---

## 5. Verification matrix

| User action | ENP signups | Applications | Visible in admin |
|-------------|:-----------:|:------------:|------------------|
| Apply as ENP → bootstrap | ✅ | ❌ | Users (ENP), ENP Onboarding |
| ENP Partner Network submit | ❌ | ✅ | ENP Partner Applications, ENP Onboarding |
| DocOnChain `/join/dc/` | ❌ | ❌ | Firm membership (separate) |
| Firm client `/join/firm/` | ❌ | ❌ | Firm clients |

---

## 6. Troubleshooting

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| Empty partner dropdown | No firm sub-orgs in DB, or migration not applied | Run `pnpm db:migrate`; create firm in ENP Onboarding |
| “Unknown or inactive ENP onboarding group” | Invalid/deleted sub-org id | Recreate firm sub-org; pick from fresh dropdown |
| ENP signups stays 0 | Sub-org not linked (`qlegalSubOrgId` on DocOnChain invite row) or bootstrap used personal sub-org | Confirm ENP’s `sub_org_id` points to **firm** row in DB; re-select partner in dialog |
| Applications stays 0 | Form submitted without `subOrgId` or wrong environment DB | Submit via `/enp-partner-network` with partner selected; check staging DB |
| Client rejected on `/join/dc/` | By design | Use `/join/firm/` for clients |
| Partner dialog still skipped | Old web bundle cached | Hard refresh / redeploy web |
| Volume columns missing | Old backend | Redeploy backend |

### Optional DB checks (ops / engineering)

```sql
-- Firm sub-orgs available for dropdown
SELECT id, name, kind, deleted_at FROM sub_orgs WHERE kind = 'firm' AND deleted_at IS NULL;

-- ENP attributed to firm
SELECT u.email, ep.sub_org_id, so.name, so.kind
FROM enp_profiles ep
JOIN users u ON u.id = ep.user_id
LEFT JOIN sub_orgs so ON so.id = ep.sub_org_id
WHERE u.email = 'test@example.com';

-- Partner network applications
SELECT id, email, sub_org_id, created_at
FROM enp_partner_applications
ORDER BY created_at DESC LIMIT 10;
```

---

## 7. Out of scope / known limitations

- **`/join/enp-partner/{token}`** — legacy promo links may still reference old onboarding-partners catalog; primary path is firm sub-orgs + Apply as ENP.
- **ENP Partner Applications** admin page remains reachable by URL but is **removed from nav**; sales route may still exist.
- **DocOnChain QR** does not set Apply-as-ENP partner attribution for clients.
- **Personal sub-org fallback:** If bootstrap runs without selecting a firm, backend may create a personal workspace; user should pick a firm via dialog or onboarding partner card to get volume credit.

---

## 8. Sign-off checklist

| # | Item | Tester | Date | Pass |
|---|------|--------|------|------|
| 1 | Migration on staging | | | ☐ |
| 2 | Nav: ENP Onboarding only | | | ☐ |
| 3 | Firm sub-org in dropdown (Apply + form) | | | ☐ |
| 4 | Apply-as-ENP dialog always shown | | | ☐ |
| 5 | Partner card on `/onboarding` | | | ☐ |
| 6 | ENP signups increments | | | ☐ |
| 7 | Applications increments | | | ☐ |
| 8 | Client rejected on `/join/dc/` (expected) | | | ☐ |
| 9 | Client accepted on `/join/firm/` | | | ☐ |
| 10 | Admin user/application filters | | | ☐ |

**CTO approval:** _________________________ **Date:** __________

---

## 9. Related docs

- Product context (partially superseded): `docs/product/enp-partner-onboarding.md`
- Staging compose / URL: `docker-compose.staging.yml` (host: `stg-qlegal.quanbyai.com`)
