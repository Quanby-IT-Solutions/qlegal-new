/**
 * T-012: QSign projects keep their quicksign_signers rows across a roster sync.
 *
 * Plotted fields reference quicksign_signers.id with ON DELETE CASCADE, so the old
 * delete-and-reinsert wiped every plotted field on Prepare and Send. This plans an
 * in-place update instead: rows are matched by role and normalised email (then by role
 * and user id), matched rows keep their id, and only real additions and removals count
 * as a roster change.
 */
export type QsignSignerRole = "principal" | "witness" | "notary"

export type ExistingQsignSignerRow = {
	id: string
	role: QsignSignerRole
	email: string
	userId: string | null
	sequenceOrder: number
}

export type DesiredQsignSignerRow = {
	firstName: string
	lastName: string
	email: string
	role: QsignSignerRole
	sequenceOrder: number
	signedAt?: Date | null
	userId?: string | null
}

export type QsignSignerReconcilePlan = {
	/** Existing rows to update in place (id kept, so their fields survive). */
	updates: { id: string; row: DesiredQsignSignerRow; sequenceOrder: number }[]
	inserts: { row: DesiredQsignSignerRow; sequenceOrder: number }[]
	deleteIds: string[]
	/** A signer was added or removed. Name, user link or order changes alone are not. */
	rosterChanged: boolean
}

const emailKey = (role: string, email: string | null | undefined) =>
	`${role}|${(email ?? "").trim().toLowerCase()}`

export function planQsignSignerReconcile(
	existing: readonly ExistingQsignSignerRow[],
	desired: readonly DesiredQsignSignerRow[]
): QsignSignerReconcilePlan {
	const unmatched = [...existing].sort((a, b) => a.sequenceOrder - b.sequenceOrder)
	const take = (predicate: (row: ExistingQsignSignerRow) => boolean) => {
		const index = unmatched.findIndex(predicate)
		return index < 0 ? null : unmatched.splice(index, 1)[0]!
	}

	const plan: QsignSignerReconcilePlan = {
		updates: [],
		inserts: [],
		deleteIds: [],
		rosterChanged: false,
	}
	const pending: { row: DesiredQsignSignerRow; sequenceOrder: number }[] = []
	desired.forEach((row, index) => {
		const sequenceOrder = row.sequenceOrder > 0 ? row.sequenceOrder : index + 1
		const match = take(
			candidate => emailKey(candidate.role, candidate.email) === emailKey(row.role, row.email)
		)
		if (match) plan.updates.push({ id: match.id, row, sequenceOrder })
		else pending.push({ row, sequenceOrder })
	})
	// Same person under a corrected email: match by the platform user link.
	for (const item of pending) {
		const userId = item.row.userId ?? null
		const match = userId
			? take(candidate => candidate.role === item.row.role && candidate.userId === userId)
			: null
		if (match) plan.updates.push({ id: match.id, row: item.row, sequenceOrder: item.sequenceOrder })
		else plan.inserts.push(item)
	}
	plan.deleteIds = unmatched.map(row => row.id)
	plan.rosterChanged = plan.inserts.length > 0 || plan.deleteIds.length > 0
	return plan
}

/**
 * Prepare and Send (`preservePlottedProject`) keep a QSign plot while the roster is unchanged.
 * A real roster change, or any other re-assign of a plotted project, clears it.
 */
export function keepQsignPlotOnSignerSync(input: {
	hadPlotted: boolean
	preservePlottedProject: boolean | undefined
	rosterChanged: boolean
}): boolean {
	return input.hadPlotted && input.preservePlottedProject === true && !input.rosterChanged
}
