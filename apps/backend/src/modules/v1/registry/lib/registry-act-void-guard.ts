/**
 * QUA-220 [BUG-018]: a voided ENB entry (completion_status = 'void') is final.
 * Meeting re-syncs, maintenance and duplicate consolidation must never undo it.
 */

export type RegistryActCompletionStatus = "completed" | "incomplete" | "void"

type CompletionRow = {
	completionStatus: RegistryActCompletionStatus | null
	incompleteReason?: string | null
}

export function isVoidRegistryAct(row: { completionStatus: string | null }): boolean {
	return row.completionStatus === "void"
}

/**
 * ENPs may void only completed notarial book entries (not incomplete mid-session drafts).
 * SC sync status is independent — a completed act that is still `draft` / `sync_failed` may be voided.
 */
export function canVoidRegistryAct(row: { completionStatus: string | null }): boolean {
	return row.completionStatus === "completed"
}

export const REGISTRY_ACT_VOID_REQUIRES_COMPLETED_MESSAGE =
	"Only completed notarial book entries can be marked void"

/**
 * Completion fields to write when `syncActsFromEndedMeeting` refreshes an existing act.
 * An existing void row gets no completion fields at all, so its status and void_reason stay.
 */
export function meetingSyncCompletionPatch(
	existing: CompletionRow,
	publishToNotarialBook: boolean,
	midSessionIncompleteReason: string
):
	| Record<string, never>
	| { completionStatus: "completed"; incompleteReason: null; incompleteCircumstances: null }
	| { completionStatus: "incomplete"; incompleteReason: string } {
	if (isVoidRegistryAct(existing)) return {}
	if (publishToNotarialBook) {
		return { completionStatus: "completed", incompleteReason: null, incompleteCircumstances: null }
	}
	// A sealed/completed act must stay completed when mid-session re-sync runs again
	// (e.g. another document in the same multi-doc meeting). Demoting would let cancel
	// rewrite a real notarization as "Incomplete or Invalid Documents".
	if (existing.completionStatus === "completed") {
		return {}
	}
	return {
		completionStatus: "incomplete",
		incompleteReason: existing.incompleteReason?.trim() || midSessionIncompleteReason,
	}
}

/** Whether a meeting re-sync should re-submit the existing act to the SC. Never for void rows. */
export function shouldScSyncAfterMeetingSync(
	existing: { completionStatus: string | null },
	publishToNotarialBook: boolean
): boolean {
	return publishToNotarialBook && !isVoidRegistryAct(existing)
}

/**
 * Split rows for duplicate handling. Void rows never take part in dedupe or consolidation:
 * they are never deleted, never merged into a sibling and never hidden behind a completed one.
 */
export function partitionVoidRegistryActs<T extends { completionStatus: string | null }>(
	rows: T[]
): { voidRows: T[]; dedupable: T[] } {
	const voidRows: T[] = []
	const dedupable: T[] = []
	for (const row of rows) (isVoidRegistryAct(row) ? voidRows : dedupable).push(row)
	return { voidRows, dedupable }
}
