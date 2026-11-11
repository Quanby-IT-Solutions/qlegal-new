# Assent id on qsign completion

Notario.PH by Qlegal, operated by Quanby Solutions, Inc., completes a signer with `CompleteQsignSignatureRequest`.

SignerFlow sends `assentVersionId`. That is the id the assent slot accepted. Upstream qsign's completion schema names the same value `assentPresentationId`. Zod strips keys the schema does not declare, so a body that only has `assentVersionId` would arrive empty on that upstream contract.

QLegal declares `assentVersionId` on its own contract. The mapper in `qsign-signing.assent.ts` copies `assentVersionId` and drops `assentPresentationId`. The complete handler stores the parsed value on the `assent_accepted` audit event (`assent_version_id`). The passphrase and the p12 bytes are not part of that event.
