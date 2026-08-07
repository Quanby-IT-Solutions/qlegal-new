import type { MeetingFeeBreakdown } from "@repo/contracts"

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

export interface MeetingPaymentBreakdownInput {
	/** TLPE brand label from GET /options; drives AltPayNet MDR estimate. */
	paymentBrandLabel?: string | null
}

/** Notarial document fees → convenience, AltPayNet MDR pass-through, VAT, and client total (PHP integers). */
export function computeMeetingPaymentBreakdown(
	notarialFeePhp: number,
	input: MeetingPaymentBreakdownInput = {}
): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const convenienceFeePhp = feeFromBps(notarial, env.MEETING_CONVENIENCE_FEE_BPS)
	const preProcessing = notarial + convenienceFeePhp
	const processingFeePhp = computeAltPayNetProcessingFeePhp(preProcessing, input.paymentBrandLabel)
	const vatBase = preProcessing + processingFeePhp
	const vatPhp = feeFromBps(vatBase, env.MEETING_VAT_BPS)
	const totalPhp = vatBase + vatPhp

	return {
		notarialFeePhp: notarial,
		convenienceFeePhp,
		processingFeePhp,
		vatPhp,
		totalPhp,
		processingFeeLabel: formatAltPayNetMdrHint(input.paymentBrandLabel),
	}
}

/** Online tokens path: notarial + platform fee + VAT — no AltPayNet MDR. */
export function computeTokensMeetingPaymentBreakdown(notarialFeePhp: number): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const convenienceFeePhp = feeFromBps(notarial, env.MEETING_CONVENIENCE_FEE_BPS)
	const preProcessing = notarial + convenienceFeePhp
	const processingFeePhp = 0
	const vatPhp = feeFromBps(preProcessing, env.MEETING_VAT_BPS)
	const totalPhp = preProcessing + vatPhp

	return {
		notarialFeePhp: notarial,
		convenienceFeePhp,
		processingFeePhp,
		vatPhp,
		totalPhp,
		processingFeeLabel: "Tokens",
	}
}

/** In-person cash: notarial fees only (no platform, MDR, or VAT pass-through). */
export function computeCashMeetingPaymentBreakdown(notarialFeePhp: number): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	return {
		notarialFeePhp: notarial,
		convenienceFeePhp: 0,
		processingFeePhp: 0,
		vatPhp: 0,
		totalPhp: notarial,
		processingFeeLabel: "Cash",
	}
}
