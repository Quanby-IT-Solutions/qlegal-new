/**
 * Cancelled ENB slots must still carry the booking client as principal so the
 * monthly book and Supreme Court sync are not blocked by empty parties.
 *
 * Keep this module free of Nest/DB imports so unit tests stay pure.
 */

import { isNotarialPrincipalRole } from "@repo/contracts"

type PartyLike = { name?: string | null; role?: string | null }

/** True when at least one principal has a real (non-placeholder) name. */
export function registryActHasSyncablePrincipal(parties: unknown): boolean {
	if (!Array.isArray(parties)) return false
	const named = parties.filter((party): party is PartyLike => {
		if (!party || typeof party !== "object") return false
		const name = "name" in party && typeof party.name === "string" ? party.name.trim() : ""
		if (!name || name.toLowerCase() === "pending") return false
		const role = "role" in party && typeof party.role === "string" ? party.role : ""
		return isNotarialPrincipalRole(role)
	})
	return named.length > 0
}

/**
 * Incomplete ENB placeholders (empty parties, or notary-only) must not be sent to the
 * Supreme Court and must not be retried until a principal name is written on the act.
 * Completed acts are unchanged even when parties are empty.
 */
export function shouldSkipScSyncForIncompleteAct(row: {
	completionStatus?: string | null
	parties: unknown
}): boolean {
	return row.completionStatus === "incomplete" && !registryActHasSyncablePrincipal(row.parties)
}
