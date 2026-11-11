import type { CompleteQsignSignatureRequest } from "./qsign-signing.schema.js"

/**
 * QUA-492 mapping for Notario.PH by Qlegal (Quanby Solutions, Inc.).
 *
 * SignerFlow's completion body uses `assentVersionId`. That is the version id
 * the host assent slot passed to `accept(versionId)`. Upstream qsign's
 * completion contract names the same value `assentPresentationId` (the
 * server-issued presentation from the versioned assent). Zod object parsing
 * strips unknown keys, so forwarding `assentVersionId` at a contract that
 * only declares `assentPresentationId` drops the id.
 *
 * QLegal's `CompleteQsignSignatureRequest` declares `assentVersionId`. This
 * mapper copies that field and does not rename it to `assentPresentationId`.
 * Handlers store the parsed value on the `assent_accepted` audit row
 * (`signing_audit_events.assent_version_id`). A leftover `assentPresentationId`
 * key is ignored here and stripped again by the schema.
 */
export type SignerFlowCompletionBody = {
	assentVersionId?: string
	mfaCode?: string
	p12Base64?: string
	passphrase?: string
	/** Upstream wire name. Not stored. Present only so a mixed body can be mapped. */
	assentPresentationId?: string
}

export function completeQsignSignatureRequestFromSignerFlow(
	body: SignerFlowCompletionBody
): CompleteQsignSignatureRequest {
	return {
		...(body.assentVersionId ? { assentVersionId: body.assentVersionId } : {}),
		...(body.mfaCode ? { mfaCode: body.mfaCode } : {}),
		...(body.p12Base64 ? { p12Base64: body.p12Base64 } : {}),
		...(body.passphrase ? { passphrase: body.passphrase } : {}),
	}
}
