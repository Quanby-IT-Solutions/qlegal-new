import type { DocumentAccessHistoryEntry } from "@repo/contracts"

/**
 * Causal order of events that can share one timestamp. Completing signing writes
 * "assent_accepted" and "completed" with the same instant, and the seal adds its own
 * rows in the same transaction; without a rank the History showed them in whatever
 * order the merge happened to leave them.
 */
const SIGNING_EVENT_RANK: Record<string, number> = {
	field_placed: 10,
	fields_confirmed: 20,
	field_cleared: 30,
	field_signed: 40,
	fields_batch_signed: 40,
	assent_accepted: 50,
	declined: 60,
	completed: 60,
	notarized: 70,
	sealed: 80,
}

const ACCESS_EVENT_RANK: Record<string, number> = {
	password_failed: 10,
	password_verified: 20,
	viewed: 30,
	opened: 40,
	downloaded: 50,
	certificate_downloaded: 60,
}

type Orderable = Pick<DocumentAccessHistoryEntry, "id" | "kind" | "action" | "at">

function rank(entry: Orderable): number {
	const table = entry.kind === "signing" ? SIGNING_EVENT_RANK : ACCESS_EVENT_RANK
	return table[entry.action] ?? 0
}

/**
 * Newest first. Same instant: signing before access (access to a sealed document
 * follows its signing), then the later step of the flow first, then id so the order
 * never depends on the merge.
 */
export function compareHistoryNewestFirst(a: Orderable, b: Orderable): number {
	const byTime = b.at.localeCompare(a.at)
	if (byTime !== 0) return byTime
	if (a.kind !== b.kind) return a.kind === "access" ? -1 : 1
	const byRank = rank(b) - rank(a)
	if (byRank !== 0) return byRank
	return b.id.localeCompare(a.id)
}
