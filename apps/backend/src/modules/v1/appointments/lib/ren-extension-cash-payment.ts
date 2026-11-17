import { ORPCError } from "@orpc/server"

import { isRenMeetingExtensionPayment } from "./ren-meeting-extension"

export const REN_EXTENSION_CASH_REJECTED_REASON =
	"Cash was not accepted for this extra meeting time."

type CashExtensionIntent = {
	provider: string
	status: string
	metadata: unknown
}

function metadataRecord(metadata: unknown): Record<string, unknown> {
	if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {}
	return { ...(metadata as Record<string, unknown>) }
}

/** True while a cash extra-time intent is waiting for the ENP to confirm or reject. */
export function isPendingCashExtensionIntent(
	intent: CashExtensionIntent | null | undefined
): boolean {
	if (!intent) return false
	if (intent.provider !== "cash") return false
	if (intent.status !== "pending" && intent.status !== "processing") return false
	return isRenMeetingExtensionPayment(intent.metadata)
}

export function cashExtensionIntentWasRejected(metadata: unknown): boolean {
	const rejectedAt = metadataRecord(metadata).rejectedAt
	return typeof rejectedAt === "string" && rejectedAt.trim().length > 0
}

/**
 * ENP declined the client's cash choice. Cancel the open intent (existing status)
 * so the Payment tab returns to Pay cash / Pay externally.
 */
export function applyCashExtensionRejection(
	intent: CashExtensionIntent | null,
	now: Date,
	rejectedByUserId: string
): { status: "cancelled"; metadata: Record<string, unknown> } {
	if (!isPendingCashExtensionIntent(intent)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "There is no pending cash payment for extra meeting time",
		})
	}
	return {
		status: "cancelled",
		metadata: {
			...metadataRecord(intent!.metadata),
			rejectedAt: now.toISOString(),
			rejectedByUserId,
			rejectionReason: REN_EXTENSION_CASH_REJECTED_REASON,
		},
	}
}

/** Show the cash-rejected notice only until the client starts a new payment method. */
export function cashExtensionRejectionIsAwaitingNewMethod(args: {
	latestCancelledCashMetadata: unknown
	hasOpenExtensionIntent: boolean
}): boolean {
	if (args.hasOpenExtensionIntent) return false
	return cashExtensionIntentWasRejected(args.latestCancelledCashMetadata)
}
