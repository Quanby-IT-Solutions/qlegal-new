import type { paymentIntents } from "@repo/db/schema"

import { computeSettlementDueAt } from "./settlement-due-at"

export type PaymentSettlementStatus = "pending" | "settled" | "cancelled" | "not_applicable"

export function meetingSessionSettlementOnPaid(
	purpose: (typeof paymentIntents.$inferSelect)["purpose"],
	provider: (typeof paymentIntents.$inferSelect)["provider"],
	paidAt: Date
): {
	settlementStatus: PaymentSettlementStatus
	settlementDueAt: Date | null
	settledAt: Date | null
} {
	if (purpose !== "meeting_session" || provider !== "tlpe") {
		return {
			settlementStatus: "not_applicable",
			settlementDueAt: null,
			settledAt: null,
		}
	}
	return {
		settlementStatus: "pending",
		settlementDueAt: computeSettlementDueAt(paidAt),
		settledAt: null,
	}
}

export function settlementFieldsForApi(
	intent: typeof paymentIntents.$inferSelect | null,
	opts?: { isCashSettlement?: boolean }
): {
	settlementStatus: PaymentSettlementStatus | null
	settlementDueAt: string | null
	settledAt: string | null
} {
	if (opts?.isCashSettlement) {
		return {
			settlementStatus: "not_applicable",
			settlementDueAt: null,
			settledAt: null,
		}
	}
	if (!intent) {
		return {
			settlementStatus: null,
			settlementDueAt: null,
			settledAt: null,
		}
	}
	return {
		settlementStatus: intent.settlementStatus ?? "not_applicable",
		settlementDueAt: intent.settlementDueAt?.toISOString() ?? null,
		settledAt: intent.settledAt?.toISOString() ?? null,
	}
}

export function succeededMeetingIntentSettlementPatch(
	intent: Pick<typeof paymentIntents.$inferSelect, "purpose" | "provider">,
	paidAt: Date
): {
	settlementStatus: PaymentSettlementStatus
	settlementDueAt: Date | null
	settledAt: Date | null
} {
	return meetingSessionSettlementOnPaid(intent.purpose, intent.provider, paidAt)
}
