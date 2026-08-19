import type { UserProfile } from "@repo/contracts"

/** Prefer SSR/profile payloads that know about firm membership the cache does not. */
export function authProfileShouldPreferIncoming(
	cached: UserProfile | undefined,
	incoming: UserProfile
): boolean {
	if (!cached) return true
	if (cached.id !== incoming.id) return true
	if (!cached.firmBranding && incoming.firmBranding) return true
	if (cached.firmBranding?.subOrgId !== incoming.firmBranding?.subOrgId) return true
	return false
}
