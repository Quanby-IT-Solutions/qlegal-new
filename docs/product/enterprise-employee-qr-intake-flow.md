# Enterprise Employee QR Intake — Flow (As Built)

Product flow for dealership / firm employee QR intake: buyer scans QR → signs in → submits form → PDF is generated and assigned to a firm ENP for document review. **The buyer does not permanently join the firm.**

Related implementation plan (longer, historical): [`docs/superpowers/plans/2026-08-22-enterprise-employee-qr-intake.md`](../superpowers/plans/2026-08-22-enterprise-employee-qr-intake.md).

---

## Goals

| Goal | Behavior |
|------|----------|
| Attribution | Employee QR carries a label (e.g. sales person) for reporting |
| Document | Workflow DOCX template is filled from intake fields + signed-in buyer profile |
| Assignment | Designated firm ENP receives a **document review** request (not a pre-approved PDF) |
| Membership | Buyer stays a normal QLegal client — **no** `client_profiles.firm_sub_org_id` on submit |
| Access | Client can still work with that firm ENP while the intake case is active |

---

## Actors

| Actor | Role |
|-------|------|
| **Sub-org admin** | Configures workflow, uploads DOCX, picks designated ENP(s), generates employee QR tokens |
| **Employee** | Shows QR only — no QLegal account required |
| **Buyer (client)** | Scans QR, signs in / signs up, completes KYC if needed, submits intake form |
| **Designated ENP** | Reviews generated PDF, quotes / approves / continues notarization as usual |

---

## End-to-end flow

```mermaid
flowchart TD
  A[Admin configures workflow + DOCX + designated ENP] --> B[Admin generates employee QR]
  B --> C[Buyer scans QR → /join/intake/token]
  C --> D{Signed in?}
  D -->|No| E[Sign in / sign up]
  E --> F[Resolve intake + show form]
  D -->|Yes| F
  F --> G{KYC verified?}
  G -->|No| H[Complete identity verification]
  H --> I[Submit intake]
  G -->|Yes| I
  I --> J[Render DOCX → PDF → upload]
  J --> K[Create document review for designated ENP]
  K --> L[Buyer remains independent client]
  K --> M[ENP reviews / quotes / notarizes]
```

### Step detail

1. **Admin setup** (`/admin/intake`)
   - Create / edit enterprise intake workflow for the sub-org.
   - Upload a DOCX with `{{placeholders}}`.
   - Map intake form fields (including auto-fill from `client_name` / `client_email` of the signed-in buyer).
   - Designate which firm ENP(s) receive submissions.
   - Generate labeled employee QR tokens (URL: `/join/intake/{token}`).

2. **Buyer opens QR**
   - `GET /api/v1/enterprise-intake/{token}/resolve` loads workflow, branding, fields, employee label.
   - Token does **not** embed the template; it points at the workflow row.

3. **Buyer submits**
   - `POST /api/v1/enterprise-intake/{token}/submit` (authenticated).
   - Server merges form answers with profile prefill (`client_name`, `client_email`, etc.).
   - Renders DOCX → PDF, uploads file, creates `enterprise_intake_submissions` row.
   - Creates `document_review_requests` assigned to `assignedEnpUserId`.
   - Emits realtime event `enterprise-intake:assigned` to the ENP.
   - **Does not** call firm-join / does **not** set `client_profiles.firm_sub_org_id`.

4. **ENP side**
   - Sees a normal pending document review for that client + PDF.
   - Quote / approve / appointment / notarization continue through existing document-review and appointment flows.
   - PDF is **not** pre-approved by the ENP at submit time.

5. **Temporary firm access (no membership)**
   - `assertSameFirmOrIndependent` allows an **independent** client + **firm ENP** when `hasActiveEnterpriseIntakeEngagement` is true.
   - Active = submission links that client + ENP and status is **not** `failed` or `completed`.
   - When engagement ends (or never existed), normal firm-pairing rules apply again.

6. **Repeat QR (same token, same buyer)**
   - While the document review is still open (`open` / `pending` / `quote_sent`), re-submit is **idempotent** — returns the existing assignment.
   - After the review is closed (`approved` / `rejected` / `declined` / `cancelled`), scanning and submitting again **resets** that client+token submission and runs the pipeline again: new PDF, new document review, ENP assignment — same as the first visit.
   - Leaving the firm is not required for a repeat deal; it only clears branding / membership for legacy joins.

---

## Firm membership rules

### New intake submissions

| After submit | Expected |
|--------------|----------|
| `client_profiles.firm_sub_org_id` | Remains `NULL` |
| Dashboard “Client of {Firm}” branding | Should **not** appear from intake alone |
| Document still assigned to firm ENP | Yes |
| Book / message / upload with that ENP while case active | Yes (engagement bypass) |

### Legacy accounts (joined before this change)

Older intake code called `attachAuthenticatedClientToFirm`, which set firm membership. Those clients may still show **“Client of {Firm}”**.

**Self-service leave**

- UI: Profile → Account type → **Leave organization**
- API: `POST /api/v1/client/firm-membership/leave`
- Clears `firm_sub_org_id` and `invited_by_enp_user_id` on the client profile
- ENP accounts cannot use this endpoint

**One-off SQL** (ops / staging):

```sql
UPDATE client_profiles
SET firm_sub_org_id = NULL,
    invited_by_enp_user_id = NULL,
    updated_at = NOW()
WHERE user_id = (
  SELECT id FROM users WHERE lower(email) = 'buyer@example.com'
);
```

---

## What the QR contains

```
https://{app-host}/join/intake/{token}
```

| In the QR | Not in the QR |
|-----------|----------------|
| Opaque intake token | DOCX / PDF bytes |
| | Sub-org UUID in plaintext |
| | Form field values |

Server lookup: `enterprise_intake_tokens` → `enterprise_intake_workflows` → template + fields + designated ENP.

---

## Key APIs

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| GET | `/api/v1/enterprise-intake/workflow` | Admin | Load workflow |
| PUT | `/api/v1/enterprise-intake/workflow` | Admin | Save workflow / fields / ENP |
| POST | `/api/v1/enterprise-intake/tokens` | Admin | Create employee QR token |
| GET | `/api/v1/enterprise-intake/{token}/resolve` | Public / buyer | Resolve intake UI |
| POST | `/api/v1/enterprise-intake/{token}/submit` | Buyer | Submit + assign review |
| POST | `/api/v1/client/firm-membership/leave` | Client | Leave firm (legacy membership) |

---

## Important code locations

| Area | Path |
|------|------|
| Submit pipeline | `apps/backend/src/modules/v1/enterprise-intake/enterprise-intake.service.ts` |
| ENP resolution | `apps/backend/src/modules/v1/enterprise-intake/lib/resolve-enp.ts` |
| Firm engagement bypass | `apps/backend/src/modules/v1/sub-orgs/lib/firm-scope.ts` (`hasActiveEnterpriseIntakeEngagement`) |
| Leave organization | `apps/backend/src/modules/v1/firm-client-invite/firm-client-invite.service.ts` |
| Contracts | `packages/contracts/src/modules/v1/enterprise-intake/` |
| Leave contract | `packages/contracts/src/modules/v1/firm-client-invite/firm-client-invite.contract.ts` |
| Admin UI | `apps/web/features/enterprise-intake/components/admin-intake-content.tsx` |
| Buyer join UI | `apps/web/features/enterprise-intake/components/intake-join-content.tsx` |
| Leave UI | `apps/web/features/profile/components/profile-page-content.tsx` |

---

## FAQ

**Does submit require KYC?**  
Yes — identity verification is still required before a successful submit (same platform rules as other client document flows).

**Is the PDF pre-approved by the ENP?**  
No. Submit creates a **pending** document review. The ENP reviews afterward.

**Can the buyer scan the same QR again later?**  
Yes. After the previous document review is closed (approved / rejected / cancelled / declined), submit creates a new case. While the prior review is still open, submit returns the existing assignment.

**Will the buyer see firm branding after intake?**  
No, unless they separately joined the firm (invite QR / leave not used) or are a legacy member.

**Can the buyer still book that firm ENP without joining?**  
Yes, while an active enterprise intake submission links them (status not `failed` / `completed`).

**Employees need accounts?**  
No. They only display the QR issued by the admin.

---

## Ops notes

- After adding `leaveOrganization`, rebuild `@repo/contracts` and **restart the backend** so the route registers (stale Nest process can return **404**).
- Deploy **backend + web** for leave-org UI and intake membership change.
- Web `ChunkLoadError` / proxy `socket hang up` during local dev usually means Next or Nest is restarting — not a broken intake business rule.
