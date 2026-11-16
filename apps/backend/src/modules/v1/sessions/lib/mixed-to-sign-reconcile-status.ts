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

/**
 * User ids that were selected as live DocOnChain Signers (upload `to_sign`),
 * including parties who have since finished signing (`signedAt` set).
 * Do not use {@link confirmedQuicksignToSignEmails} for role sync: that helper
 * drops anyone with `signedAt`, which would re-tag a completed live signer as a Viewer.
 */
export function intendedLiveSignerUserIds(args: {
	participantUserIds: Iterable<string>
	emailByUserId: Iterable<[string, string]>
	uploadToSignUserIds: Iterable<string>
	uploadToSignEmails?: Iterable<string>
}): Set<string> {
	const uploadIds = new Set(args.uploadToSignUserIds)
	const uploadEmails = new Set(
		[...(args.uploadToSignEmails ?? [])].map(email => email.trim().toLowerCase()).filter(Boolean)
	)
	const emailByUserId = new Map(
		[...args.emailByUserId].map(([userId, email]) => [userId, email.trim().toLowerCase()])
	)
	const ids = new Set<string>()
	for (const userId of args.participantUserIds) {
		const email = emailByUserId.get(userId) ?? ""
		if (uploadIds.has(userId) || (email && uploadEmails.has(email))) ids.add(userId)
	}
	return ids
}

/**
 * Split a mixed pre-signed roster for a DocOnChain re-sync (e.g. when the ENP opens seal).
 * Intended live signers stay Signers even after they have already signed.
 */
export function splitMixedDoconchainParticipants<T extends { userId: string }>(args: {
	participants: T[]
	enpUserId: string
	intendedLiveUserIds: Iterable<string>
}): { liveSigners: T[]; viewers: T[] } {
	const live = new Set(args.intendedLiveUserIds)
	const liveSigners: T[] = []
	const viewers: T[] = []
	for (const participant of args.participants) {
		if (participant.userId === args.enpUserId) continue
		if (live.has(participant.userId)) liveSigners.push(participant)
		else viewers.push(participant)
	}
	return { liveSigners, viewers }
}
