/**
 * Vault list/detail row ids are dashed UUIDs (e.g. `9c3b2b1f-8432-8d34-8017-15abc591029a`).
 * Create-project `data.uuid` values are short opaque slugs (e.g. `fXXe0MgbwOdWUKE`) — never pass a vault
 * row id into `GET /api/v2/projects/{uuid}` (DocOnChain returns E_ROUTE_NOT_FOUND). Sealed PDFs
 * come from Get Specific Project In Vault (`GET /vault/items/{vaultItemUuid}`), not `/download`.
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
