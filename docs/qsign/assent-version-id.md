# Assent id on qsign completion

Notario.PH by Qlegal, operated by Quanby Solutions, Inc., completes a signer with `CompleteQsignSignatureRequest`.

SignerFlow sends `assentVersionId`. That is the id the assent slot accepted. Upstream qsign's completion schema names the same value `assentPresentationId`. Zod strips keys the schema does not declare, so a body that only has `assentVersionId` would arrive empty on that upstream contract.

QLegal declares `assentVersionId` on its own contract. The mapper `completeQsignSignatureRequestFromSignerFlow` in `packages/contracts/src/modules/v1/qsign-signing/qsign-signing.assent.ts` copies `assentVersionId` and drops `assentPresentationId`. The backend module `apps/backend/src/modules/v1/qsign-signing/qsign-signing.assent.ts` re-exports that function. The complete handler stores the parsed value on the `assent_accepted` audit event (`assent_version_id`). The passphrase and the p12 bytes are not part of that event.

## Not bound to a current presentation

Completion accepts any non-empty `assentVersionId`. It does not check that value against a current or valid assent presentation.

The check needs the server-issued presentation catalog from upstream qsign (`assentPresentationId`, the versioned assent record). Notario.PH by Qlegal does not store that catalog, so this repository cannot tell a current presentation id from any other non-empty string. Until that data is available here, the id is stored as the client sent it.
