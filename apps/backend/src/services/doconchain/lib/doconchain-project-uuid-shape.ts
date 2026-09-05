/**
 * Vault list/detail row ids are dashed UUIDs (e.g. `9c3b2b1f-8432-8d34-8017-15abc591029a`).
 * Create-project `data.uuid` values are short opaque slugs (e.g. `fXXe0MgbwOdWUKE`) — never pass a vault
 * row id into `GET /api/v2/projects/{uuid}` or `/projects/{uuid}/download` (DocOnChain loops / E_ROUTE_NOT_FOUND).
 */
export function isDoconchainVaultItemUuidShape(id: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim())
}

/** Create-project ids from `POST /api/v2/projects` → `data.uuid` (short slug, not a dashed vault UUID). */
export function isDoconchainCreateProjectUuidShape(id: string): boolean {
	const t = id.trim()
	if (!t || isDoconchainVaultItemUuidShape(t)) return false
	return /^[A-Za-z0-9_-]{8,64}$/.test(t)
}
