# Enterprise Employee QR Intake — Full Implementation Plan

> **For agentic workers:** Load skills `drizzle-postgres`, `orpc-contracts`, `nestjs-framework`, `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`, `testing-strategies` before implementing. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let an enterprise (sub-org) generate labeled QR codes for their employees (dealership sellers, front desk, etc.). Buyers scan a QR, join the enterprise, complete a transaction intake form, receive a pre-filled document from a configured template, and are automatically assigned to an ENP who is a member of that sub-org.

**Architecture:** New `enterprise-intake` feature module that composes existing firm join, legal template render, and document review / appointment flows. Employees do **not** get QLegal accounts — they only display QR codes issued by the sub-org admin. Each QR token carries an optional `employeeLabel` for attribution and reporting.

**Tech Stack:** Turborepo, pnpm, Drizzle ORM + PostgreSQL, Better Auth, NestJS, oRPC, Next.js 16 App Router, TanStack Query, shadcn/ui, Tailwind CSS v4, Docxtemplater (existing legal-templates pipeline).

**Spec:** User request (2026-08-22): Motorcycle dealership scenario — sales staff show a QR to buyers; QR joins buyer to enterprise, collects form data, populates document template, auto-assigns ENP from sub-org. Clarification: enterprise generates QRs and distributes them to employees; not a dedicated "sales agent" platform role.

---

## Table of Contents

1. [How the QR Links to the Document Template](#how-the-qr-links-to-the-document-template)
2. [Product Summary](#product-summary)
3. [Global Constraints](#global-constraints)
3. [Current State Map](#current-state-map)
4. [Target Behavior](#target-behavior)
5. [User Journeys](#user-journeys)
6. [System Architecture](#system-architecture)
7. [Data Model](#data-model)
8. [API Contracts](#api-contracts)
9. [Submit Pipeline](#submit-pipeline)
10. [Frontend — Admin Console](#frontend--admin-console)
11. [Frontend — Public Intake](#frontend--public-intake)
12. [ENP Assignment](#enp-assignment)
13. [Document Template Strategy](#document-template-strategy)
14. [Security & Tenancy](#security--tenancy)
15. [Error States & Edge Cases](#error-states--edge-cases)
16. [Testing Strategy](#testing-strategy)
17. [Implementation Tasks](#implementation-tasks)
18. [File Inventory](#file-inventory)
19. [Phase Roadmap](#phase-roadmap)
20. [Open Decisions](#open-decisions)

---

## How the QR Links to the Document Template

**Short answer:** The QR code does **not** embed the document template. It encodes a **URL with an intake token**. That token is looked up server-side and resolves to the sub-org’s **intake workflow**, which stores a reference to the template (`legal_template_form_id`). The buyer never sees or downloads the template from the QR — they see a **dynamic form** whose fields were configured to match that template’s placeholders.

### What is actually in the QR?

The QR encodes a single URL, same pattern as existing firm join QRs:

```
https://app.quanbylegal.com/join/intake/{token}
```

Example:

```
https://app.quanbylegal.com/join/intake/xK9mP2nQ7vR4wL8jH3fT1aB6cD0eF5g
```

The `{token}` is a random string stored in `enterprise_intake_tokens.token`. It is **not** the template file, not the form JSON, and not the sub-org ID in plaintext.

### Server-side lookup chain

When the buyer opens that URL (or scans the QR), the backend follows this chain:

```mermaid
flowchart LR
    QR["QR URL with token"] --> TokenRow["enterprise_intake_tokens"]
    TokenRow --> Workflow["enterprise_intake_workflows"]
    Workflow --> Template["legal_template_forms"]
    Workflow --> SubOrg["sub_orgs branding"]
    TokenRow --> Label["employee_label"]
```

| Step | What happens |
|------|----------------|
| 1 | `GET /enterprise-intake/{token}/resolve` looks up `enterprise_intake_tokens` by token |
| 2 | Token row has `workflow_id` → loads `enterprise_intake_workflows` for that sub-org |
| 3 | Workflow row has `legal_template_form_id` → points to the document template |
| 4 | Workflow row has `fields_json` → defines which form fields the buyer sees (mapped to template placeholders) |
| 5 | Response includes org branding, employee label, document title, and field definitions — **not** the raw DOCX/PDF template |

### Who configures the template, and when?

**Before any employee QR is generated**, the sub-org admin configures the workflow once in `/admin/intake`:

1. **Pick the template** — e.g. built-in “Deed of Absolute Sale” or a custom DOCX the enterprise uploaded via legal templates (`legal_template_forms.id`)
2. **Configure form fields** — which placeholders to collect from the buyer (buyer name, VIN, purchase price, etc.)
3. **Set ENP assignment** — which notary receives completed intakes
4. **Save workflow** — stored on `enterprise_intake_workflows` for that sub-org

Only **after** the workflow exists does the admin generate employee QRs. Every employee QR for that sub-org points to the **same workflow** (and therefore the **same template**) in MVP. The only per-QR difference is `employee_label` (e.g. “Juan — Showroom A”) for attribution.

```
Sub-org admin configures workflow (template + fields + ENP)
        ↓
Admin generates QR for Employee A  ──→  token_A  ──┐
Admin generates QR for Employee B  ──→  token_B  ──┼──→  same workflow_id  ──→  same legal_template_form_id
Admin generates QR for Employee C  ──→  token_C  ──┘
```

### What the buyer experiences

1. **Scan QR** → lands on welcome page showing enterprise logo/name
2. **See intake form** → fields come from `workflow.fields_json` (not hardcoded in the QR)
3. **Submit form** → backend merges answers into template placeholders and calls `prepareRenderedDocument()` using `workflow.legal_template_form_id`
4. **Receive PDF** → rendered server-side, attached to document review for the assigned ENP

The template is applied **at submit time** on the server, not at scan time.

### Why not embed the template in the QR?

| Approach | Problem |
|----------|---------|
| Embed DOCX/PDF in QR | QR capacity is ~3KB max — templates are much larger |
| Embed template ID in URL | Exposes internal IDs; no revocation; no employee attribution |
| Embed form JSON in QR | Cannot update fields without reprinting every QR |

**Token indirection** solves this: admin can update the workflow template/fields and existing QRs automatically use the new config on next resolve (unless you version workflows — not in MVP).

### Optional future: per-QR template override

Phase 3 could allow `enterprise_intake_tokens.override_workflow_id` if one dealership wants different document types per department (e.g. sales vs trade-in). MVP uses one workflow per sub-org for simplicity.

---

## Product Summary

### Problem

Motorcycle dealerships (and similar enterprises) need buyers to notarize purchase documents at point of sale. Today:

- Firm client join QR only collects name + email — no transaction data, no document generation, no ENP assignment.
- Per-ENP client QR requires an ENP to be logged in to display it — wrong actor (seller ≠ ENP).
- Legal templates and notarization are disconnected — buyer must manually fill templates and book separately.

### Solution

Sub-org admin configures one **intake workflow** (template + fields + ENP strategy), then generates **employee QR tokens** (labeled, revocable). Buyer scans → multi-step intake → automated pipeline produces document and assigns ENP.

### Actors

| Actor | Platform account? | Actions |
|-------|-------------------|---------|
| Sub-org admin | Yes (`sub_org_admin`) | Configure workflow, generate/revoke employee QRs, view submissions |
| Dealership employee | **No** | Display printed or on-screen QR to buyer |
| Buyer (client) | Yes (created or existing) | Scan QR, fill form, submit, proceed to notarization |
| Assigned ENP | Yes (`enp` in sub-org) | Receives document review / appointment, quotes, notarizes |

---

## Global Constraints

- Use `pnpm`, never npm/yarn.
- Load matching project skills before implementation.
- Do not create barrel files (`index.ts` re-exports) under `apps/`.
- Co-locate types with usage under `apps/` (no separate `*.types.ts`).
- App Router `app/` stays routing-only; business logic in `features/`.
- Use `size-*` Tailwind utilities for equal width/height.
- Reuse existing services — do not fork firm join, template render, or document review logic.
- Preserve unrelated worktree changes.

---

## Current State Map

### Database (`packages/db/src/schema.ts`)

| Table / column | Relevance |
|----------------|-----------|
| `sub_orgs` | Enterprise tenant; `kind: "firm"`; branding (`primaryColor`, `logoFileObjectId`); legacy `clientJoinToken` |
| `client_profiles.firmSubOrgId` | Links buyer to enterprise |
| `client_profiles.invitedByEnpUserId` | Attribution only — not used for auto-assignment today |
| `enp_profiles.subOrgId` | ENP membership in firm |
| `enp_profiles.clientJoinToken` | Per-ENP reusable client join QR |
| `firm_client_invites` | Email + pending QR invites |
| `legal_template_forms`, `legal_template_fields`, `legal_template_render_jobs` | Template + render pipeline |
| `document_review_requests` | Pre-notarization document queue with ENP assignment |
| `appointments` | Direct booking with `enpUserId` |

### Backend modules

| Module | Path | Reuse |
|--------|------|-------|
| Firm client invite | `apps/backend/src/modules/v1/firm-client-invite/` | Join buyer to `firmSubOrgId` |
| Legal templates | `apps/backend/src/modules/v1/legal-templates/` | `prepareRenderedDocument()` |
| Document review | `apps/backend/src/modules/v1/document-review-requests/` | Create review with pre-assigned ENP + PDF |
| Appointments | `apps/backend/src/modules/v1/appointments/` | Alternative downstream |
| Firm scope | `apps/backend/src/modules/v1/sub-orgs/lib/firm-scope.ts` | `assertSameFirmOrIndependent` |
| Tenant admin scope | `apps/backend/src/modules/v1/admin/lib/tenant-admin-scope.ts` | `tenantSubOrgIds(ctx)` |

### Frontend

| Component | Path | Reuse |
|-----------|------|-------|
| Firm join UI | `apps/web/features/firm-client-invite/` | Join form patterns |
| QR canvas | `apps/web/features/appointments/components/meeting/meeting-payment-qr.tsx` | QR display |
| Multi-step form | `apps/web/features/home/enp-partner-network-content.tsx` | Step wizard pattern |
| Admin shell | `apps/web/features/navigation/components/admin-sidebar-shell.tsx` | Nav for `sub_org_admin` |
| Deed of sale editor | `apps/web/features/legal-templates/components/deed-of-absolute-sale-editor.tsx` | Reference for motorcycle fields |

### Gaps (what we build)

- No `enterprise_intake_*` tables
- No sub-org admin UI for employee QR management
- No public `/join/intake/{token}` route
- No server-side pipeline connecting join → render → ENP assign → document review
- No employee attribution without platform accounts

---

## Target Behavior

1. **One active workflow per sub-org** (MVP). Admin configures template, form fields, ENP assignment strategy, document metadata.
2. **Many employee QR tokens per sub-org.** Each has a human-readable `employeeLabel` (e.g. "Maria — Showroom A"). Revocable without affecting other tokens.
3. **Public resolve** returns enterprise branding + form schema + employee label — no auth required.
4. **Submit requires authenticated client.** Pipeline runs atomically: join firm → validate form → render doc → assign ENP → create document review.
5. **Firm clients cannot use open pool** — existing rule requires targeted ENP when `firmSubOrgId` is set. Auto-assignment satisfies this.
6. **Employee label stored on submission** for admin reporting; no employee user records created.

---

## User Journeys

### Journey A — Sub-org admin sets up intake

```mermaid
flowchart LR
    A[Login as sub_org_admin] --> B[Open Admin / Intake]
    B --> C[Configure workflow]
    C --> D[Select template and fields]
    D --> E[Pick default ENP]
    E --> F[Save workflow]
    F --> G[Generate employee QR]
    G --> H[Enter employee label]
    H --> I[Print or copy QR link]
    I --> J[Give QR to employee]
```

### Journey B — Buyer at dealership

```mermaid
flowchart LR
    A[Scan employee QR] --> B[Welcome page with enterprise branding]
    B --> C{Has account?}
    C -->|No| D[Register]
    C -->|Yes| E[Sign in]
    D --> F[Fill intake form]
    E --> F
    F --> G[Review summary]
    G --> H[Submit]
    H --> I[Document rendered]
    I --> J[Assigned to ENP]
    J --> K[Confirmation + link to review status]
```

### Journey C — ENP receives intake

```mermaid
flowchart LR
    A[Socket notification] --> B[Open document review]
    B --> C[Review pre-filled PDF]
    C --> D[Send quote or approve QuickSign]
    D --> E[Buyer pays]
    E --> F[Notarization session]
```

---

## System Architecture

```mermaid
flowchart TB
    subgraph admin [SubOrgAdmin]
        AdminUI[Admin Intake Page]
    end

    subgraph public [Public]
        IntakePage["/join/intake/token"]
    end

    subgraph backend [Backend]
        EIS[EnterpriseIntakeService]
        FCI[FirmClientInviteService]
        LTS[LegalTemplatesService]
        DRS[DocumentReviewRequestsService]
    end

    subgraph db [PostgreSQL]
        WF[enterprise_intake_workflows]
        TOK[enterprise_intake_tokens]
        SUB[enterprise_intake_submissions]
        CP[client_profiles]
        FO[file_objects]
        DRR[document_review_requests]
    end

    AdminUI --> EIS
    IntakePage --> EIS
    EIS --> WF
    EIS --> TOK
    EIS --> SUB
    EIS --> FCI
    EIS --> LTS
    EIS --> DRS
    FCI --> CP
    LTS --> FO
    DRS --> DRR
```

### Module layout

```
apps/backend/src/modules/v1/enterprise-intake/
├── enterprise-intake.module.ts
├── enterprise-intake.controller.ts
├── enterprise-intake.service.ts
├── enterprise-intake.service.spec.ts
└── lib/
    ├── intake-token.ts          # token generation (mirror firm-client-invite)
    ├── resolve-enp.ts           # designated / round-robin / open_pool
    └── map-form-to-template.ts  # field key mapping + prefill from sub-org
```

```
apps/web/features/enterprise-intake/
├── api/
│   └── enterprise-intake.hooks.ts
├── components/
│   ├── admin-intake-workflow-form.tsx
│   ├── admin-intake-tokens-table.tsx
│   ├── admin-intake-qr-card.tsx
│   ├── admin-intake-submissions-table.tsx
│   ├── intake-welcome-step.tsx
│   ├── intake-auth-step.tsx
│   ├── intake-form-step.tsx
│   ├── intake-review-step.tsx
│   └── intake-confirmation-step.tsx
└── lib/
    └── intake-form-schema.ts    # client-side validation mirroring contract
```

---

## Data Model

### Table: `enterprise_intake_workflows`

One row per sub-org (unique on `sub_org_id` where not deleted).

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | `gen_random_uuid()` |
| `sub_org_id` | text FK → `sub_orgs.id` | UNIQUE (one active workflow) |
| `legal_template_form_id` | text FK → `legal_template_forms.id` | Template to render |
| `default_enp_user_id` | text FK → `users.id` nullable | For `designated` strategy |
| `enp_assignment_strategy` | text | `designated` \| `round_robin` \| `open_pool` |
| `fields_json` | jsonb | Ordered field definitions (see below) |
| `document_title` | text | e.g. "Motorcycle Deed of Absolute Sale" |
| `notarization_type` | text | From `AppointmentNotarizationTypeEnum` |
| `enp_document_type_ids_json` | jsonb | Default ENP service types for quoting |
| `downstream_kind` | text | `document_review` \| `appointment` (MVP: `document_review`) |
| `is_active` | boolean | default true |
| `created_at`, `updated_at` | timestamp | |

**`fields_json` shape:**

```typescript
interface IntakeFieldDefinition {
  key: string                    // maps to legal template placeholder
  label: string
  type: "text" | "textarea" | "date" | "number" | "select" | "phone"
  required: boolean
  placeholder?: string
  options?: string[]             // for select
  prefillFrom?: "sub_org_name" | "employee_label" | "today"
  section?: string               // UI grouping e.g. "Buyer", "Vehicle"
  sortOrder: number
}
```

### Table: `enterprise_intake_tokens`

Many rows per sub-org — one per employee QR.

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | |
| `sub_org_id` | text FK | |
| `workflow_id` | text FK → `enterprise_intake_workflows.id` | |
| `token` | text UNIQUE | Plaintext for QR URL (same pattern as `clientJoinToken`) |
| `employee_label` | text | Required, max 120 chars |
| `override_enp_user_id` | text FK nullable | Optional per-token ENP override |
| `created_by_user_id` | text FK → `users.id` | Sub-org admin |
| `revoked_at` | timestamp nullable | |
| `last_used_at` | timestamp nullable | |
| `use_count` | integer | default 0 |
| `created_at`, `updated_at` | timestamp | |

**Indexes:** `(sub_org_id)`, `(token)`, `(workflow_id)` where `revoked_at IS NULL`.

**Public URL:** `{PUBLIC_APP_URL}/join/intake/{token}`

### Table: `enterprise_intake_submissions`

Audit trail + status tracking per buyer transaction.

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | |
| `token_id` | text FK | |
| `sub_org_id` | text FK | |
| `workflow_id` | text FK | |
| `client_user_id` | text FK → `users.id` | |
| `employee_label` | text | Snapshot from token at submit time |
| `form_values_json` | jsonb | Submitted values |
| `rendered_file_object_id` | text FK → `file_objects.id` nullable | |
| `assigned_enp_user_id` | text FK nullable | |
| `document_review_request_id` | text FK nullable | |
| `appointment_id` | text FK nullable | |
| `status` | text | See state machine below |
| `error_message` | text nullable | If pipeline partial failure |
| `created_at`, `updated_at` | timestamp | |

**Submission status state machine:**

```
submitted → document_ready → assigned → completed
                ↓
             failed (with error_message)
```

- `submitted`: row created, pipeline started
- `document_ready`: template rendered, file stored
- `assigned`: ENP resolved, document review / appointment created
- `completed`: downstream notarization finished (optional webhook/update later)
- `failed`: pipeline error; admin can inspect

### Drizzle relations

Add to `packages/db/src/schema.ts` relations block:

- `enterpriseIntakeWorkflows.subOrg` → `subOrgs`
- `enterpriseIntakeTokens.workflow` → `enterpriseIntakeWorkflows`
- `enterpriseIntakeSubmissions.token`, `.client`, `.assignedEnp`, `.renderedFile`

---

## API Contracts

Location: `packages/contracts/src/modules/v1/enterprise-intake/`

Register in `packages/contracts/src/modules/v1/v1.contract.ts` under `enterpriseIntake`.

### Admin endpoints (auth: `sub_org_admin`, scoped to `ctx.subOrgIds`)

#### `GET /enterprise-intake/workflow`

Returns workflow for caller's sub-org (404 if not configured).

```typescript
EnterpriseIntakeWorkflowSchema = z.object({
  id: z.string(),
  subOrgId: z.string(),
  legalTemplateFormId: z.string(),
  legalTemplateTitle: z.string(),
  defaultEnpUserId: z.string().nullable(),
  defaultEnpName: z.string().nullable(),
  enpAssignmentStrategy: z.enum(["designated", "round_robin", "open_pool"]),
  fields: z.array(IntakeFieldDefinitionSchema),
  documentTitle: z.string(),
  notarizationType: AppointmentNotarizationTypeEnum,
  enpDocumentTypeIds: z.array(z.string()),
  downstreamKind: z.enum(["document_review", "appointment"]),
  isActive: z.boolean(),
})
```

#### `PUT /enterprise-intake/workflow`

Create or update workflow. Validates:

- `subOrgId` in caller's scope
- `legalTemplateFormId` exists and is accessible
- `defaultEnpUserId` is certified ENP in same sub-org (when strategy is `designated`)
- `fields` keys match template placeholder keys (backend validation against `legal_template_fields`)

#### `GET /enterprise-intake/tokens`

List tokens for sub-org. Query: `?includeRevoked=false`.

```typescript
EnterpriseIntakeTokenSchema = z.object({
  id: z.string(),
  employeeLabel: z.string(),
  inviteUrl: z.string().url(),
  overrideEnpUserId: z.string().nullable(),
  overrideEnpName: z.string().nullable(),
  revokedAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  useCount: z.number().int(),
  createdAt: z.string(),
})
```

#### `POST /enterprise-intake/tokens`

Body: `{ employeeLabel: string, overrideEnpUserId?: string }`

Returns new token with `inviteUrl`.

#### `POST /enterprise-intake/tokens/{id}/revoke`

Sets `revoked_at`. Idempotent.

#### `GET /enterprise-intake/submissions`

Paginated list for admin dashboard.

```typescript
EnterpriseIntakeSubmissionSchema = z.object({
  id: z.string(),
  employeeLabel: z.string(),
  clientName: z.string(),
  clientEmail: z.string().email(),
  assignedEnpName: z.string().nullable(),
  status: z.enum(["submitted", "document_ready", "assigned", "completed", "failed"]),
  documentReviewRequestId: z.string().nullable(),
  createdAt: z.string(),
})
```

### Public endpoints

#### `GET /enterprise-intake/{token}/resolve`

No auth. Security: rate-limited.

```typescript
EnterpriseIntakeResolveSchema = z.object({
  token: z.string(),
  orgName: z.string(),
  photoUrl: z.string().nullable(),
  primaryColor: z.string().nullable(),
  employeeLabel: z.string(),
  documentTitle: z.string(),
  fields: z.array(IntakeFieldDefinitionSchema),
  requiresAuth: z.literal(true),
})
```

Errors: 404 invalid token, 410 revoked token, 503 workflow inactive.

#### `POST /enterprise-intake/{token}/submit`

Auth required (client session).

```typescript
EnterpriseIntakeSubmitSchema = z.object({
  token: z.string(),
  formValues: z.record(z.string(), z.unknown()),
})

EnterpriseIntakeSubmitResultSchema = z.object({
  submissionId: z.string(),
  orgName: z.string(),
  assignedEnpName: z.string(),
  documentReviewRequestId: z.string(),
  status: z.literal("assigned"),
  nextUrl: z.string(), // e.g. /book-appointments?tab=uploads
})
```

---

## Submit Pipeline

Single service method: `EnterpriseIntakeService.submit(token, formValues, ctx)`.

Execute in a DB transaction where possible; file render may be external.

### Step 1 — Validate token

```typescript
const tokenRow = await resolveActiveToken(token)
// throws NotFoundException | GoneException (revoked) | BadRequestException (inactive workflow)
await incrementTokenUsage(tokenRow.id)
```

### Step 2 — Ensure client profile + join firm

Extract reusable logic from `FirmClientInviteService.accept()` into a shared helper (or call package-internal method):

```typescript
await joinClientToFirm({
  userId: ctx.userId,
  firmSubOrgId: tokenRow.subOrgId,
  invitedByEnpUserId: assignedEnpPreview ?? null,
})
```

Rules (mirror firm-client-invite):

- Reject if email belongs to ENP
- Reject if client already in different firm
- Upsert `client_profiles.firmSubOrgId`

### Step 3 — Validate form values

- Required fields present
- Types match field definitions
- Keys are subset of template placeholders
- Apply prefills server-side (do not trust client for `sub_org_name`, `today`)

### Step 4 — Render document

```typescript
const rendered = await legalTemplatesService.prepareRenderedDocument(
  { formId: workflow.legalTemplateFormId, format: "pdf", values: mergedValues },
  systemContext // or buyer context with elevated read on template
)
const fileObject = await filesService.persistRenderedDocument({
  userId: ctx.userId,
  buffer: rendered.buffer,
  fileName: `${workflow.documentTitle}.pdf`,
})
```

Update submission: `status = document_ready`, `rendered_file_object_id = fileObject.id`.

### Step 5 — Resolve ENP

```typescript
const enpUserId = resolveEnp({
  strategy: workflow.enpAssignmentStrategy,
  defaultEnpUserId: workflow.defaultEnpUserId,
  tokenOverride: tokenRow.overrideEnpUserId,
  subOrgId: tokenRow.subOrgId,
})
// Validates: certified, same firm, not deleted
```

**Round-robin (Phase 2):** Track `last_assigned_enp_user_id` on workflow or use `use_count % enp_count`.

**Open pool (Phase 2):** Set `enpUserId = null` — only if product allows firm open pool for intake (conflicts with current firm rule requiring targeted ENP; **not recommended for MVP**).

### Step 6 — Create document review request

Internal call to `DocumentReviewRequestsService.create()` with:

```typescript
{
  enpId: enpUserId,
  title: workflow.documentTitle,
  note: `Enterprise intake via ${tokenRow.employeeLabel}`,
  notarizationType: workflow.notarizationType,
  documentTypeIds: workflow.enpDocumentTypeIds,
  files: [{ fileObjectId: renderedFile.id, displayName: workflow.documentTitle }],
}
```

**KYC note:** Document review create currently requires KYC + government ID. For intake MVP, either:

- **Option A (recommended):** Defer KYC to before submit — intake form step includes "Complete identity verification" gate using existing HyperVerge flow.
- **Option B:** Add `source: "enterprise_intake"` bypass for firm-joined clients with admin attestation (higher risk — not recommended without legal sign-off).

Default plan: **Option A** — buyer must pass existing `assertProfileKycVerified` and `assertGovernmentIdAllowsNotarialActs` before submit button enables.

### Step 7 — Finalize submission + notify

```typescript
await updateSubmission({
  status: "assigned",
  assignedEnpUserId: enpUserId,
  documentReviewRequestId: review.id,
})
events.emitToUser(enpUserId, "enterprise-intake:assigned", { submissionId, clientId })
// Phase 2: email buyer + ENP via transactional templates
```

---

## Frontend — Admin Console

### Route

`apps/web/app/(admin)/admin/intake/page.tsx`

- Gate: `profile.role === "sub_org_admin"` (same pattern as `admin/tokens/page.tsx`)
- Metadata title: "Enterprise intake"

### Layout — three tabs

#### Tab 1: Workflow configuration

- Template picker: list forms available to sub-org (built-in + uploaded DOCX forms linked to member ENPs)
- Field editor: reorder, toggle required, map to template keys (read-only keys from template; admin sets labels/sections)
- ENP assignment: radio `Designated ENP` (dropdown of certified ENPs in sub-org) | `Round robin` (disabled in MVP with tooltip)
- Document settings: title, notarization type, ENP document type multi-select
- Save button → `useUpsertEnterpriseIntakeWorkflowMutation`

#### Tab 2: Employee QR codes

- Form: employee label input + optional ENP override + "Generate QR"
- Table: label, created date, use count, last used, status (active/revoked), actions (copy link, show QR modal, revoke)
- QR modal: `MeetingPaymentQrCanvas` + print-friendly CSS (`@media print`)
- Empty state: "Configure workflow first"

#### Tab 3: Submissions (Phase 1 basic / Phase 2 full)

- Table: date, employee label, buyer name, ENP, status, link to document review
- Filter by status, date range, employee label

### Navigation

Add to `admin-sidebar-shell.tsx` for `sub_org_admin`:

```typescript
{ href: "/admin/intake", label: "Enterprise intake", icon: QrCode }
```

---

## Frontend — Public Intake

### Route

`apps/web/app/(public)/join/intake/[token]/page.tsx`

- `generateMetadata` from resolve (org name)
- Noindex in sitemap
- Suspense boundary + error boundary for invalid/revoked tokens

### Component: `EnterpriseIntakeJoinContent`

Multi-step wizard with progress indicator (5 steps):

| Step | Component | Notes |
|------|-----------|-------|
| 1 Welcome | `IntakeWelcomeStep` | Org logo, name, "Invited by {employeeLabel}", document title |
| 2 Account | `IntakeAuthStep` | If session exists, skip; else login/register tabs |
| 3 Identity | `IntakeIdentityStep` | KYC + gov ID gates (reuse existing profile verification components) |
| 4 Form | `IntakeFormStep` | Dynamic fields from resolve; sections; validation |
| 5 Review | `IntakeReviewStep` | Read-only summary |
| 6 Done | `IntakeConfirmationStep` | ENP name, link to `/book-appointments?tab=uploads` |

**State:** React `useState` for step + form values; persist draft to `sessionStorage` keyed by token (clear on submit).

**Hooks:** `useEnterpriseIntakeResolveQuery(token)`, `useEnterpriseIntakeSubmitMutation()`

---

## ENP Assignment

### MVP: Designated ENP

Sub-org admin selects one certified ENP in workflow config. All intakes route to that ENP unless token has `overrideEnpUserId`.

Validation at workflow save:

```sql
SELECT user_id FROM enp_profiles
WHERE sub_org_id = :subOrgId
  AND certificate_status = 'certified'
  AND user_id = :defaultEnpUserId
```

### Phase 2: Round-robin

`resolve-enp.ts`:

1. Load all certified ENPs for sub-org ordered by `user_id`
2. Read `workflow.last_round_robin_enp_user_id`
3. Pick next in circular list
4. Update workflow pointer in same transaction as submission

### Attribution without employee accounts

| Data point | Storage |
|------------|---------|
| Which employee's QR was scanned | `enterprise_intake_submissions.employee_label` |
| Which ENP was assigned | `assigned_enp_user_id` |
| Buyer firm membership | `client_profiles.firm_sub_org_id` |
| ENP invite attribution (optional) | `client_profiles.invited_by_enp_user_id` = designated ENP |

Admin reporting query:

```sql
SELECT employee_label, COUNT(*) AS sales_count
FROM enterprise_intake_submissions
WHERE sub_org_id = :id AND status = 'assigned'
GROUP BY employee_label
ORDER BY sales_count DESC
```

---

## Document Template Strategy

### MVP default: Built-in deed of absolute sale

Start with `deed-of-absolute-sale` built-in form. Extend field definitions for motorcycle-specific placeholders.

### Motorcycle dealership field mapping

| Intake field (key) | Template placeholder | Section |
|--------------------|---------------------|---------|
| `buyer_name` | buyerName | Buyer |
| `buyer_address` | buyerAddress | Buyer |
| `buyer_id_type` | buyerIdType | Buyer |
| `buyer_id_number` | buyerIdNumber | Buyer |
| `seller_name` | sellerName | Seller (prefill: sub_org_name) |
| `vehicle_make` | vehicleMake | Vehicle |
| `vehicle_model` | vehicleModel | Vehicle |
| `vehicle_year` | vehicleYear | Vehicle |
| `engine_number` | engineNumber | Vehicle |
| `chassis_number` | chassisNumber | Vehicle |
| `plate_number` | plateNumber | Vehicle |
| `purchase_price` | considerationAmount | Sale |
| `date_of_sale` | dateOfSale | Sale (prefill: today) |

Built-in deed editor may need new optional fields added to `DeedOfAbsoluteSaleData` and `pdf-export.ts` — **or** enterprise uploads custom DOCX with these placeholders via existing legal template upload (preferred for per-dealership branding).

### Custom DOCX path (enterprise-specific)

1. Sub-org ENP uploads dealership deed DOCX with `{{buyer_name}}` etc.
2. Admin workflow selects that `legal_template_form_id`
3. Intake form fields must match extracted placeholder keys from upload

---

## Security & Tenancy

| Concern | Mitigation |
|---------|------------|
| Token guessing | 24-byte base64url tokens (~192 bits); same as firm invite |
| Revoked QR | Return HTTP 410; do not leak org name |
| Admin scope | All mutations check `tenantSubOrgIds(ctx)` |
| Cross-firm ENP assign | Validate `enp_profiles.subOrgId === token.subOrgId` |
| File access | Rendered PDF owned by buyer; ENP access via document review tenancy |
| Public resolve rate limit | Apply existing public endpoint rate limiter |
| Submit rate limit | Per-user + per-token limits |
| PII in form_values_json | Encrypted at rest (PostgreSQL); admin access scoped to sub-org |
| CSRF | oRPC session cookies + standard Better Auth protections |

---

## Error States & Edge Cases

| Scenario | Behavior |
|----------|----------|
| Invalid token | 404, friendly "Link not found" page |
| Revoked token | 410, "This link is no longer active" |
| Workflow inactive | 503 on resolve, admin must reactivate |
| Buyer is ENP email | 400 on submit, same as firm invite |
| Buyer in different firm | 400, "Already registered with another organization" |
| Template render failure | Submission `status=failed`, admin notified, buyer sees retry/support message |
| No certified ENP in sub-org | Block workflow activation; 503 on submit if ENP deactivated after config |
| Duplicate submit (double tap) | Idempotency key: `client_user_id + token_id` unique constraint or debounce |
| Session expired mid-form | Prompt re-login, restore draft from sessionStorage |
| KYC incomplete | Block step 5; redirect to identity verification |

---

## Testing Strategy

### Backend unit tests (`enterprise-intake.service.spec.ts`)

- Token resolve: valid, revoked, invalid
- Workflow CRUD: tenant scope enforcement
- Submit pipeline: mock legal templates + document review
- ENP resolution: designated, override, missing ENP
- Firm join conflicts: ENP email, wrong firm

### Backend integration

- Full submit with test DB: join + file + review row created
- Round-robin pointer advances (Phase 2)

### Frontend

- Intake wizard: step navigation, validation errors
- Admin: generate QR, revoke, copy link
- E2E (Phase 2): scan token URL → register → submit → ENP sees review

### Contract tests

- Zod schemas round-trip for resolve/submit payloads

---

## Implementation Tasks

### Task 1: Database schema

**Files:**
- Modify: `packages/db/src/schema.ts`
- Run: `pnpm db:generate` + `pnpm db:push`

- [ ] Add `enterpriseIntakeWorkflows`, `enterpriseIntakeTokens`, `enterpriseIntakeSubmissions` tables
- [ ] Add relations in schema relations block
- [ ] Add unique constraint on `enterprise_intake_workflows.sub_org_id`
- [ ] Add unique constraint on `(client_user_id, token_id)` for idempotency on submissions

### Task 2: Contracts

**Files:**
- Create: `packages/contracts/src/modules/v1/enterprise-intake/enterprise-intake.schema.ts`
- Create: `packages/contracts/src/modules/v1/enterprise-intake/enterprise-intake.contract.ts`
- Modify: `packages/contracts/src/modules/v1/v1.contract.ts`

- [ ] Define all schemas from API Contracts section
- [ ] Wire admin + public routes
- [ ] Export types

### Task 3: Backend module

**Files:**
- Create: `apps/backend/src/modules/v1/enterprise-intake/*`
- Modify: `apps/backend/src/modules/v1/app.module.ts`
- Create: `apps/backend/src/modules/v1/enterprise-intake/lib/intake-token.ts`
- Create: `apps/backend/src/modules/v1/enterprise-intake/lib/resolve-enp.ts`

- [ ] Implement workflow CRUD
- [ ] Implement token CRUD + revoke
- [ ] Implement public resolve
- [ ] Implement submit pipeline (Steps 1–7)
- [ ] Extract `joinClientToFirm` helper from firm-client-invite (minimal refactor)
- [ ] Unit tests

### Task 4: Admin UI

**Files:**
- Create: `apps/web/app/(admin)/admin/intake/page.tsx`
- Create: `apps/web/features/enterprise-intake/**`
- Modify: `apps/web/features/navigation/components/admin-sidebar-shell.tsx`

- [ ] Workflow configuration tab
- [ ] Employee QR tab with generate/revoke/print
- [ ] Basic submissions list
- [ ] TanStack Query hooks

### Task 5: Public intake UI

**Files:**
- Create: `apps/web/app/(public)/join/intake/[token]/page.tsx`
- Create: intake wizard components

- [ ] Resolve + error pages (404/410)
- [ ] Multi-step wizard with KYC gate
- [ ] Dynamic form from workflow fields
- [ ] Submit + confirmation

### Task 6: Notifications (Phase 2)

- [ ] Socket event to assigned ENP
- [ ] Email template `enterprise_intake_assigned` for ENP
- [ ] Email template `enterprise_intake_confirmation` for buyer

### Task 7: Polish (Phase 2)

- [ ] Round-robin ENP assignment
- [ ] Printable branded QR cards
- [ ] Submissions analytics dashboard
- [ ] Bulk QR generation from CSV

---

## File Inventory

### Create

| Path | Purpose |
|------|---------|
| `packages/contracts/src/modules/v1/enterprise-intake/enterprise-intake.schema.ts` | Zod schemas |
| `packages/contracts/src/modules/v1/enterprise-intake/enterprise-intake.contract.ts` | oRPC routes |
| `apps/backend/src/modules/v1/enterprise-intake/enterprise-intake.module.ts` | NestJS module |
| `apps/backend/src/modules/v1/enterprise-intake/enterprise-intake.controller.ts` | HTTP handlers |
| `apps/backend/src/modules/v1/enterprise-intake/enterprise-intake.service.ts` | Business logic |
| `apps/backend/src/modules/v1/enterprise-intake/enterprise-intake.service.spec.ts` | Tests |
| `apps/backend/src/modules/v1/enterprise-intake/lib/intake-token.ts` | Token crypto |
| `apps/backend/src/modules/v1/enterprise-intake/lib/resolve-enp.ts` | ENP picker |
| `apps/backend/src/modules/v1/enterprise-intake/lib/map-form-to-template.ts` | Value mapping |
| `apps/backend/src/modules/v1/firm-client-invite/lib/join-client-to-firm.ts` | Shared join helper (extracted) |
| `apps/web/features/enterprise-intake/api/enterprise-intake.hooks.ts` | Query hooks |
| `apps/web/features/enterprise-intake/components/*.tsx` | UI components |
| `apps/web/app/(admin)/admin/intake/page.tsx` | Admin route |
| `apps/web/app/(public)/join/intake/[token]/page.tsx` | Public route |

### Modify

| Path | Change |
|------|--------|
| `packages/db/src/schema.ts` | 3 new tables + relations |
| `packages/contracts/src/modules/v1/v1.contract.ts` | Register contract |
| `apps/backend/src/modules/v1/app.module.ts` | Import module |
| `apps/backend/src/modules/v1/firm-client-invite/firm-client-invite.service.ts` | Use shared join helper |
| `apps/web/features/navigation/components/admin-sidebar-shell.tsx` | Nav link |
| `apps/web/app/sitemap.ts` | Exclude `/join/intake/*` |

### Reuse (do not fork)

| Module | Entry point |
|--------|-------------|
| Firm join | `FirmClientInviteService.accept()` → extract helper |
| Template render | `LegalTemplatesService.prepareRenderedDocument()` |
| Document review | `DocumentReviewRequestsService.create()` |
| QR display | `MeetingPaymentQrCanvas` |
| KYC gates | `assertProfileKycVerified`, `assertGovernmentIdAllowsNotarialActs` |
| Firm pairing | `assertSameFirmOrIndependent()` |
| Tenant scope | `tenantSubOrgIds()` |

---

## Phase Roadmap

### Phase 1 — MVP (ship first)

- Schema + contracts + backend module
- Admin: workflow config + employee QR generate/revoke
- Public: full intake wizard with KYC gate
- Submit → document review with designated ENP
- Socket notification to ENP

**Exit criteria:** Dealership admin can generate QR, buyer can scan → fill form → submit → ENP sees document review with pre-filled PDF.

### Phase 2 — Operations

- Submissions dashboard with filters
- Printable branded QR cards
- Round-robin ENP assignment
- Email notifications
- Idempotency hardening

### Phase 3 — Enterprise scale

- Webhook on submission (`POST {enterprise_webhook_url}`)
- Bulk QR generation (CSV upload of employee names)
- Per-dealership custom DOCX template onboarding wizard
- ERP/DMS integration docs

---

## Open Decisions

| # | Decision | MVP default | Notes |
|---|----------|-------------|-------|
| 1 | Post-submit downstream | Document review | ENP validates doc before meeting; safer for regulated notarization |
| 2 | Template source | Built-in deed-of-absolute-sale + motorcycle fields | Custom DOCX supported via existing upload if admin selects it |
| 3 | KYC timing | Required before submit (Option A) | Matches existing document review gates |
| 4 | Open pool assignment | Not in MVP | Conflicts with firm client must pick ENP rule |
| 5 | Multiple workflows per sub-org | One workflow per sub-org | Simplify MVP; extend later for multiple doc types |

---

## Acceptance Criteria (MVP)

- [ ] Sub-org admin can configure intake workflow with template, fields, and designated ENP
- [ ] Sub-org admin can generate labeled employee QR codes and revoke them
- [ ] Buyer scanning `/join/intake/{token}` sees enterprise-branded welcome with employee label
- [ ] Buyer can register/login, complete KYC, fill dynamic form, and submit
- [ ] Submit joins buyer to firm, renders PDF, assigns ENP, creates document review request
- [ ] Assigned ENP receives realtime notification
- [ ] Admin can view submission list with employee attribution
- [ ] Revoked tokens return 410 and cannot submit
- [ ] All admin APIs enforce sub-org tenancy
- [ ] Unit tests cover submit pipeline and token validation
