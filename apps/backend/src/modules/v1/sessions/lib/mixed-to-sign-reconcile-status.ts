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
 * After the ENP confirms the signer list, `toSignUserIds` is the selected
 * QuickSign unsigned roster. Missing people in that set must still be inserted
 * so they block the ENP. Unselected parties are simply omitted from the set.
 */
export function shouldEnrollMixedToSignParty(args: {
	signersConfirmed: boolean
	alreadyAssigned: boolean
}): "update" | "insert" | "skip" {
	if (args.alreadyAssigned) return "update"
	void args.signersConfirmed
	return "insert"
}

/** Live-signer IDs that plot / completion / the roster should wait on. */
export function assignedToSignUserIds(args: {
	signersConfirmed: boolean
	toSignUserIds: Iterable<string>
	assignedUserIds: Iterable<string>
}): Set<string> {
	void args.signersConfirmed
	void args.assignedUserIds
	return new Set(args.toSignUserIds)
}

export function confirmedQuicksignToSignEmails(
	signers: Array<{
		email: string
		role?: string | null
		signedAt?: Date | string | null
		sequenceOrder?: number | null
	}>,
	enpEmail?: string | null
): string[] {
	const enp = enpEmail?.trim().toLowerCase() ?? ""
	return signers
		.filter(signer => signer.role !== "notary")
		.filter(signer => !signer.signedAt)
		.filter(signer => {
			const email = signer.email.trim().toLowerCase()
			return Boolean(email) && email !== enp
		})
		.sort((a, b) => (a.sequenceOrder ?? 0) - (b.sequenceOrder ?? 0))
		.map(signer => signer.email.trim().toLowerCase())
}

export function toSignUserIdsFromConfirmedQuicksignSigners(args: {
	signers: Array<{
		email: string
		role?: string | null
		signedAt?: Date | string | null
		sequenceOrder?: number | null
	}>
	emailByUserId: Iterable<[string, string]>
	enpUserId?: string | null
	enpEmail?: string | null
}): Set<string> {
	const emails = new Set(confirmedQuicksignToSignEmails(args.signers, args.enpEmail))
	const ids = new Set<string>()
	for (const [userId, email] of args.emailByUserId) {
		if (emails.has(email.trim().toLowerCase())) ids.add(userId)
	}
	if (args.enpUserId) ids.delete(args.enpUserId)
	return ids
}
