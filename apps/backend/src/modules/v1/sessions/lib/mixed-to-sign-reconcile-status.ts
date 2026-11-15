/**
 * Reconcile must create missing mixed `to_sign` MSR rows, but must not
 * clobber a live signature already recorded from DocOnChain. Wiping
 * `signed` back to `pending` keeps that party as Current and blocks the ENP.
 */
export function mixedToSignReconcileFields(existingStatus: string | null | undefined): {
	status?: "pending"
	signedAt?: null
} {
	if (existingStatus === "signed") return {}
	return { status: "pending", signedAt: null }
}

/**
 * After the ENP confirms the signer list, unselected people (to_sign or
 * viewers) must not be auto-enrolled. Already-assigned rows may still be
 * updated (role, order) and keep their signed status.
 */
export function shouldEnrollMixedToSignParty(args: {
	signersConfirmed: boolean
	alreadyAssigned: boolean
}): "update" | "insert" | "skip" {
	if (args.alreadyAssigned) return "update"
	if (args.signersConfirmed) return "skip"
	return "insert"
}

/** Live-signer IDs that plot / completion / the roster should wait on. */
export function assignedToSignUserIds(args: {
	signersConfirmed: boolean
	toSignUserIds: Iterable<string>
	assignedUserIds: Iterable<string>
}): Set<string> {
	const all = new Set(args.toSignUserIds)
	if (!args.signersConfirmed) return all
	const assigned = new Set(args.assignedUserIds)
	return new Set([...all].filter(id => assigned.has(id)))
}
