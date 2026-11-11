const ADMIN_ROLES = new Set(["admin", "super_admin"])

/**
 * Who may see a client's government-ID expiry on a booking or upload.
 * Related means the client, the assigned ENP, an ENP with an active offer, or an admin
 * who already received the row. Open-pool browsers and guests do not.
 */
export function viewerMaySeeClientGovernmentId(input: {
	viewerUserId: string | null | undefined
	viewerRole?: string | null
	clientUserId: string
	enpUserId: string | null
	activeOfferEnpIds: readonly string[]
}): boolean {
	if (!input.viewerUserId) return true
	if (input.viewerRole && ADMIN_ROLES.has(input.viewerRole)) return true
	if (input.viewerUserId === input.clientUserId) return true
	if (input.enpUserId && input.viewerUserId === input.enpUserId) return true
	return input.activeOfferEnpIds.includes(input.viewerUserId)
}
