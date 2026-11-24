import {
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	normalizeDocumentUploadLimitMb,
} from "../document-review-requests/document-upload-limit.js"
import {
	normalizeSessionSignerRoles,
	sessionParticipantRolesFromSignerRoles,
	type SessionSignerRole,
} from "../shared/schemas.js"

/** Flat notarization rate: 1 Qredit per session participant (includes ENP). */
export const SESSION_QREDITS_PER_SIGNER = 1 as const

/** Flat +1 Qredit when the client chose the 50 MB upload limit. */
export const SESSION_UPLOAD_LIMIT_QREDITS = 1 as const

/** Flat +1 Qredit when the client opts into session recording (video/REN only). */
export const SESSION_RECORDING_QREDITS_CLIENT = 1 as const

/** Flat +1 Qredit when the ENP opts into session recording (video/REN only). */
export const SESSION_RECORDING_QREDITS_ENP = 1 as const

/** 1 Qredit per 30-minute REN meeting block (extensions and extra scheduled time). */
export const REN_MEETING_TOKEN_PER_BLOCK = 1 as const

/** REN scheduled duration: first 30 minutes add no time Qredit. */
export const REN_MEETING_INCLUDED_MINUTES = 30 as const

/** Default REN scheduled duration when estimate input omits durationMinutes. */
export const REN_DEFAULT_DURATION_MINUTES = 30 as const

/** @deprecated Prefer {@link SESSION_RECORDING_QREDITS_CLIENT} / {@link SESSION_RECORDING_QREDITS_ENP}. */
export const SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT = 1 as const
/** @deprecated Per-function billing removed. */
export const SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT = 1 as const

/** Consultation meetings: ENP + client only (no witnesses or signing). */
export const CONSULTATION_SESSION_PARTICIPANT_COUNT = 2 as const

/** Consultation Qredit billing: 1 Qredit per 30 minutes (remote-only product). */
export const CONSULTATION_TOKEN_BLOCK_MINUTES = 30 as const
export const CONSULTATION_QREDITS_PER_BLOCK = 1 as const
/** Default scheduled duration when estimate input omits durationMinutes. */
export const CONSULTATION_DEFAULT_DURATION_MINUTES = 30 as const

/**
 * Consultation time Qredits: 1 per 30 minutes, minimum 1.
 * Example: 30 → 1, 60 → 2, 90 → 3.
 */
export function consultationTimeBlockQredits(durationMinutes?: number | null): number {
	const raw = Number(durationMinutes)
	const mins =
		Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : CONSULTATION_DEFAULT_DURATION_MINUTES
	return (
		Math.max(1, Math.ceil(mins / CONSULTATION_TOKEN_BLOCK_MINUTES)) * CONSULTATION_QREDITS_PER_BLOCK
	)
}

/**
 * REN notarization extra meeting-time Qredits: first 30 minutes free, then 1 per additional 30 minutes.
 * Example: 30 → 0, 60 → 1, 90 → 2.
 */
export function renMeetingExtraTimeQredits(durationMinutes?: number | null): number {
	const raw = Number(durationMinutes)
	const mins = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : REN_DEFAULT_DURATION_MINUTES
	const blocks = Math.max(1, Math.ceil(mins / REN_MEETING_INCLUDED_MINUTES))
	return Math.max(0, blocks - 1) * REN_MEETING_TOKEN_PER_BLOCK
}

/** Breakdown lines for REN extra scheduled meeting time (empty when duration is 30 or less). */
export function buildRenMeetingExtraTimeBreakdown(durationMinutes?: number | null): {
	label: string
	tokens: number
}[] {
	const tokens = renMeetingExtraTimeQredits(durationMinutes)
	if (tokens <= 0) return []
	return [
		{
			label: `Extra meeting time (${tokens} × ${REN_MEETING_INCLUDED_MINUTES} min) × 1 Qredit`,
			tokens,
		},
	]
}

export type SessionTokenChargeEstimateInput = {
	expectedSessionSignerCount: number
	/** When set, participant count uses explicit ENP / client / witness roles. */
	sessionSignerRoles?: SessionSignerRole[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
	/** Notarization (signing) vs consultation (view-only meeting). */
	appointmentPurpose?: "notarization" | "consultation"
	/**
	 * Scheduled or actual meeting length.
	 * Consultation: bills every 30 min (min 1). REN notarization: first 30 free, then +1 per 30 min.
	 */
	durationMinutes?: number | null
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
	/** Client upload cap; 50 MB adds {@link SESSION_UPLOAD_LIMIT_QREDITS}. */
	uploadLimitMb?: number | null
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

/** Upload-limit upgrade line (50 MB only; legacy and base caps add nothing). */
export function buildUploadLimitQreditBreakdown(
	uploadLimitMb: number | null | undefined
): { label: string; tokens: number }[] {
	if (normalizeDocumentUploadLimitMb(uploadLimitMb) !== DOCUMENT_UPLOAD_LIMIT_MAX_MB) return []
	return [
		{
			label: `Upload limit upgrade (${DOCUMENT_UPLOAD_LIMIT_MAX_MB} MB) × 1 Qredit`,
			tokens: SESSION_UPLOAD_LIMIT_QREDITS,
		},
	]
}

export function uploadLimitQreditTotal(uploadLimitMb: number | null | undefined): number {
	return buildUploadLimitQreditBreakdown(uploadLimitMb).reduce((sum, row) => sum + row.tokens, 0)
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

/**
 * Consultation time-block breakdown (1 Qredit / 30 min).
 * @deprecated Prefer {@link buildConsultationTimeBlockBreakdown}.
 */
export function buildConsultationSessionTokenBreakdown(durationMinutes?: number | null): {
	label: string
	tokens: number
}[] {
	return buildConsultationTimeBlockBreakdown(durationMinutes)
}

/** Consultation: N × 30 min × 1 Qredit. */
export function buildConsultationTimeBlockBreakdown(durationMinutes?: number | null): {
	label: string
	tokens: number
}[] {
	const tokens = consultationTimeBlockQredits(durationMinutes)
	return [
		{
			label: `${tokens} × ${CONSULTATION_TOKEN_BLOCK_MINUTES} min × 1 Qredit`,
			tokens,
		},
	]
}

function estimateConsultationSessionTokenCharge(
	input: SessionTokenChargeEstimateInput,
	documentCount: number
): SessionTokenChargeEstimate {
	// Defensive: consultation is remote-only; ignore unexpected in_person rows.
	if (input.sessionMode === "in_person") {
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

	const timeTokens = consultationTimeBlockQredits(input.durationMinutes)
	const recordingBreakdown = buildRecordingOptInQreditBreakdown(input)
	const uploadBreakdown = buildUploadLimitQreditBreakdown(input.uploadLimitMb)
	const totalTokens =
		timeTokens + recordingOptInQreditTotal(input) + uploadLimitQreditTotal(input.uploadLimitMb)

	return {
		expectedSessionSignerCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
		participantCount: CONSULTATION_SESSION_PARTICIPANT_COUNT,
		documentCount,
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens: 0,
		kycTokens: 0,
		totalTokens,
		breakdown: [
			...buildConsultationTimeBlockBreakdown(input.durationMinutes),
			...recordingBreakdown,
			...uploadBreakdown,
		],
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
	const uploadBreakdown = buildUploadLimitQreditBreakdown(input.uploadLimitMb)
	const extraTimeBreakdown =
		input.sessionMode === "in_person"
			? []
			: buildRenMeetingExtraTimeBreakdown(input.durationMinutes)
	const totalTokens =
		participantCount * SESSION_QREDITS_PER_SIGNER +
		recordingOptInQreditTotal(input) +
		uploadLimitQreditTotal(input.uploadLimitMb) +
		extraTimeBreakdown.reduce((sum, row) => sum + row.tokens, 0)

	return {
		expectedSessionSignerCount,
		participantCount,
		documentCount,
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens: 0,
		kycTokens: 0,
		totalTokens,
		breakdown: [
			...buildSignerQreditBreakdown(roles),
			...extraTimeBreakdown,
			...recordingBreakdown,
			...uploadBreakdown,
		],
		meetingTimeNote: null,
	}
}
