import {
	defaultSessionSignerRoles,
	estimateSessionTokenCharge,
	type MeetingFeeBreakdown,
	type SessionSignerRole,
} from "@repo/contracts"

import { env } from "@/config/env.config"

import { computeAltPayNetProcessingFeePhp, formatAltPayNetMdrHint } from "./altpaynet-mdr"

/**
 * Phase 2 (separate PR): add `sessionInfraFeePhp` to MeetingFeeBreakdown and estimate here using
 * quoteDurationMinutes × expected participant count + LIVEKIT_* env rates calibrated from
 * `livekit_room_usage` aggregates (~₱80–₱135/hr for 3 participants with recording).
 */

function feeFromBps(amountPhp: number, bps: number): number {
	if (amountPhp <= 0 || bps <= 0) return 0
	return Math.round((amountPhp * bps) / 10_000)
}

export function normalizeQreditsConsumed(qreditsConsumed: number | undefined | null): number {
	if (qreditsConsumed == null || !Number.isFinite(qreditsConsumed)) return 0
	return Math.max(0, Math.floor(qreditsConsumed))
}

/** Flat session Qredit count from appointment fields (same formula as ENP wallet debit). */
export function estimateAppointmentQreditsConsumed(input: {
	expectedSessionSignerCount?: number | null
	sessionSignerRoles?: SessionSignerRole[] | null
	sessionMode: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation" | null
	durationMinutes?: number | null
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
	enpUserId?: string | null
	documentCount?: number
	uploadLimitMb?: number | null
}): number {
	const declaredCount = Math.max(2, Math.floor(input.expectedSessionSignerCount ?? 2))
	const estimate = estimateSessionTokenCharge({
		expectedSessionSignerCount: declaredCount,
		sessionSignerRoles: input.sessionSignerRoles ?? defaultSessionSignerRoles(declaredCount),
		documentCount: Math.max(0, Math.floor(input.documentCount ?? 0)),
		sessionMode: input.sessionMode,
		appointmentPurpose: input.appointmentPurpose ?? "notarization",
		durationMinutes: input.durationMinutes,
		clientRecordingRequested: Boolean(input.clientRecordingRequested),
		enpRecordingRequested: Boolean(input.enpRecordingRequested),
		uploadLimitMb: input.uploadLimitMb,
		enpUserId: input.enpUserId?.trim() || "system",
	})
	return estimate.totalTokens
}

export interface MeetingPaymentBreakdownInput {
	/** TLPE brand label from GET /options; drives AltPayNet MDR estimate. */
	paymentBrandLabel?: string | null
	/**
	 * Flat session Qredits. Informational only: Qredits belong to the ENP and are debited from the
	 * ENP wallet, so they never enter the client's fee base, VAT base or total (PAL-73).
	 */
	qreditsConsumed?: number
	/** False when the quoting ENP is Non-VAT; defaults to true (platform-issued charges). */
	vatApplicable?: boolean
	/** False when no payment method is chosen yet (e-invoices): no AltPayNet MDR is added. */
	includeProcessingFee?: boolean
}

/** Notarial fee → AltPayNet MDR pass-through, VAT, and client total (PHP integers). */
export function computeMeetingPaymentBreakdown(
	notarialFeePhp: number,
	input: MeetingPaymentBreakdownInput = {}
): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const qreditsConsumed = normalizeQreditsConsumed(input.qreditsConsumed)
	/** Kept in the contract shape for older clients; the client is never billed for Qredits. */
	const qreditsFeePhp = 0
	const feeBase = notarial
	/** Legacy field retained in the contract; convenience fee is no longer charged. */
	const convenienceFeePhp = 0
	const includeProcessingFee = input.includeProcessingFee !== false
	const processingFeePhp =
		feeBase > 0 && includeProcessingFee
			? computeAltPayNetProcessingFeePhp(feeBase, input.paymentBrandLabel)
			: 0
	const vatBase = feeBase + processingFeePhp
	const vatPhp = input.vatApplicable === false ? 0 : feeFromBps(vatBase, env.MEETING_VAT_BPS)
	const totalPhp = vatBase + vatPhp

	return {
		notarialFeePhp: notarial,
		qreditsConsumed,
		qreditsFeePhp,
		convenienceFeePhp,
		processingFeePhp,
		vatPhp,
		totalPhp,
		...(includeProcessingFee
			? { processingFeeLabel: formatAltPayNetMdrHint(input.paymentBrandLabel) }
			: {}),
	}
}

/** Online tokens path: notarial + VAT — no AltPayNet MDR, no Qredit charge to the client. */
export function computeTokensMeetingPaymentBreakdown(
	notarialFeePhp: number,
	qreditsConsumed = 0,
	vatApplicable = true
): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const consumed = normalizeQreditsConsumed(qreditsConsumed)
	const qreditsFeePhp = 0
	const convenienceFeePhp = 0
	const processingFeePhp = 0
	// Qredits never enter the client's VAT base (PAL-73); a Non-VAT ENP carries no VAT line.
	const vatBase = notarial
	const vatPhp = vatApplicable ? feeFromBps(vatBase, env.MEETING_VAT_BPS) : 0
	const totalPhp = vatBase + vatPhp

	return {
		notarialFeePhp: notarial,
		qreditsConsumed: consumed,
		qreditsFeePhp,
		convenienceFeePhp,
		processingFeePhp,
		vatPhp,
		totalPhp,
		processingFeeLabel: "Tokens",
	}
}

/** In-person cash: notarial fee only (no Qredit charge, MDR, or VAT pass-through). */
export function computeCashMeetingPaymentBreakdown(
	notarialFeePhp: number,
	qreditsConsumed = 0
): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const consumed = normalizeQreditsConsumed(qreditsConsumed)
	return {
		notarialFeePhp: notarial,
		qreditsConsumed: consumed,
		qreditsFeePhp: 0,
		convenienceFeePhp: 0,
		processingFeePhp: 0,
		vatPhp: 0,
		totalPhp: notarial,
		processingFeeLabel: "Cash",
	}
}
