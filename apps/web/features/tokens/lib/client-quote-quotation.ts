import {
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	consultationQreditsPerBlock,
	defaultSessionSignerRoles,
	estimateSessionTokenCharge,
	preferredQuotedSessionSignerRoles,
	sessionUsesVideoMeeting,
	type SessionSignerRole,
} from "@repo/contracts"

import type { SessionQuotationBreakdownLine } from "@/features/tokens/components/session-quotation-breakdown"

export type ClientQuoteQuotationInput = {
	notarialFeePhp: number
	sessionMode: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation" | null
	expectedSessionSignerCount?: number | null
	sessionSignerRoles?: SessionSignerRole[] | null
	documentCount?: number
	durationMinutes?: number | null
	/** Consultation: false applies the overseas 5 Qredits / 30 min rate. */
	isInPhilippines?: boolean | null
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
	/** Client upload cap (+1 Qredit for 50 MB). */
	uploadLimitMb?: number | null
	/** Per-file rows when available (document review quote). */
	files?: Array<{
		expectedSessionSignerCount?: number | null
		sessionSignerRoles?: SessionSignerRole[] | null
		signingMode?: "live" | "pre_signed" | null
		feePhp?: number | null
	}>
}

export type ClientQuoteQuotationModel = {
	show: boolean
	qreditLines: SessionQuotationBreakdownLine[]
	qreditsConsumed: number
	notarialFeePhp: number
	isConsultation: boolean
	signerCountLabel: string
}

export function buildClientQuoteQuotation(
	input: ClientQuoteQuotationInput
): ClientQuoteQuotationModel {
	const appointmentPurpose = input.appointmentPurpose ?? "notarization"
	const isConsultation = appointmentPurpose === "consultation"
	const show = !isConsultation || sessionUsesVideoMeeting(input.sessionMode)

	const quotedFiles = (input.files ?? []).filter(
		f => typeof f.feePhp === "number" && (f.feePhp ?? 0) > 0
	)
	const declaredRoles =
		quotedFiles.length > 0
			? preferredQuotedSessionSignerRoles({
					lines: quotedFiles.map(f => ({
						expectedSessionSignerCount: f.expectedSessionSignerCount ?? undefined,
						sessionSignerRoles: f.sessionSignerRoles ?? undefined,
						signingMode: f.signingMode ?? undefined,
					})),
					requestExpectedSessionSignerCount: input.expectedSessionSignerCount,
					requestSessionSignerRoles: input.sessionSignerRoles,
				})
			: (input.sessionSignerRoles ??
				defaultSessionSignerRoles(Math.max(2, Math.floor(input.expectedSessionSignerCount ?? 2))))
	const declaredCount =
		quotedFiles.length > 0
			? declaredRoles.length
			: Math.max(2, Math.floor(input.expectedSessionSignerCount ?? declaredRoles.length))

	const durationMinutes = input.durationMinutes ?? CONSULTATION_DEFAULT_DURATION_MINUTES
	const estimate = estimateSessionTokenCharge({
		expectedSessionSignerCount: declaredCount,
		sessionSignerRoles: declaredRoles,
		documentCount: input.documentCount ?? quotedFiles.length,
		sessionMode: input.sessionMode,
		appointmentPurpose,
		durationMinutes,
		isInPhilippines: input.isInPhilippines,
		clientRecordingRequested: Boolean(input.clientRecordingRequested),
		enpRecordingRequested: Boolean(input.enpRecordingRequested),
		uploadLimitMb: input.uploadLimitMb,
		enpUserId: "client-preview",
	})

	const perBlock = consultationQreditsPerBlock(input.isInPhilippines)
	const signerCountLabel = isConsultation
		? `Estimated from a ${durationMinutes} min session (${perBlock} Qredit${perBlock === 1 ? "" : "s"} / 30 min).`
		: `${estimate.expectedSessionSignerCount} signer${estimate.expectedSessionSignerCount === 1 ? "" : "s"} for this session (includes notary).`

	return {
		show,
		qreditLines: estimate.breakdown,
		qreditsConsumed: estimate.totalTokens,
		notarialFeePhp: Math.max(0, Math.floor(input.notarialFeePhp)),
		isConsultation,
		signerCountLabel,
	}
}
