import {
	defaultSessionSignerRoles,
	estimateSessionTokenCharge,
	TOKEN_PHP_PER_TOKEN,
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
	if (
		qreditsConsumed === null ||
		qreditsConsumed === undefined ||
		!Number.isFinite(qreditsConsumed)
	)
		return 0
	return Math.max(0, Math.floor(qreditsConsumed))
}

export function qreditsFeePhpFromConsumed(qreditsConsumed: number): number {
	return normalizeQreditsConsumed(qreditsConsumed) * TOKEN_PHP_PER_TOKEN
}

/** A ₱0 notarial quote is free for the client; the ENP is still debited Qredits at session end. */
function clientQreditsFeePhp(notarialFeePhp: number, qreditsConsumed: number): number {
	return notarialFeePhp > 0 ? qreditsFeePhpFromConsumed(qreditsConsumed) : 0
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

/**
 * RON-190: CTC quotes charge only the ENP's notarial fee — no session Qredit surcharge.
 * Booking / session quotes keep the normal signer-floor estimate.
 */
export function estimateQuoteAppointmentQreditsConsumed(
	input: Parameters<typeof estimateAppointmentQreditsConsumed>[0] & { isCtc?: boolean }
): number {
	if (input.isCtc) return 0
	return estimateAppointmentQreditsConsumed(input)
}

export interface MeetingPaymentBreakdownInput {
	/** TLPE brand label from GET /options; drives AltPayNet MDR estimate. */
	paymentBrandLabel?: string | null
	/** Flat session Qredits (1 per signer); billed to the client at TOKEN_PHP_PER_TOKEN. */
	qreditsConsumed?: number
	/** False when the quoting ENP is Non-VAT; defaults to true (platform-issued charges). */
	vatApplicable?: boolean
	/** False when no payment method is chosen yet (e-invoices): no AltPayNet MDR is added. */
	includeProcessingFee?: boolean
}

/** Notarial + Qredit ₱ → AltPayNet MDR pass-through, VAT, and client total (PHP integers). */
export function computeMeetingPaymentBreakdown(
	notarialFeePhp: number,
	input: MeetingPaymentBreakdownInput = {}
): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const qreditsConsumed = normalizeQreditsConsumed(input.qreditsConsumed)
	const qreditsFeePhp = clientQreditsFeePhp(notarial, qreditsConsumed)
	const feeBase = notarial + qreditsFeePhp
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

/** Online tokens path: notarial + Qredit ₱ + VAT — no AltPayNet MDR. */
export function computeTokensMeetingPaymentBreakdown(
	notarialFeePhp: number,
	qreditsConsumed = 0,
	vatApplicable = true
): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const consumed = normalizeQreditsConsumed(qreditsConsumed)
	const qreditsFeePhp = clientQreditsFeePhp(notarial, consumed)
	const convenienceFeePhp = 0
	const processingFeePhp = 0
	const vatBase = notarial + qreditsFeePhp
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

/** In-person cash: notarial + Qredit ₱ only (no platform, MDR, or VAT pass-through). */
export function computeCashMeetingPaymentBreakdown(
	notarialFeePhp: number,
	qreditsConsumed = 0
): MeetingFeeBreakdown {
	const notarial = Math.max(0, Math.floor(notarialFeePhp))
	const consumed = normalizeQreditsConsumed(qreditsConsumed)
	const qreditsFeePhp = clientQreditsFeePhp(notarial, consumed)
	return {
		notarialFeePhp: notarial,
		qreditsConsumed: consumed,
		qreditsFeePhp,
		convenienceFeePhp: 0,
		processingFeePhp: 0,
		vatPhp: 0,
		totalPhp: notarial + qreditsFeePhp,
		processingFeeLabel: "Cash",
	}
}
