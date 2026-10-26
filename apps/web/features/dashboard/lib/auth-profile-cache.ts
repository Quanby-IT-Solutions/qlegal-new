/** Prefer SSR/profile payloads that know about firm membership the cache does not. */
export function authProfileShouldPreferIncoming(
	cached: { id: string; firmBranding: { subOrgId: string } | null } | undefined,
	incoming: { id: string; firmBranding: { subOrgId: string } | null }
): boolean {
	if (!cached) return true
	if (cached.id !== incoming.id) return true
	if (!cached.firmBranding && incoming.firmBranding) return true
	if (cached.firmBranding?.subOrgId !== incoming.firmBranding?.subOrgId) return true
	return false
}
