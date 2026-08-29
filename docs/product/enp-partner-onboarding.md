# ENP Partner-Group Onboarding via Quanby Legal

Product plan: Quanby Legal is the **ENP onboarding hub**. Partners (notario.ph, quanbylegal, juanpay, sbma, …) get volume credit when ENPs sign up through their group — via dropdown or partner promo QR (same idea as firm-client QR for notary clients).

**Status:** Implemented (v1) — run DB migration / `pnpm db:push` before use.

---

## Goals

| Goal | Behavior |
|------|----------|
| Single onboarding facility | All ENPs onboard through Quanby Legal |
| Partner attribution | ENP picks a partner group on signup; partner gets credit for volume |
| Partner promo QR | QR on partner materials lands on Quanby Legal with group already assigned |
| Marketing | Position Quanby Legal as the ENP onboarding hub |

---

## v1 defaults

| Decision | Choice |
|----------|--------|
| Primary surface | Platform ENP signup (`Apply as ENP` → `/onboarding`) |
| Also capture on | ENP Partner Network form (`/enp-partner-network`) |
| Partner effect | Attribution + volume credit only (stay on Quanby Legal) |
| Volume (v1) | Count attributed ENP signups + partner-network applications |
| Initial partners | quanbylegal, notario.ph, juanpay, sbma (admin-managed catalog) |
| Default if no QR | `quanbylegal` |

---

## End-to-end flow

```mermaid
flowchart TD
  partnerQr[Partner promo QR] --> joinUrl["/join/enp-partner/{token}"]
  marketing[Quanby Legal ENP hub] --> applyCta[Apply as ENP]
  joinUrl --> cookie[Set partner cookie and lock UI]
  applyCta --> signup[Register / sign in]
  cookie --> signup
  signup --> bootstrap[bootstrapRole enp]
  bootstrap --> savePartner[Persist onboarding_partner_id on enp_profiles]
  savePartner --> onboarding["/onboarding wizard"]
  savePartner --> credit[Partner volume = attributed ENPs]
```

### Step detail

1. **Partner QR (optional)** — Partner prints QR pointing to `/join/enp-partner/{token}`. ENP scans → partner is stored (cookie) and locked in the signup UI.
2. **Or open hub** — ENP visits Quanby Legal ENP hub / Apply as ENP without a QR.
3. **Partner dropdown** — Required on signup. Pre-filled + locked if QR; otherwise selectable (default quanbylegal).
4. **Bootstrap ENP** — `bootstrapRole({ role: "enp" })` persists `onboarding_partner_id` on `enp_profiles`.
5. **Onboarding** — Existing wizard continues as today.
6. **Credit** — Admin reports count ENPs (and partner applications) per partner.

Partner Network lead form uses the same partner catalog so leads and real signups share attribution.

---

## URLs

| URL | Purpose |
|-----|---------|
| `/join/enp-partner/{token}` | Partner promo QR landing → pre-assign group → Apply as ENP |
| `/enp-partner-network` | Lead form with same partner dropdown |
| Apply as ENP → `/onboarding` | Real ENP account creation with partner attribution |
| `/admin/onboarding-partners` | Partner CRUD, QR download, volume counts |

Mirror of existing client pattern: `/join/firm/{token}` for notary-client firm QR.

---

## Admin

- CRUD partners (add/deactivate without deploy)
- Download / copy QR per partner join URL
- Volume view: ENP signup count + partner-application count per partner
- Partner attribution shown on ENP partner application detail

---

## Out of scope (v1)

- Auto-provisioning / SSO onto external partner sites (notario.ph, juanpay, etc.)
- Switching ENP product UI/theme by partner after signup
- Transaction-level volume (appointments, tokens) — follow-on once partner FK exists

---

## How to test (local)

App base: `http://localhost:3001` (typical).

1. Sign in as **super_admin** → `/admin/onboarding-partners`
2. Copy a partner join URL / scan QR
3. Open join URL → sign in → **Apply as ENP** (partner locked)
4. Or Apply as ENP without QR → pick partner in dialog
5. Confirm volume counts update; check `/enp-partner-network` for lead form attribution
