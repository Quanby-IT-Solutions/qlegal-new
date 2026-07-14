# Integrated Notarized Document Bundle Execution Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement an integrated notarized document bundle that combines the notarized document, transaction audit trail, and notarial certificate into one downloadable review artifact.

**Architecture:** Keep the existing sealed notarized PDF and Certificate of Completion endpoints intact. Add a backend bundle service that assembles or retrieves an integrated review artifact, expose it through the same access-controlled HTTP surfaces, then add frontend actions next to existing notarized PDF actions.

**Tech Stack:** NestJS 11, oRPC contracts where metadata is needed, Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui, DocOnChain adapter, existing `pdf-lib` dependency with signature-preservation constraints.

## Global Constraints

- Use `pnpm`, never npm or yarn.
- Do not create barrel files in `apps/`.
- Co-locate app-local types with the code that uses them.
- Keep `app/` route files routing-only; frontend business logic belongs in `features/`.
- Preserve the current sealed notarized PDF and Certificate of Completion flows.
- Do not call Compliance Audit the notarization transaction audit trail.
- Do not re-save DocOnChain sealed PDFs in a way that invalidates signatures without clearly labeling the output as a review bundle and preserving access to the authoritative sealed PDF.
- When fully implemented and verified, rename `docs/tickets/integrated-notarized-document-bundle` to `docs/tickets/done-integrated-notarized-document-bundle`.

---

## Phase 1: Backend Source Resolution

- [ ] Read `backend/tasks.md` completely.
- [ ] Add `IntegratedNotarizedBundleService` and focused unit tests.
- [ ] Add DocOnChain Certificate of Completion byte fetching.
- [ ] Resolve notarized PDF bytes plus Certificate of Completion bytes from registry acts.
- [ ] Verify backend tests for the new service and registry source resolution.

## Phase 2: Backend HTTP Surfaces

- [ ] Add integrated bundle endpoints to registry, session meeting documents, QuickSign, and Compliance Audit controllers.
- [ ] Preserve existing guards, session context, payment gates, and compliance logging behavior.
- [ ] Add or update controller tests for access and delegation.
- [ ] Run backend typecheck and lint.

## Phase 3: Frontend Actions

- [ ] Read `frontend/tasks.md` completely.
- [ ] Add integrated bundle URL helpers.
- [ ] Add the shared `IntegratedBundleActions` component.
- [ ] Wire bundle actions into Signed, QuickSign, Session Documents, Registry, and Compliance Audit surfaces.
- [ ] Update public verification copy so Certificate of Completion is clearly named as the transaction audit trail.

## Phase 4: Verification

- [ ] Run `pnpm --filter @repo/backend test -- integrated-notarized-bundle`.
- [ ] Run `pnpm --filter @repo/backend test -- registry`.
- [ ] Run `pnpm --filter @repo/backend typecheck`.
- [ ] Run `pnpm --filter @repo/backend lint`.
- [ ] Run `pnpm --filter @repo/web typecheck`.
- [ ] Run `pnpm --filter @repo/web lint`.
- [ ] Run `pnpm --filter @repo/web build`.
- [ ] Manually verify a real DocOnChain notarized sample keeps the original sealed PDF available and produces the integrated bundle expected by reviewers.

## Phase 5: Completion

- [ ] Update this ticket with final implementation notes, including whether the integrated output is signature-preserving or a review bundle.
- [ ] Confirm no acceptance criteria remain open.
- [ ] Rename the ticket folder:

```bash
git mv docs/tickets/integrated-notarized-document-bundle docs/tickets/done-integrated-notarized-document-bundle
```

- [ ] Commit the completed implementation and renamed ticket folder.

## Acceptance Criteria

- [ ] A user who can access a notarized PDF can also view/download an integrated bundle from the same document surface.
- [ ] Compliance auditors can access the integrated bundle through Compliance Audit, and access is logged.
- [ ] Public verification still exposes the standalone DocOnChain Certificate of Completion.
- [ ] UI copy distinguishes internal Compliance Audit from the notarization transaction audit trail.
- [ ] The original sealed notarized PDF remains available.
- [ ] Signature-preservation behavior is documented in the completed ticket.
- [ ] The ticket folder is renamed with the `done-` prefix only after implementation and verification are complete.

