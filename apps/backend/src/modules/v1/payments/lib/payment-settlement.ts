import { env } from "@/config/env.config"

export type PaymentSettlementStatus = "pending" | "settled" | "cancelled" | "not_applicable"

export type PaymentProviderLike = "stub" | "paymongo" | "hitpay" | "tlpe" | string

export function requiresSettlementTracking(
	provider: PaymentProviderLike,
	paidViaAdminOverride?: boolean
): boolean {
	if (paidViaAdminOverride) return false
	return (
		provider === "tlpe" ||
		provider === "hitpay" ||
		provider === "visa_src" ||
		provider === "paymongo"
	)
}

function addCalendarDays(base: Date, days: number): Date {
	const due = new Date(base.getTime())
	due.setDate(due.getDate() + days)
	return due
}

function addBusinessDays(base: Date, days: number): Date {
	let remaining = days
	const due = new Date(base.getTime())
	while (remaining > 0) {
		due.setDate(due.getDate() + 1)
		const day = due.getDay()
		if (day !== 0 && day !== 6) remaining -= 1
	}
	return due
}

export function computeSettlementDueAt(paidAt: Date, days?: number): Date {
	const settlementDays = days ?? env.PAYMENT_SETTLEMENT_DAYS
	if (env.PAYMENT_SETTLEMENT_USE_BUSINESS_DAYS === "true") {
		return addBusinessDays(paidAt, settlementDays)
	}
	return addCalendarDays(paidAt, settlementDays)
}

export interface PaymentCaptureUpdate {
	status: "succeeded"
	paidAt: Date
	settlementStatus: PaymentSettlementStatus
	settlementDueAt: Date | null
	settledAt: Date | null
	updatedAt: Date
}

export function buildPaymentCaptureUpdate(input: {
	provider: PaymentProviderLike
	paidViaAdminOverride?: boolean
	now?: Date
}): PaymentCaptureUpdate {
	const now = input.now ?? new Date()
	if (requiresSettlementTracking(input.provider, input.paidViaAdminOverride)) {
		return {
			status: "succeeded",
			paidAt: now,
			settlementStatus: "pending",
			settlementDueAt: computeSettlementDueAt(now),
			settledAt: null,
			updatedAt: now,
		}
	}
	return {
		status: "succeeded",
		paidAt: now,
		settlementStatus: "not_applicable",
		settlementDueAt: null,
		settledAt: now,
		updatedAt: now,
	}
}

export function isPaymentAccessGranted(intent: { status: string }): boolean {
	return intent.status === "succeeded"
}

type IntentSettlementRow = {
	status: string
	settlementStatus?: PaymentSettlementStatus | null
	settlementDueAt?: Date | null
	settledAt?: Date | null
}

export function settlementFieldsForApi(intent: IntentSettlementRow | null | undefined): {
	settlementStatus: PaymentSettlementStatus | null
	settlementDueAt: string | null
	settledAt: string | null
} {
	if (!intent || intent.status !== "succeeded") {
		return { settlementStatus: null, settlementDueAt: null, settledAt: null }
	}
	return {
		settlementStatus: intent.settlementStatus ?? "not_applicable",
		settlementDueAt: intent.settlementDueAt?.toISOString() ?? null,
		settledAt: intent.settledAt?.toISOString() ?? null,
	}
}

export function preferredTlpeUndoAction(intent: {
	settlementStatus?: PaymentSettlementStatus | null
	settlementDueAt?: Date | null
	settledAt?: Date | null
	paidAt?: Date | null
}): "reversal" | "refund" {
	if (intent.settlementStatus === "settled" || intent.settledAt) return "refund"
	if (intent.settlementStatus === "pending") return "reversal"
	if (intent.settlementDueAt && intent.settlementDueAt.getTime() > Date.now()) return "reversal"
	// Payments captured before settlement tracking was persisted still sit in T+3 — reverse, don't refund.
	if (intent.paidAt) {
		const due = computeSettlementDueAt(intent.paidAt)
		if (due.getTime() > Date.now()) return "reversal"
	}
	return "refund"
}
