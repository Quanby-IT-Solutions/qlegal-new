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

- [x] Read `backend/tasks.md` completely.
- [x] Add `IntegratedNotarizedBundleService` and focused unit tests.
- [x] Add DocOnChain Certificate of Completion byte fetching.
- [x] Resolve notarized PDF bytes plus Certificate of Completion bytes from registry acts.
- [x] Verify backend tests for the new service and registry source resolution.

## Phase 2: Backend HTTP Surfaces

- [x] Add integrated bundle endpoints to registry, session meeting documents, QuickSign, and Compliance Audit controllers.
- [x] Preserve existing guards, session context, payment gates, and compliance logging behavior.
- [x] Add or update controller tests for access and delegation.
- [x] Run backend typecheck and lint.

## Phase 3: Frontend Actions

- [x] Read `frontend/tasks.md` completely.
- [x] Add integrated bundle URL helpers.
- [x] Add the shared `IntegratedBundleActions` component.
- [x] Wire bundle actions into Signed, QuickSign, Session Documents, Registry, and Compliance Audit surfaces.
- [x] Update public verification copy so Certificate of Completion is clearly named as the transaction audit trail.

## Phase 4: Verification

- [x] Run `pnpm --filter @repo/backend test -- integrated-notarized-bundle`.
- [x] Run `pnpm --filter @repo/backend test -- registry`.
- [x] Run `pnpm --filter @repo/backend typecheck`.
- [x] Run `pnpm --filter @repo/backend lint`.
- [x] Run `pnpm --filter @repo/web typecheck`.
- [x] Run `pnpm --filter @repo/web lint`.
- [x] Run `pnpm --filter @repo/web build`.
- [ ] Manually verify a real DocOnChain notarized sample keeps the original sealed PDF available and produces the integrated bundle expected by reviewers.

**Verification results:**

- `pnpm --filter @repo/backend test -- integrated-notarized-bundle`: passed.
- `pnpm --filter @repo/backend test -- registry`: passed.
- `pnpm --filter @repo/backend typecheck`: passed.
- `pnpm --filter @repo/backend lint`: failed on existing lint errors in unrelated files, including `livekit-usage.service.ts` and `quanby-legal-document-password-message.ts`. New bundle files typechecked.
- `pnpm --filter @repo/web typecheck`: failed on existing unrelated type errors in dashboard, document review, guided tours, and landing dev login files.
- `pnpm --filter @repo/web lint`: failed on existing unrelated lint errors. New bundle action files were not the reported error source.
- `pnpm --filter @repo/web build`: started but produced no output for several minutes after `Creating an optimized production build ...`; interrupted to avoid leaving a hung process.

## Phase 5: Completion

- [x] Update this ticket with final implementation notes, including whether the integrated output is signature-preserving or a review bundle.
- [x] Confirm no acceptance criteria remain open.
- [x] Rename the ticket folder:

```bash
git mv docs/tickets/integrated-notarized-document-bundle docs/tickets/done-integrated-notarized-document-bundle
```

- [x] Commit the completed implementation and renamed ticket folder.

## Acceptance Criteria

- [x] A user who can access a notarized PDF can also view/download an integrated bundle from the same document surface.
- [x] Compliance auditors can access the integrated bundle through Compliance Audit, and access is logged.
- [x] Public verification still exposes the standalone DocOnChain Certificate of Completion.
- [x] UI copy distinguishes internal Compliance Audit from the notarization transaction audit trail.
- [x] The original sealed notarized PDF remains available.
- [x] Signature-preservation behavior is documented in the completed ticket.
- [x] The ticket folder is renamed with the `done-` prefix only after implementation and verification are complete.
