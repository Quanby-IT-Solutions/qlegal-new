/**
 * ENP approval is final. There is no client accept/deny step after a notary claims an upload.
 * The review stays `pending` so the existing quote, scheduling, and session flow still runs.
 * `clientAcceptedEnpAt` records when that approval became final; it is not a client decision.
 */

export interface EnpApprovalDecisionRow {
	status: string
	initiatedBy?: "client" | "enp" | null
	enpUserId?: string | null
	clientAcceptedEnpAt?: Date | string | null
}

/** A row left in the removed "waiting for the client to accept this notary" step. */
export function isLegacyPendingClientAcceptance(row: EnpApprovalDecisionRow): boolean {
	return (
		row.status === "pending" &&
		(row.initiatedBy ?? "client") !== "enp" &&
		Boolean(row.enpUserId) &&
		(row.clientAcceptedEnpAt === null || row.clientAcceptedEnpAt === undefined)
	)
}

/**
 * Timestamp to write for a legacy row. Null when the row is already final, was prepared
 * by the ENP, or has no assigned notary. The assigned ENP is not part of the result.
 */
export function legacyClientAcceptanceStamp(
	row: EnpApprovalDecisionRow,
	now: Date = new Date()
): Date | null {
	if (!isLegacyPendingClientAcceptance(row)) return null
	return now
}

/** Same ENP assignment, with the approval marked final. Unchanged when no stamp is needed. */
export function finalizeLegacyEnpApproval<T extends EnpApprovalDecisionRow>(
	row: T,
	now: Date = new Date()
): T {
	const stamp = legacyClientAcceptanceStamp(row, now)
	if (!stamp) return row
	return { ...row, clientAcceptedEnpAt: stamp }
}
