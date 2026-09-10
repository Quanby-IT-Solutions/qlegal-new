import {
	normalizeSessionSignerRoles,
	SESSION_LIVENESS_KYC_QREDITS_PER_PARTICIPANT,
	sessionLivenessKycLedgerQredits,
	sessionLivenessKycQredits,
	sessionParticipantRolesFromSignerRoles,
	type SessionSignerRole,
} from "../shared/schemas.js"

/** REN meetings: 1 ENP token per 30-minute block. */
export const REN_MEETING_TOKEN_PER_BLOCK = 1 as const

export const SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT = 1 as const
export const SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT = 1 as const

/** Consultation meetings: ENP + client only (no witnesses or signing). */
export const CONSULTATION_SESSION_PARTICIPANT_COUNT = 2 as const

export type SessionTokenChargeEstimateInput = {
	expectedSessionSignerCount: number
	/** When set, breakdown uses explicit ENP / client / witness roles. */
	sessionSignerRoles?: SessionSignerRole[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
	/** Notarization (signing) vs consultation (view-only meeting). */
	appointmentPurpose?: "notarization" | "consultation"
	/**
	 * Client opted into recording at upload/booking. Controls Principal Recorded Live lines.
	 * Independent of `enpRecordingRequested`.
	 */
	clientRecordingRequested?: boolean
	/**
	 * ENP opted into recording at quote time. Controls ENP Recorded Live lines.
	 * Independent of `clientRecordingRequested`.
	 */
	enpRecordingRequested?: boolean
	/** Required for backend parity; estimates skip debits when empty. */
	enpUserId: string
}

/** Which roles get Recorded Live Session Qredits (REN/hybrid only; per-party opt-in). */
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
		/** Witnesses have no checkbox; charge when the room will be recorded. */
		includeWitness: clientOpted || enpOpted,
		includeEnp: enpOpted,
	}
}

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

export type SessionTokenChargeEstimate = {
	expectedSessionSignerCount: number
	participantCount: number
	documentCount: number
	/** Liveness + KYC & ID Verification (1.5 Qredits per participant). */
	livenessTokens: number
	/** Blockchain doc storage & security (1 Qredit per participant). */
	documentTokens: number
	/** Recorded Live Session (1 Qredit per participant). */
	livekitTokens: number
	/** Legacy field; always 0 — KYC is included in `livenessTokens`. */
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

/**
 * REN transaction breakdown: one line per role component (not combined totals).
 * Order matches the pricing sheet: Liveness+KYC, Recorded Live, Blockchain — Principal, Witness(es), ENP.
 */
export function buildRenSessionTokenBreakdown(
	roles: SessionParticipantRoles,
	options?: {
		/** Shorthand: include Recorded Live for principal, witness, and ENP. */
		includeRecordedLive?: boolean
		includePrincipalRecordedLive?: boolean
		includeWitnessRecordedLive?: boolean
		includeEnpRecordedLive?: boolean
	}
): {
	label: string
	tokens: number
}[] {
	const allRecorded = options?.includeRecordedLive === true
	const includePrincipal = options?.includePrincipalRecordedLive ?? allRecorded
	const includeWitness = options?.includeWitnessRecordedLive ?? allRecorded
	const includeEnp = options?.includeEnpRecordedLive ?? allRecorded
	const breakdown: { label: string; tokens: number }[] = []
	const livenessLabel = "Liveness + KYC & ID Verification"
	const recordedLabel = "Recorded Live Session"
	const blockchainLabel = "Blockchain doc storage & security"

	for (let i = 0; i < roles.principalCount; i++) {
		breakdown.push({
			label: `1 Principal ${livenessLabel}`,
			tokens: SESSION_LIVENESS_KYC_QREDITS_PER_PARTICIPANT,
		})
	}
	for (let i = 0; i < roles.witnessCount; i++) {
		breakdown.push({
			label: `1 Witness ${livenessLabel}`,
			tokens: SESSION_LIVENESS_KYC_QREDITS_PER_PARTICIPANT,
		})
	}
	if (roles.enpCount > 0) {
		breakdown.push({
			label: `ENP ${livenessLabel}`,
			tokens: SESSION_LIVENESS_KYC_QREDITS_PER_PARTICIPANT,
		})
	}

	if (includePrincipal) {
		for (let i = 0; i < roles.principalCount; i++) {
			breakdown.push({
				label: `1 Principal ${recordedLabel}`,
				tokens: SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT,
			})
		}
	}
	if (includeWitness) {
		for (let i = 0; i < roles.witnessCount; i++) {
			breakdown.push({
				label: `1 Witness ${recordedLabel}`,
				tokens: SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT,
			})
		}
	}
	if (includeEnp && roles.enpCount > 0) {
		breakdown.push({
			label: `ENP ${recordedLabel}`,
			tokens: SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT,
		})
	}

	for (let i = 0; i < roles.principalCount; i++) {
		breakdown.push({
			label: `1 Principal ${blockchainLabel}`,
			tokens: SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT,
		})
	}
	for (let i = 0; i < roles.witnessCount; i++) {
		breakdown.push({
			label: `1 Witness ${blockchainLabel}`,
			tokens: SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT,
		})
	}
	if (roles.enpCount > 0) {
		breakdown.push({
			label: `ENP ${blockchainLabel}`,
			tokens: SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT,
		})
	}

	return breakdown
}

/** Consultation REN: live meeting only — no liveness, blockchain, or time-block charges. */
export function buildConsultationSessionTokenBreakdown(): {
	label: string
	tokens: number
}[] {
	return [
		{ label: "1 Client Live Session", tokens: SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT },
		{ label: "ENP Live Session", tokens: SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT },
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

	const livekitTokens =
		CONSULTATION_SESSION_PARTICIPANT_COUNT * SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT

	return {
		expectedSessionSignerCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
		participantCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
		documentCount,
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens,
		kycTokens: 0,
		totalTokens: livekitTokens,
		breakdown: buildConsultationSessionTokenBreakdown(),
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

	const isRen = input.sessionMode !== "in_person"
	const recordedInclusion = renRecordedLiveInclusion({
		sessionMode: input.sessionMode,
		clientRecordingRequested: input.clientRecordingRequested,
		enpRecordingRequested: input.enpRecordingRequested,
	})
	const livenessKycTokens = sessionLivenessKycQredits(participantCount)
	const livekitTokens =
		recordedLiveParticipantCount(roles, recordedInclusion) *
		SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT
	const documentTokens = participantCount * SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT
	const totalTokens = livenessKycTokens + livekitTokens + documentTokens
	const breakdown = buildRenSessionTokenBreakdown(roles, {
		includePrincipalRecordedLive: recordedInclusion.includePrincipal,
		includeWitnessRecordedLive: recordedInclusion.includeWitness,
		includeEnpRecordedLive: recordedInclusion.includeEnp,
	})
	const meetingTimeNote = isRen
		? `+${REN_MEETING_TOKEN_PER_BLOCK} Qredit per 30 minutes during the session (not included above).`
		: null

	return {
		expectedSessionSignerCount,
		participantCount,
		documentCount,
		livenessTokens: livenessKycTokens,
		documentTokens,
		livekitTokens,
		kycTokens: 0,
		totalTokens,
		breakdown,
		meetingTimeNote,
	}
}

export { sessionLivenessKycLedgerQredits, sessionLivenessKycQredits }
