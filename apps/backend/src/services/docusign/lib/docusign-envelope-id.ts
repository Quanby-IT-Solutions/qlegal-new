/**
 * Telling a DocuSign envelope id from the other vendor's project id.
 *
 * **Both vendors write into the same column.** `quicksign_projects.doconchain_project_uuid`
 * holds a DocuSign envelope GUID when DocuSign created the document and a DocOnChain
 * create-project slug when DocOnChain did — `meeting-signers.service` passes it as
 * `envelopeId: projectUuid`. So a document created under one provider and opened under the
 * other arrives at the wrong vendor's API.
 *
 * The mirror of `doconchain-project-uuid-shape.ts`, which has guarded the DocOnChain
 * direction for a while. This is the direction that was left open.
 */

/** DocuSign envelope ids are RFC-4122 GUIDs, always. */
export function isDocusignEnvelopeIdShape(id: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim())
}

/**
 * Why this id cannot be used against DocuSign, phrased for whoever has to act on it.
 *
 * Returns null when the id is usable.
 */
export function describeUnusableDocusignEnvelopeId(id: string): string | null {
	const t = id.trim()
	if (isDocusignEnvelopeIdShape(t)) return null

	if (!t) return "No DocuSign envelope is recorded for this document."

	return (
		`This document was created with DocOnChain, and DOCUMENT_SIGNING_PROVIDER is now ` +
		`docusign. A document stays with the vendor that created it — its project id ` +
		`(…${t.slice(-12)}) means nothing to DocuSign. Finish it under ` +
		`DOCUMENT_SIGNING_PROVIDER=doconchain, or start a new document.`
	)
}
