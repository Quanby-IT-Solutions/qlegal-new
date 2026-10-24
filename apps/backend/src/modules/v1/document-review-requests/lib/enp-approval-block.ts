import { DOCUMENT_REVIEW_ENP_DENIAL_COOLDOWN_MS } from "@repo/contracts"

export type EnpApprovalBlock =
	| { kind: "none" }
	| { kind: "permanent" }
	| { kind: "cooldown"; reclaimAvailableAt: Date }
	| { kind: "reclaimable" }

/**
 * How an existing approval row limits another approve.
 * No row: the ENP has never approved. A row with no client denial is permanent.
 * A client denial blocks only until the cooldown elapses.
 */
export function classifyEnpApproval(
	row: { clientDeniedAt: Date | string | null } | null | undefined,
	now: Date,
	cooldownMs: number = DOCUMENT_REVIEW_ENP_DENIAL_COOLDOWN_MS
): EnpApprovalBlock {
	if (!row) return { kind: "none" }
	if (!row.clientDeniedAt) return { kind: "permanent" }

	const deniedAt =
		row.clientDeniedAt instanceof Date ? row.clientDeniedAt : new Date(row.clientDeniedAt)
	if (Number.isNaN(deniedAt.getTime())) return { kind: "permanent" }

	const reclaimAvailableAt = new Date(deniedAt.getTime() + cooldownMs)
	if (reclaimAvailableAt.getTime() > now.getTime()) {
		return { kind: "cooldown", reclaimAvailableAt }
	}
	return { kind: "reclaimable" }
}

export function denialCooldownMessage(reclaimAvailableAt: Date, now: Date): string {
	const minutes = Math.max(1, Math.ceil((reclaimAvailableAt.getTime() - now.getTime()) / 60_000))
	return `You can approve this upload again in ${minutes} minute${minutes === 1 ? "" : "s"}`
}

/**
 * Deck rotation exclusion. An expired client denial no longer keeps the ENP out,
 * including the deck turn recorded when they first approved.
 */
export function enpExcludedFromDeck(input: {
	hasDeckTurn: boolean
	hasApproval: boolean
	clientDeniedAt: Date | string | null | undefined
	now: Date
}): boolean {
	if (!input.hasApproval) return input.hasDeckTurn
	const block = classifyEnpApproval({ clientDeniedAt: input.clientDeniedAt ?? null }, input.now)
	if (block.kind === "reclaimable") return false
	return true
}
