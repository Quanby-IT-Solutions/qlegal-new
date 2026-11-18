import { isQsignIenSinglePlot } from "../../quicksign/lib/qsign-ien-single-plot"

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

export const QSIGN_SIGNERS_LOCKED_AFTER_SEND_MESSAGE =
	"Signers cannot be changed after signing links are sent."

/**
 * T-012 (Ken): only an IEN QSign project (live, not pre-signed, in-person session; see
 * isQsignIenSinglePlot) keeps its quicksign_signers rows across a roster sync (in-place
 * reconcile), so plotted fields are not cascaded away. REN and hybrid on QSign, DocOnChain and
 * pre-signed projects keep the old delete-and-insert replace.
 */
export function qsignSignerRowsSync(input: {
	signingProvider: string | null | undefined
	isPreSigned: boolean
	/** `appointments.session_mode` of the meeting the roster belongs to. */
	sessionMode: string | null | undefined
}): "reconcile" | "replace" {
	return isQsignIenSinglePlot(
		{ signingProvider: input.signingProvider, preSigned: input.isPreSigned },
		input
	)
		? "reconcile"
		: "replace"
}

/**
 * Prepare and Send (`preservePlottedProject`) keep an IEN QSign plot while the roster is
 * unchanged. Once signing links are sent the plot is always kept (a roster change is refused
 * earlier, see {@link qsignRosterLockedAfterSend}). Any other re-assign of a plotted project
 * before Send clears it, and a `replace` sync (REN, hybrid) always clears it, as before T-012.
 */
export function keepQsignPlotOnSignerSync(input: {
	sync: "reconcile" | "replace"
	hadPlotted: boolean
	preservePlottedProject: boolean | undefined
	rosterChanged: boolean
	linksSent?: boolean
}): boolean {
	if (input.sync !== "reconcile" || !input.hadPlotted || input.rosterChanged) return false
	return input.preservePlottedProject === true || input.linksSent === true
}

/** After Send a live QSign roster is frozen: an add or remove would cascade fields or clear the plot. */
export function qsignRosterLockedAfterSend(input: {
	sync: "reconcile" | "replace"
	linksSent: boolean
	rosterChanged: boolean
}): boolean {
	return input.sync === "reconcile" && input.linksSent && input.rosterChanged
}
