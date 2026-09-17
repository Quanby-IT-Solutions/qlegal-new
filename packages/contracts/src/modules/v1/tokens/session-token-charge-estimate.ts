import {
	normalizeSessionSignerRoles,
	sessionParticipantRolesFromSignerRoles,
	type SessionSignerRole,
} from "../shared/schemas.js"

/** Flat notarization rate: 1 Qredit per session participant (includes ENP). */
export const SESSION_QREDITS_PER_SIGNER = 1 as const

/** Flat +1 Qredit when the client opts into session recording (video/REN only). */
export const SESSION_RECORDING_QREDITS_CLIENT = 1 as const

/** Flat +1 Qredit when the ENP opts into session recording (video/REN only). */
export const SESSION_RECORDING_QREDITS_ENP = 1 as const

/** @deprecated REN time billing removed — kept for import compatibility. */
export const REN_MEETING_TOKEN_PER_BLOCK = 1 as const

/** @deprecated Prefer {@link SESSION_RECORDING_QREDITS_CLIENT} / {@link SESSION_RECORDING_QREDITS_ENP}. */
export const SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT = 1 as const
/** @deprecated Per-function billing removed. */
export const SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT = 1 as const

/** Consultation meetings: ENP + client only (no witnesses or signing). */
export const CONSULTATION_SESSION_PARTICIPANT_COUNT = 2 as const

export type SessionTokenChargeEstimateInput = {
	expectedSessionSignerCount: number
	/** When set, participant count uses explicit ENP / client / witness roles. */
	sessionSignerRoles?: SessionSignerRole[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
	/** Notarization (signing) vs consultation (view-only meeting). */
	appointmentPurpose?: "notarization" | "consultation"
	/**
	 * Client recording opt-in (upload/booking). Adds {@link SESSION_RECORDING_QREDITS_CLIENT}
	 * for video/REN sessions.
	 */
	clientRecordingRequested?: boolean
	/**
	 * ENP recording opt-in (quote). Adds {@link SESSION_RECORDING_QREDITS_ENP}
	 * for video/REN sessions.
	 */
	enpRecordingRequested?: boolean
	/** Required for backend parity; estimates skip debits when empty. */
	enpUserId: string
}

export type SessionTokenChargeEstimate = {
	expectedSessionSignerCount: number
	participantCount: number
	documentCount: number
	/** Legacy field; always 0 under flat per-signer billing. */
	livenessTokens: number
	/** Legacy field; always 0 under flat per-signer billing. */
	documentTokens: number
	/** Legacy field; always 0 under flat per-signer billing (consultation REN puts total in totalTokens). */
	livekitTokens: number
	/** Legacy field; always 0. */
	kycTokens: number
	totalTokens: number
	breakdown: { label: string; tokens: number }[]
	meetingTimeNote: string | null
}

export type SessionParticipantRoles = {
	principalCount: number
	witnessCount: number
	/** Always 0 or 1 for session estimates. */
	enpCount: number
}

/** Map declared signer count (includes ENP) to Principal / Witness / ENP roles. */
export function sessionParticipantRoles(participantCount: number): SessionParticipantRoles {
	const count = Math.max(0, Math.floor(participantCount))
	if (count <= 0) return { principalCount: 0, witnessCount: 0, enpCount: 0 }
	if (count === 1) return { principalCount: 0, witnessCount: 0, enpCount: 1 }
	return {
		enpCount: 1,
		principalCount: 1,
		witnessCount: count - 2,
	}
}

export function buildSignerQreditBreakdown(
	participantCountOrRoles: number | SessionParticipantRoles
): {
	label: string
	tokens: number
}[] {
	const roles =
		typeof participantCountOrRoles === "number"
			? sessionParticipantRoles(participantCountOrRoles)
			: participantCountOrRoles
	const breakdown: { label: string; tokens: number }[] = []

	for (let i = 0; i < roles.principalCount; i++) {
		breakdown.push({
			label: "1 Principal × 1 Qredit",
			tokens: SESSION_QREDITS_PER_SIGNER,
		})
	}
	for (let i = 0; i < roles.witnessCount; i++) {
		breakdown.push({
			label: "1 Witness × 1 Qredit",
			tokens: SESSION_QREDITS_PER_SIGNER,
		})
	}
	if (roles.enpCount > 0) {
		breakdown.push({
			label: "ENP × 1 Qredit",
			tokens: SESSION_QREDITS_PER_SIGNER,
		})
	}

	return breakdown
}

/** Flat recording opt-in lines for video/REN sessions (stackable client + ENP). */
export function buildRecordingOptInQreditBreakdown(input: {
	sessionMode: "remote" | "in_person" | "hybrid"
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
}): { label: string; tokens: number }[] {
	if (input.sessionMode === "in_person") return []
	const breakdown: { label: string; tokens: number }[] = []
	if (Boolean(input.clientRecordingRequested)) {
		breakdown.push({
			label: "Client recording × 1 Qredit",
			tokens: SESSION_RECORDING_QREDITS_CLIENT,
		})
	}
	if (Boolean(input.enpRecordingRequested)) {
		breakdown.push({
			label: "ENP recording × 1 Qredit",
			tokens: SESSION_RECORDING_QREDITS_ENP,
		})
	}
	return breakdown
}

/** Extra Qredits from recording opt-ins (0 for IEN / in-person). */
export function recordingOptInQreditTotal(input: {
	sessionMode: "remote" | "in_person" | "hybrid"
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
}): number {
	return buildRecordingOptInQreditBreakdown(input).reduce((sum, row) => sum + row.tokens, 0)
}

/** @deprecated Prefer {@link buildSignerQreditBreakdown} + {@link buildRecordingOptInQreditBreakdown}. */
export function buildRenSessionTokenBreakdown(
	roles: SessionParticipantRoles,
	options?: {
		includeRecordedLive?: boolean
		includePrincipalRecordedLive?: boolean
		includeWitnessRecordedLive?: boolean
		includeEnpRecordedLive?: boolean
	}
): { label: string; tokens: number }[] {
	const breakdown = buildSignerQreditBreakdown(roles)
	const clientRecording =
		Boolean(options?.includePrincipalRecordedLive) || Boolean(options?.includeRecordedLive)
	const enpRecording =
		Boolean(options?.includeEnpRecordedLive) || Boolean(options?.includeRecordedLive)
	return [
		...breakdown,
		...buildRecordingOptInQreditBreakdown({
			sessionMode: "remote",
			clientRecordingRequested: clientRecording,
			enpRecordingRequested: enpRecording,
		}),
	]
}

/** @deprecated Prefer {@link buildRecordingOptInQreditBreakdown}. */
export function renRecordedLiveInclusion(input: {
	sessionMode: "remote" | "in_person" | "hybrid"
	clientRecordingRequested?: boolean | null
	enpRecordingRequested?: boolean | null
}): {
	includePrincipal: boolean
	includeWitness: boolean
	includeEnp: boolean
} {
	if (input.sessionMode === "in_person") {
		return { includePrincipal: false, includeWitness: false, includeEnp: false }
	}
	const clientOpted = Boolean(input.clientRecordingRequested)
	const enpOpted = Boolean(input.enpRecordingRequested)
	return {
		includePrincipal: clientOpted,
		includeWitness: clientOpted || enpOpted,
		includeEnp: enpOpted,
	}
}

/** @deprecated Prefer flat recording opt-in totals. */
export function recordedLiveParticipantCount(
	roles: SessionParticipantRoles,
	inclusion: ReturnType<typeof renRecordedLiveInclusion>
): number {
	let count = 0
	if (inclusion.includePrincipal) count += roles.principalCount
	if (inclusion.includeWitness) count += roles.witnessCount
	if (inclusion.includeEnp) count += roles.enpCount
	return count
}

/** Consultation REN: client + ENP at 1 Qredit each. */
export function buildConsultationSessionTokenBreakdown(): {
	label: string
	tokens: number
}[] {
	return [
		{ label: "1 Client × 1 Qredit", tokens: SESSION_QREDITS_PER_SIGNER },
		{ label: "ENP × 1 Qredit", tokens: SESSION_QREDITS_PER_SIGNER },
	]
}

function estimateConsultationSessionTokenCharge(
	input: SessionTokenChargeEstimateInput,
	documentCount: number
): SessionTokenChargeEstimate {
	const isRen = input.sessionMode !== "in_person"
	if (!isRen) {
		return {
			expectedSessionSignerCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
			participantCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
			documentCount,
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 0,
			breakdown: [],
			meetingTimeNote: null,
		}
	}

	const recordingBreakdown = buildRecordingOptInQreditBreakdown(input)
	const totalTokens =
		CONSULTATION_SESSION_PARTICIPANT_COUNT * SESSION_QREDITS_PER_SIGNER +
		recordingOptInQreditTotal(input)

	return {
		expectedSessionSignerCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
		participantCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
		documentCount,
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens: 0,
		kycTokens: 0,
		totalTokens,
		breakdown: [...buildConsultationSessionTokenBreakdown(), ...recordingBreakdown],
		meetingTimeNote: null,
	}
}

/** Pre-session Qredit estimate from declared signer count (ENP included). */
export function estimateSessionTokenCharge(
	input: SessionTokenChargeEstimateInput
): SessionTokenChargeEstimate {
	if (!input.enpUserId.trim()) {
		return {
			expectedSessionSignerCount: 2,
			participantCount: 0,
			documentCount: 0,
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 0,
			breakdown: [],
			meetingTimeNote: null,
		}
	}

	const expectedSessionSignerCount = Math.max(
		2,
		Math.floor(Number(input.expectedSessionSignerCount) || 2)
	)
	const documentCount = Math.max(0, Math.floor(Number(input.documentCount) || 0))
	if ((input.appointmentPurpose ?? "notarization") === "consultation") {
		return estimateConsultationSessionTokenCharge(input, documentCount)
	}
	const signerRoles = input.sessionSignerRoles?.length
		? normalizeSessionSignerRoles(input.sessionSignerRoles, expectedSessionSignerCount)
		: undefined
	const participantCount = signerRoles?.length ?? expectedSessionSignerCount
	const roles = signerRoles
		? sessionParticipantRolesFromSignerRoles(signerRoles)
		: sessionParticipantRoles(participantCount)
	const recordingBreakdown = buildRecordingOptInQreditBreakdown(input)
	const totalTokens =
		participantCount * SESSION_QREDITS_PER_SIGNER + recordingOptInQreditTotal(input)

	return {
		expectedSessionSignerCount,
		participantCount,
		documentCount,
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens: 0,
		kycTokens: 0,
		totalTokens,
		breakdown: [...buildSignerQreditBreakdown(roles), ...recordingBreakdown],
		meetingTimeNote: null,
	}
}
