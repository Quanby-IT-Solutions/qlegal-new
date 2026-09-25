# Sales-Prefilled Enterprise Form Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace public self-submission of the enterprise application with a sales-managed, prefilled, uniquely linked customer form where the authorized signatory name is always read-only and the remaining editable fields are configurable until product requirements are finalized.

**Architecture:** Keep the public `Talk to Sales` inquiry as the entry point. A user with the existing `sales` platform role creates a draft from an existing inquiry, fills it from the customer’s documents, selects the fields the customer may edit, and generates an opaque customer-facing link. The public link resolves a sanitized draft and submits only server-approved editable fields; the backend rejects attempts to change locked values, especially `signatoryFullName`, regardless of browser/UI behavior. A completed customer submission is final and is converted into the existing enterprise application record in the same transaction; superadmin retains oversight access.

**Tech Stack:** Next.js 16 App Router, React 19, TanStack Query, oRPC contracts with Zod, NestJS, Better Auth role guards, Drizzle ORM/PostgreSQL, Vitest, and Testing Library.

**Spec:** User request in the conversation: remove the public enterprise form; sales communicates with the prospect, pre-fills a form from received documents, sends a unique link, and makes some fields editable while the authorized signatory name is definitely non-editable.

## Global Constraints

- Enterprise prospects enter through the public sales inquiry flow, not the public enterprise application wizard.
- The customer-facing link must use an opaque, unguessable token; never expose a sequential lead/application ID as the secret.
- `signatoryFullName` is immutable from the customer link and must be enforced server-side.
- The editable-field policy must be data-driven so the final field list can change without changing the link protocol or database shape.
- Do not trust disabled/read-only controls in the browser; the API validates submitted keys and locked values.
- Reuse `@repo/contracts` for Zod input/output validation, `@repo/db` for schema/migrations, existing sales role guards, and direct imports (no application barrel files).
- Use pnpm commands only.
- Preserve existing submitted applications and document downloads during rollout; do not make historical records depend on the new draft/link tables.

## Review Focus

- A customer tampers with `signatoryFullName` or submits a field that sales marked locked; the backend rejects the request and persists no mutation. Test in the backend service/controller suite.
- A link is copied, replayed, revoked, expired, or submitted twice; the API returns the appropriate invalid/expired/already-submitted response and does not create duplicate applications. Test token lifecycle and submit transactions.
- The editable-field configuration omits a field, includes an unknown field, or changes after the customer has opened the link; the server applies the persisted policy and never accepts unknown/locked fields. Test contract and service validation.
- A sales user from an unauthorized role or a different tenant attempts to create/read/revoke a link; authorization fails and no token metadata is exposed. Test role guard and service scope behavior.
- Existing public routes, sitemap entries, and links still lead prospects to the old wizard; navigation tests verify that enterprise CTAs now point to `/talk-to-sales` and the old wizard is unreachable or redirects safely.

## Current Code Map

The implementation should follow these existing boundaries rather than introducing a parallel application stack:

- Public enterprise wizard: `apps/web/features/auth/register/components/enterprise-register-wizard.tsx`, selected by `apps/web/features/auth/components/auth-sign-in-card.tsx` for `?type=enterprise`.
- Public sales inquiry: `apps/web/app/(public)/talk-to-sales/page.tsx`, `apps/web/features/home/talk-to-sales-content.tsx`, and `apps/web/features/auth/register/components/enterprise-register-interest-form.tsx`.
- Sales detail UI: `apps/web/app/(sales)/sales/leads/[id]/page.tsx` and `apps/web/features/admin/components/admin-sales-lead-detail-content.tsx`.
- Existing completed application API: `packages/contracts/src/modules/v1/enterprise-applications/enterprise-applications.{schema,contract}.ts` and `apps/backend/src/modules/v1/enterprise-applications/*`.
- Sales inquiry API: `packages/contracts/src/modules/v1/sales-leads/*` and `apps/backend/src/modules/v1/sales-leads/*`.
- Existing enterprise application tables and documents: `packages/db/src/schema.ts` and the `20260915200000_enterprise_applications` migration.
- Existing role/scope patterns: `apps/backend/src/modules/v1/admin/admin.controller.ts`, `admin.service.ts`, `apps/backend/src/shared/guards/*`, and `apps/web/features/admin/api/admin.hooks.ts`.
- Existing sales-role behavior: `users.platformRole = "sales"` in `packages/db/src/schema.ts`, role resolution in `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.ts`, the authenticated `/sales` layout in `apps/web/app/(sales)/layout.tsx`, and `salesNavItems` in `apps/web/features/navigation/nav-config.ts`.
- Existing split to preserve: backend sales-lead endpoints already allow `sales` and `super_admin`; `/sales/leads` is the sales operator UI, while `/admin/sales-leads` is the superadmin oversight UI.

## Product Decisions to Confirm Before Execution

The plan can implement a safe default without waiting for every field decision, but these choices should be signed off before Task 2:

1. **Recommended MVP editable set:** every application field except `signatoryFullName`, signature/compliance fields, server-managed status/timestamps, and document metadata. If the customer must not sign or upload documents in this flow, those controls should be removed from the link form rather than treated as editable.
2. **Confirmed link behavior:** opaque link is accessible without an account, can be opened repeatedly while active, and can be submitted once. Sales can revoke or replace it.
3. **Confirmed ownership:** the `sales` platform role is the primary operator. Superadmin remains able to view/manage the same inquiries and prepared forms for oversight. One active link exists per prepared form; replacement revokes the previous link.
4. **Confirmed submission outcome:** customer submission is final; there is no post-submission sales approval state. The final application and link are marked submitted atomically.
5. **Required data answer:** should sales enter all existing wizard fields, or should the new sales-prepared form be a smaller subset? The implementation should use the existing field keys and a field registry so either choice is possible.

## File Structure and Interfaces

### New or modified backend/data files

- `packages/db/src/schema.ts`: add tables for sales-prepared enterprise drafts and unique links, including token hash, status, expiry/revocation, editable field keys, draft values, and timestamps; add indexes and relations/schema registration.
- `packages/db/src/migrations/20260921120000_sales_prefilled_enterprise_form/migration.sql`: create the new tables and indexes; do not rewrite historical `enterprise_applications` rows.
- `packages/contracts/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.schema.ts`: define field keys, draft/link status, sanitized public resolve output, sales create/update inputs, revoke/regenerate inputs, and customer submit input/output.
- `packages/contracts/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.contract.ts`: expose sales-only draft/link operations plus anonymous resolve and submit operations.
- `packages/contracts/src/modules/v1/v1.contract.ts`: register the new contract namespace.
- `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.module.ts`: wire the feature.
- `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.controller.ts`: enforce sales roles for management routes and anonymous access only for resolve/submit.
- `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.service.ts`: implement draft creation, field-policy validation, secure token lifecycle, sanitized public resolution, and final submission transaction.
- `apps/backend/src/modules/v1/enterprise-prefilled-forms/lib/enterprise-form-fields.ts`: co-locate the field registry, server-managed/locked field sets, normalization, and validation helpers with the feature.
- `apps/backend/src/modules/v1/enterprise-applications/enterprise-applications.service.ts`: extract/reuse final application persistence or add a narrowly scoped method for converting a validated prepared draft into the existing application/document model.
- `apps/backend/src/modules/v1/v1.module.ts`: import the new feature module.

### New or modified web files

- `apps/web/features/enterprise-prefilled-forms/api/enterprise-prefilled-forms.hooks.ts`: typed TanStack Query hooks for sales draft/link operations and public resolve/submit.
- `apps/web/features/enterprise-prefilled-forms/components/sales-prefilled-enterprise-form.tsx`: sales-only editor for document-derived values and per-field editability.
- `apps/web/features/enterprise-prefilled-forms/components/customer-enterprise-form.tsx`: token page form that renders editable controls, displays locked values as read-only, validates locally, and submits once.
- `apps/web/features/enterprise-prefilled-forms/lib/enterprise-form-fields.ts`: presentation labels/order and field grouping; must not be the security source of truth.
- `apps/web/app/(public)/enterprise/application/[token]/page.tsx`: thin route wrapper for the customer link.
- `apps/web/features/admin/components/admin-sales-lead-detail-content.tsx`: add create/edit/send/revoke link controls and link status to the existing sales inquiry detail page.
- `apps/web/app/sitemap.ts`: remove old enterprise wizard URL and do not include tokenized customer links.
- `apps/web/features/auth/components/auth-sign-in-card.tsx`, `apps/web/features/auth/register/components/enterprise-register-wizard.tsx`, and the enterprise CTAs/FAQ files: remove or redirect the public wizard path and route enterprise prospects to `/talk-to-sales`.

### Tests and docs

- Contract schema tests beside the new contract schema.
- Backend service/controller tests beside the new module, including token, authorization, tampering, replay, and conversion cases.
- Web component tests for sales configuration, read-only signatory name, public link states, and successful submission.
- Update any existing enterprise registration/home tests that assert the old wizard route or copy.
- Add an operator-facing note under `apps/backend/docs/` documenting token lifecycle, expiration/revocation, and the editable-field policy.

---

## Task 1: Lock the Product/Data Contract Before Coding

**Files:**
- Create: `docs/superpowers/specs/2026-09-21-sales-prefilled-enterprise-form.md`

**Interfaces:**
- Produces the final field-key list, lock/edit rules, link lifecycle, submission status transition, and migration/rollout decisions consumed by every later task.

- [ ] Write the field matrix using the existing application keys. At minimum include `signatoryFullName` as `locked`; classify signature, accepted terms, uploaded documents, and server-managed fields explicitly instead of allowing them to fall through to a default.
- [ ] Define the default status flow: `draft` → `sent`/`active` → `submitted`, with `revoked` and `expired` terminal link states. Because customer submission is final, do not add a sales approval state between `submitted` and the final application.
- [ ] Define whether the customer may submit without authentication. The recommended default is anonymous token access because the requested communication model is a link sent by sales; if authentication is required, add it to the spec before implementation and include redirect/session handling.
- [ ] Define whether the customer submission creates a new `enterprise_applications` row or updates a draft-backed row. The recommended approach is a new prepared-draft row followed by one conversion transaction into the existing completed application table, with no later sales approval step.
- [ ] Record decisions in the spec so implementation does not infer editable fields from UI state.

## Task 2: Add Database Tables and Field Registry

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/20260921120000_sales_prefilled_enterprise_form/migration.sql`
- Create: `apps/backend/src/modules/v1/enterprise-prefilled-forms/lib/enterprise-form-fields.ts`
- Test: `apps/backend/src/modules/v1/enterprise-prefilled-forms/lib/enterprise-form-fields.spec.ts`

**Interfaces:**
- Produces `ENTERPRISE_FORM_FIELD_KEYS`, `LOCKED_CUSTOMER_FIELD_KEYS`, `SERVER_MANAGED_FIELD_KEYS`, `normalizePreparedValues()`, and `validateEditableFieldKeys()` for contracts and service code.
- Produces tables with a foreign key to `sales_leads` and a unique active-link/token-hash constraint.

- [ ] Add a `sales_prepared_enterprise_forms` table keyed by UUID/text ID with `salesLeadId`, `valuesJson`, `editableFieldKeysJson`, `status`, `submittedApplicationId`, `createdByUserId`, `updatedByUserId`, `createdAt`, `updatedAt`, and `submittedAt`.
- [ ] Add a separate `sales_prepared_enterprise_links` table with `id`, `preparedFormId`, `tokenHash`, `expiresAt`, `revokedAt`, `lastOpenedAt`, `submittedAt`, `createdByUserId`, and timestamps. Store only a hash at rest; the raw token is returned once when generated.
- [ ] Add indexes for sales lead, prepared form status, token hash, expiry, and submitted application ID. Enforce one active link per prepared form in application logic plus a partial unique index if supported by the project’s migration style.
- [ ] Register tables in both schema objects used by this repository and add relations following the existing `defineRelations` conventions.
- [ ] Implement field registry tests proving the signatory name is always locked, unknown keys are rejected, and the default editable set is deterministic.
- [ ] Run the database schema/type generation command required by this repo and inspect the generated migration before proceeding.

## Task 3: Add Shared Contracts and Secure Token Helpers

**Files:**
- Create: `packages/contracts/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.schema.ts`
- Create: `packages/contracts/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.contract.ts`
- Modify: `packages/contracts/src/modules/v1/v1.contract.ts`
- Test: `packages/contracts/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.schema.test.ts`

**Interfaces:**
- Sales management: `getBySalesLead`, `createDraft`, `updateDraft`, `createLink`, `revokeLink`.
- Public: `resolve({ token })`, `submit({ token, formValues })`.
- Public resolve returns only fields needed by the customer form; it must not return token hashes, internal actor IDs, document contents, or the full sales lead record.

- [ ] Define a bounded `EnterprisePreparedFieldKeySchema` from the field registry-compatible keys and a `PreparedEnterpriseFormValuesSchema` with the existing enterprise application value types.
- [ ] Define separate management and public schemas so sales can read internal metadata while the anonymous route receives a sanitized snapshot.
- [ ] Define `createLink` output with the one-time raw `url` and link metadata; subsequent reads should return only the URL-safe route and status, never the raw token if the system does not persist it.
- [ ] Define submit output with prepared form ID, final enterprise application ID, sales lead ID, and a clear submitted status.
- [ ] Add schema tests for max lengths, invalid keys, missing required fields, and token bounds. The schema may reject obviously invalid input, but authoritative lock/edit validation remains in the service.
- [ ] Export the contract from the package entrypoint according to the existing contracts export pattern.

## Task 4: Implement Backend Sales Draft and Link Lifecycle

**Files:**
- Create: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.service.ts`
- Create: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.controller.ts`
- Create: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.module.ts`
- Modify: `apps/backend/src/modules/v1/v1.module.ts`
- Test: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.service.spec.ts`
- Test: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.controller.spec.ts`

**Interfaces:**
- Sales routes accept `QlegalSessionContext`/session actor and are restricted to the same sales roles already used by admin sales lead routes.
- Public routes accept only the opaque token and form values.

- [ ] Implement `getBySalesLead` with an ownership check through the sales lead ID and return the current draft, editability policy, and link status.
- [ ] Implement `createDraft` to validate that the lead exists, create a draft with normalized values, force `signatoryFullName` into the locked set, and use the existing field registry for all defaults.
- [ ] Implement `updateDraft` to merge only sales-provided values, validate all required application fields that sales claims are complete, reject unknown fields, and never permit the sales request to mark `signatoryFullName` editable.
- [ ] Implement `createLink` using cryptographically random bytes, store a SHA-256 token hash, revoke any prior active link for that draft, and return the full customer URL built from the validated public app URL.
- [ ] Implement `resolve` by hashing the supplied token, checking status/revocation/expiry/submission, recording `lastOpenedAt` without exposing sensitive fields, and returning the sanitized prepared values plus field editability.
- [ ] Implement `revokeLink` with sales authorization and idempotent behavior.
- [ ] Use `BadRequestException`, `NotFoundException`, `GoneException`, `ForbiddenException`, and `ConflictException` consistently so public errors do not leak internal lookup details.
- [ ] Add rate limiting to anonymous resolve/submit keyed by token and client IP, matching the existing `SlidingWindowRateLimitService` pattern used by public enterprise uploads.
- [ ] Test role rejection, missing lead, previous-link revocation, expiry, invalid token, token hash lookup, and signatory lock behavior.

## Task 5: Implement Tamper-Proof Customer Submission and Conversion

**Files:**
- Modify: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.service.ts`
- Modify: `apps/backend/src/modules/v1/enterprise-applications/enterprise-applications.service.ts`
- Test: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.service.spec.ts`
- Test: `apps/backend/src/modules/v1/enterprise-applications/enterprise-applications.service.spec.ts` (create this focused regression suite if it does not yet exist)

**Interfaces:**
- `submit({ token, formValues })` returns one final application ID and is idempotently rejected after the first successful submission.

- [ ] On submission, reload the prepared form and active link inside a transaction; do not trust values returned by a prior `resolve` request.
- [ ] Validate that every submitted key is in the persisted field policy, every locked field equals the stored draft value, and every required editable field is valid under the existing enterprise schemas.
- [ ] Reject an altered `signatoryFullName` with a generic validation error and leave the draft/link/application unchanged.
- [ ] Normalize strings/emails/phones using the same rules as `CreateEnterpriseApplicationSchema`; preserve typed arrays/booleans for deployment/training fields.
- [ ] Convert the validated snapshot into the existing `enterpriseApplications` and related document rows, preserving the relationship to the original `salesLeadId`; do not create a second sales lead.
- [ ] Update the link and prepared form to submitted in the same transaction and guard against duplicate submissions with row locking/conditional status updates.
- [ ] Decide and implement the compliance behavior from Task 1: either collect customer signature/terms/documents in this form, or mark those values as sales-managed/omitted and adjust the final application persistence accordingly. Do not silently create an invalid record with placeholder compliance data.
- [ ] Test a valid submission, tampered locked field, unknown field, missing required field, expired/revoked link, duplicate submit, and transaction rollback when final application creation fails.

## Task 6: Add Sales UI for Prefill, Field Policy, and Link Management

**Files:**
- Create: `apps/web/features/enterprise-prefilled-forms/api/enterprise-prefilled-forms.hooks.ts`
- Create: `apps/web/features/enterprise-prefilled-forms/components/sales-prefilled-enterprise-form.tsx`
- Create: `apps/web/features/enterprise-prefilled-forms/lib/enterprise-form-fields.ts`
- Modify: `apps/web/features/admin/components/admin-sales-lead-detail-content.tsx`
- Test: `apps/web/features/enterprise-prefilled-forms/components/sales-prefilled-enterprise-form.test.tsx`
- Test: existing admin sales detail tests or a focused new test for the link controls

**Interfaces:**
- Sales UI uses hooks backed by the new contract; it does not call the database or invent field security rules.
- The primary route is the existing `/sales/leads/[id]` portal used by users whose effective role is `sales`; the existing `/admin/sales-leads/[id]` page remains available to `super_admin` as an oversight path.

- [ ] Add a “Prepare enterprise form” section to the existing sales inquiry detail page for enterprise leads with no active prepared form.
- [ ] Make the control available from the `/sales/leads/[id]` route and verify the shared detail component does not accidentally depend on an admin-only page or role. Keep superadmin access through the existing admin route and backend `("sales", "super_admin")` authorization.
- [ ] Render all supported fields with values that sales can enter from the documents they received; show `signatoryFullName` as permanently read-only with copy explaining it came from the authorized-signatory documentation.
- [ ] Add an explicit per-field “Customer can edit” control for fields not in the immutable/server-managed sets. Default the control to the approved MVP editable set from Task 1.
- [ ] Display a clear warning when a sales user changes a field that the customer will not be allowed to edit, and validate the form before saving/generating a link.
- [ ] Add actions for save draft, generate/send link, copy link, revoke link, and generate replacement link. Show active/revoked/expired/submitted states and the last generated time.
- [ ] Do not send email automatically unless explicitly approved; initially make the link copyable so sales can send it through the existing communication channel. If email is required, add a separate notification task with an audited mail provider integration.
- [ ] Invalidate draft/link queries after mutations and preserve the existing status-update controls.
- [ ] Test that locked signatory name cannot be toggled, generated links render only after a successful mutation, revoke disables the action, and errors are displayed without losing unsaved sales values.

## Task 7: Add Public Tokenized Customer Form

**Files:**
- Create: `apps/web/app/(public)/enterprise/application/[token]/page.tsx`
- Create: `apps/web/features/enterprise-prefilled-forms/components/customer-enterprise-form.tsx`
- Modify: `apps/web/features/enterprise-prefilled-forms/api/enterprise-prefilled-forms.hooks.ts`
- Test: `apps/web/features/enterprise-prefilled-forms/components/customer-enterprise-form.test.tsx`

**Interfaces:**
- Page receives only `{ token: string }` and remains a thin App Router wrapper.
- Component consumes sanitized resolve data and submits through the public contract.

- [ ] Build loading, invalid, expired, revoked, already-submitted, and successful states with no sensitive data rendered when resolve fails.
- [ ] Render locked values as disabled/read-only fields with an explanatory label; specifically ensure `signatoryFullName` has no editable control and no hidden form value that can override the server copy.
- [ ] Render only fields marked editable by the resolved snapshot; use the existing enterprise field schemas/labels and preserve appropriate control types for phone, date, select, text, textarea, booleans, and arrays.
- [ ] Add local required-field validation and a final review step that visibly distinguishes locked values from customer-entered values.
- [ ] Submit exactly once from the UI, disable controls while pending, handle conflict/replay errors, and clear any local draft after success.
- [ ] Do not place the raw token in analytics events, logs, query keys sent to third parties, or error text.
- [ ] Test the locked signatory field, editable field changes, refresh/reopen behavior, submit success, and invalid-link messaging.

## Task 8: Remove Public Self-Submission and Update Navigation

**Files:**
- Modify: `apps/web/features/auth/components/auth-sign-in-card.tsx`
- Modify: `apps/web/features/auth/register/components/enterprise-register-wizard.tsx`
- Modify: `apps/web/app/(auth-full)/register/business/page.tsx`
- Modify: `apps/web/app/sitemap.ts`
- Modify: `apps/web/features/home/cta.tsx`
- Modify: `apps/web/features/home/problem.tsx`
- Modify: `apps/web/features/home/lib/faq-content.ts`
- Modify: related registration/home tests

**Interfaces:**
- Public enterprise discovery links point to `/talk-to-sales`.
- Existing old URLs redirect safely to `/talk-to-sales` or `/register` according to the product decision; they must not expose the old submit form.

- [ ] Remove the enterprise option that renders `EnterpriseRegisterWizard`, or replace it with a short sales-led explanation and a link to `/talk-to-sales`.
- [ ] Remove the old public application submit path from the visible web flow and ensure direct `/register?type=enterprise` access cannot submit the old wizard.
- [ ] Retain `EnterpriseRegisterInterestForm` or consolidate its copy into the canonical Talk to Sales flow, since it is the required sales-inquiry entry point.
- [ ] Change business CTAs, FAQ links, problem-section links, and sitemap entries from `register?type=enterprise` to `/talk-to-sales`; update metadata/copy to say sales will prepare the application.
- [ ] Keep the backend legacy submit endpoint during migration only if existing links must remain valid; otherwise deprecate it after data/backfill verification. In either case, prevent new public self-submission from the web application.
- [ ] Update tests that currently expect the enterprise wizard and add a regression test proving the enterprise CTA reaches Talk to Sales.

## Task 9: Align Sales-Role Ownership and Navigation

**Files:**
- Modify: `apps/web/app/(sales)/layout.tsx`
- Modify: `apps/web/app/(sales)/sales/leads/page.tsx`
- Modify: `apps/web/app/(sales)/sales/leads/[id]/page.tsx`
- Modify: `apps/web/features/navigation/nav-config.ts`
- Modify: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.controller.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.ts` only if the prepared-form endpoints are intentionally placed under the admin controller
- Test: `apps/web/app/(sales)/sales/leads/page.test.tsx`
- Test: `apps/web/app/(sales)/sales/leads/[id]/page.test.tsx`
- Test: `apps/backend/src/modules/v1/enterprise-prefilled-forms/enterprise-prefilled-forms.controller.spec.ts`

**Interfaces:**
- `sales` is the primary operator role; `super_admin` is an oversight/operator role.
- Backend management endpoints require `@Roles("sales", "super_admin")` and use the authenticated session actor for audit fields.

- [ ] Preserve the existing `users.platformRole = "sales"` → effective session role → `/sales` layout chain; do not create a second sales role or a separate permission flag for this feature.
- [ ] Ensure the `/sales` layout continues to reject non-sales users as it does today, while the superadmin uses `/admin/sales-leads` for oversight rather than relying on the sales layout.
- [ ] Keep “Sales inquiries” in `salesNavItems` and make the new “Prepare form” controls visible from the sales detail page; keep the existing superadmin admin navigation for oversight.
- [ ] Apply the same `sales`/`super_admin` role set to draft, link, revoke, and prepared-form read endpoints. Do not use the broader `admin` role unless product explicitly grants it later.
- [ ] Add authorization tests for `sales`, `super_admin`, `admin`, and ordinary client/ENP roles. Add page tests proving sales sees the workflow and non-sales does not.

## Task 10: Migration, Observability, and Rollout Controls

**Files:**
- Create: `apps/backend/docs/sales-prefilled-enterprise-form.md`
- Modify: relevant env/config files only if link TTL/rate-limit settings are introduced
- Test: migration/feature-flag behavior and end-to-end flow

**Interfaces:**
- Operators can identify prepared forms and links by sales lead/application ID without seeing raw tokens.

- [ ] Add configurable link TTL and anonymous rate-limit settings with runtime environment validation and documented defaults.
- [ ] Add structured logs/audit events for draft created, draft updated, link generated, link revoked, link resolved, submit rejected, and submit completed; redact token values and form contents from logs.
- [ ] Decide whether the feature needs a rollout flag. If so, gate the sales UI and old-route redirect independently so rollback does not delete data.
- [ ] Verify the migration against a copy/disposable database, including foreign keys, indexes, and historical enterprise application reads.
- [ ] Run a manual acceptance flow: create Talk to Sales inquiry → open sales lead → prepare draft with signatory name locked → generate link → open link in a clean browser → edit allowed fields → attempt locked-field tampering → submit → confirm one enterprise application appears on the same sales inquiry.
- [ ] Document the support procedure for replacing a link, correcting a sales-entered value, and handling a customer who opened an expired/revoked link.

## Verification Checklist

- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test` or the repository’s focused Vitest commands for contracts/backend/web tests
- [ ] Database migration applied successfully in a disposable environment
- [ ] Anonymous public resolve/submit works only with an active token
- [ ] Sales and superadmin can manage links; unauthorized roles cannot
- [ ] `signatoryFullName` cannot be edited through UI or direct API calls
- [ ] Unknown/locked fields cannot be smuggled into submission
- [ ] Duplicate submit cannot create duplicate enterprise applications
- [ ] Old public enterprise registration no longer offers a submit-capable form
- [ ] Existing sales inquiry detail and historical application/document views still work

## Self-Review

The plan covers the stated behavior across the public entry point, sales workflow, unique-link security, editable-field uncertainty, and final application persistence. The one intentional product dependency is compliance/signature/document handling: it must be decided before final conversion code because the existing `enterpriseApplications` table requires those values and should not receive fabricated placeholders. The plan keeps that decision isolated to Task 1 and Task 5 while allowing the rest of the workflow to proceed with a stable field-policy and token model.
