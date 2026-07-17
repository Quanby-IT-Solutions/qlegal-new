# Integrated Notarized Document Bundle Ticket

**Status:** Implemented

**Goal:** Add a downloadable integrated PDF package that presents the notarized document, DocOnChain transaction audit trail, and electronic notarial certificate in one review artifact.

**Reviewer Ask:** Confirm/support an integrated notarized document consisting of:

1. Page 1+: notarized document
2. Next page(s): audit trail covering the entire notarization transaction
3. Final page(s): notarial certificate

**Current State:** The platform already has two related but separate audit concepts:

- Compliance Audit is an internal/admin data-sharing and access-log console.
- DocOnChain Certificate of Completion is the customer-facing transaction audit trail available from document verification.

**Implementation Position:** Do not replace Compliance Audit. Build an integrated bundle workflow around the existing notarized PDF plus DocOnChain Certificate of Completion/audit artifact, while preserving the existing sealed notarized PDF and certificate downloads.

**Important Constraint:** Existing code warns not to re-save DocOnChain sealed PDFs with `pdf-lib` because that can break signatures. The implementation must either use a signature-preserving external assembly approach verified with real signed PDFs, or explicitly label the output as an integrated review bundle while keeping the original sealed PDF available as the legally authoritative signed file.

## Final Implementation Notes

- Added backend integrated bundle generation as a review-copy PDF that appends the DocOnChain Certificate of Completion/audit artifact after the notarized PDF.
- Preserved all existing sealed notarized PDF and standalone Certificate of Completion endpoints.
- Added access-controlled bundle endpoints for registry, session documents, QuickSign, and Compliance Audit.
- Compliance Audit bundle access uses the compliance document endpoint and writes an access-log entry with `stream: "integrated-notarized-bundle"`.
- Added frontend bundle actions beside existing notarized PDF actions in Signed, QuickSign, session documents, registry, and Compliance Audit surfaces.
- Public verification copy now identifies DocOnChain Certificate of Completion as the transaction audit trail for the notarization.
- The generated integrated bundle is intentionally labeled in code as a review copy because `pdf-lib` page assembly can re-save PDF bytes. The original sealed DocOnChain notarized PDF remains available as the authoritative artifact.
- Real DocOnChain signature-preservation verification was not performed in this environment because no live signed sample was available.

**Task Files:**

- [Backend Tasks](./backend/tasks.md)
- [Frontend Tasks](./frontend/tasks.md)
- [Execution Plan](./execution-plan.md)
