# ENP Partner-Group Onboarding — Test Steps

**Local:** `http://localhost:3001`  
**Staging:** `https://stg-qlegal.quanbyit.com`

Run `pnpm db:migrate` once before testing.

---

## A. Create a partner (firm sub-org) and QR

1. Log in as **super_admin**.
2. Go to **Admin → ENP Onboarding** (`/admin/sub-orgs`).
3. Click **Create sub-org**.
4. Fill in **Name** (e.g. `JuanPay`), **Address**, **Type** (e.g. `Partner`), **Admin name**, **Admin email** → submit.
5. Wait until the new firm appears in the table (**ENP signups** = 0, **Applications** = 0).
6. On that row, open **Actions (⋯) → Invite QR**.
7. Copy the **Invite link** or download/use the QR (URL pattern: `/join/dc/{token}`).
8. Keep this firm name — it must appear in the Apply-as-ENP partner dropdown.

---

## B. New ENP signup (partner dropdown + onboarding)

1. Log in as a **client** with **KYC verified** who has **never** started ENP.
2. Click **Apply as ENP** in the header.
3. In the dialog, open **Partner group** and select the firm from step A (e.g. `JuanPay`).
4. Click **Continue** → you land on `/onboarding`.
5. Confirm the **Partner group** card at the top shows `JuanPay`.
6. Complete **Practice profile** → **Save and continue**.
7. As **super_admin**, go back to **ENP Onboarding** → confirm **ENP signups** for that firm is **≥ 1**.

---

## C. In-progress ENP (partner dialog always shows)

1. Log in as a client who **already started** ENP but has **not** finished onboarding.
2. Click **Continue ENP setup** in the header.
3. Confirm the **Your partner group** dialog opens (not a silent jump to Practice profile).
4. Confirm current partner is shown; change it if needed → **Continue to onboarding**.
5. On `/onboarding`, confirm the **Partner group** card still shows the selected firm.

---

## D. ENP Partner Network lead form (Applications count)

1. Open `/enp-partner-network` (logged out is fine).
2. Step 1 — select the same firm in **Partner group**.
3. Fill all required steps and **Submit**.
4. As **super_admin**, go to **ENP Onboarding** → confirm **Applications** for that firm is **≥ 1**.
5. Optional: open `/admin/enp-partner-applications` → confirm the row shows that firm in the Partner column.

---

## E. DocOnChain Invite QR — existing ENP only

1. Open the **Invite link** from step A7 (`/join/dc/{token}`).
2. Enter the email of an account that is **already an ENP** on QLegal → **Join organization** → should succeed.
3. Open the same link again and enter a **client-only** email → should fail with *client accounts / Electronic Notaries only*.

---

## F. Invite a client to the firm (separate from ENP QR)

1. Log in as **sub_org_admin** or **ENP** for that firm (or use **Admin → Firm clients**).
2. Copy the **firm client invite link** (`/join/firm/{token}`) from the Invite QR card on profile or admin.
3. Open it in a browser → register or sign in as a **client** → join should succeed.

---

## G. Admin filters (quick check)

1. **Admin → Users** → Role: **ENP** → **Onboarding partner** filter → select the firm → only ENPs under that firm show.
2. **Admin → ENP Partner Applications** (direct URL) → partner filter → same firm → lead from step D appears.
