/**
 * Vault list/detail row ids are dashed UUIDs (e.g. `9c3b2b1f-8432-8d34-8017-15abc591029a`).
 * Create-project `data.uuid` values are short opaque slugs (e.g. `fXXe0MgbwOdWUKE`) — never pass a vault
 * row id into `GET /api/v2/projects/{uuid}` or `/projects/{uuid}/download` (DocOnChain loops / E_ROUTE_NOT_FOUND).
 */
export function isDoconchainVaultItemUuidShape(id: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim())
}

/**
 * Create-project ids from `POST /api/v2/projects` → `data.uuid` (short slug, not a dashed vault UUID).
 *
 * Observed DocOnChain slugs are ~12–20 chars. Cap at 32 so long base64-like blobs
 * (api tokens, encrypted ids, DocuSign material, etc.) never hit `/my/projects/{id}` /
 * `/api/v2/projects/{id}` and spam E_ROUTE_NOT_FOUND.
 */
export function isDoconchainCreateProjectUuidShape(id: string): boolean {
	const t = id.trim()
	if (!t || isDoconchainVaultItemUuidShape(t)) return false
	return /^[A-Za-z0-9_-]{8,32}$/.test(t)
}

/** True when we must not call DocOnChain project HTTP routes with this id. */
export function shouldSkipDoconchainProjectHttp(id: string): boolean {
	return !isDoconchainCreateProjectUuidShape(id)
}

/**
 * Why this id cannot be used against DocOnChain, phrased for whoever has to act on it.
 *
 * **The two vendors mint different-shaped ids into the same column.** `quicksign_projects
 * .doconchain_project_uuid` holds a DocOnChain create-project slug when DocOnChain made
 * the document and a DocuSign envelope GUID when DocuSign did — `meeting-signers.service`
 * passes it as `envelopeId: projectUuid`. So a document created under one provider and
 * opened under the other arrives here, and "id is not a create-project slug" describes the
 * string rather than the situation: the document is simply not this vendor's.
 *
 * Returns null when the id is usable.
 */
export function describeUnusableDoconchainProjectId(id: string): string | null {
	const t = id.trim()
	if (isDoconchainCreateProjectUuidShape(t)) return null

	if (isDoconchainVaultItemUuidShape(t)) {
		return (
			`This document was created with DocuSign, and DOCUMENT_SIGNING_PROVIDER is now ` +
			`doconchain. A document stays with the vendor that created it — its envelope ` +
			`(…${t.slice(-12)}) means nothing to DocOnChain. Finish it under ` +
			`DOCUMENT_SIGNING_PROVIDER=docusign, or start a new document.`
		)
	}

	return (
		`DocOnChain cannot be called with this project id (…${t.slice(-12)} len=${t.length}): ` +
		`it is neither a create-project slug nor a DocuSign envelope.`
	)
}
