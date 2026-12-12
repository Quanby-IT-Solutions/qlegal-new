import {
	buildUploadLimitQreditBreakdown,
	normalizeQreditAmount,
	uploadLimitQreditTotal,
} from "@repo/contracts"

export const TOKEN_PHP_PER_TOKEN = 50 as const
export const TOKEN_PURCHASE_MIN_PHP = TOKEN_PHP_PER_TOKEN
/** Floor to a multiple of TOKEN_PHP_PER_TOKEN so max is always a valid purchase amount. */
export const TOKEN_PURCHASE_MAX_PHP = 50_000 as const
/** Free tokens credited once when a new user's wallet is created. */
export const TOKEN_SIGNUP_BONUS = 3 as const

/** Temporary gate — set to `false` to re-enable token purchases (keep in sync with web gate). */
export const TOKEN_PURCHASE_TEMPORARILY_DISABLED = false

export const TOKEN_PURCHASE_COMING_SOON_MESSAGE =
	"Token purchases will be available soon. Thanks for your patience — we'll open buying shortly."

/** ₱50 = 1 token; only whole tokens are credited. */
export function tokensToCreditFromPurchaseAmount(amountPhp: number): number {
	const n = Math.max(0, Math.floor(Number(amountPhp) || 0))
	return Math.floor(n / TOKEN_PHP_PER_TOKEN)
}

export function isValidTokenPurchaseAmountPhp(amountPhp: number): boolean {
	const n = Math.floor(Number(amountPhp) || 0)
	if (n < TOKEN_PURCHASE_MIN_PHP || n > TOKEN_PURCHASE_MAX_PHP) return false
	return n % TOKEN_PHP_PER_TOKEN === 0
}

/**
 * Idempotent credit decision: if a ledger row already exists for this payment intent,
 * do not credit again.
 */
export function shouldCreditTokenPurchase(input: {
	purpose: string
	status: string
	tokensToCredit: number
	existingLedgerForIntent: boolean
}): { credit: boolean; reason: string } {
	if (input.purpose !== "token_purchase") {
		return { credit: false, reason: "wrong_purpose" }
	}
	if (input.status !== "succeeded") {
		return { credit: false, reason: "not_succeeded" }
	}
	if (input.tokensToCredit <= 0) {
		return { credit: false, reason: "zero_tokens" }
	}
	if (input.existingLedgerForIntent) {
		return { credit: false, reason: "already_credited" }
	}
	return { credit: true, reason: "ok" }
}

/** Flat notarization rate: 1 Qredit per session participant (includes ENP). */
export const SESSION_QREDITS_PER_SIGNER = 1 as const

/** Flat +1 Qredit when the client opts into session recording (video/REN only). */
export const SESSION_RECORDING_QREDITS_CLIENT = 1 as const

/** Flat +1 Qredit when the ENP opts into session recording (video/REN only). */
export const SESSION_RECORDING_QREDITS_ENP = 1 as const

/** Session charge entry kinds. Flat per-signer charges use `session_fee`. */
export type SessionTokenDebitEntryType =
	| "session_fee"
	| "session_liveness"
	| "session_documents"
	| "session_livekit"
	| "session_kyc"

export type SessionTokenDebit = {
	userId: string
	entryType: SessionTokenDebitEntryType
	amountTokens: number
}

function recordingOptInQreditTotal(input: {
	sessionMode?: "remote" | "in_person" | "hybrid"
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
}): number {
	if ((input.sessionMode ?? "remote") === "in_person") return 0
	return (
		(Boolean(input.clientRecordingRequested) ? SESSION_RECORDING_QREDITS_CLIENT : 0) +
		(Boolean(input.enpRecordingRequested) ? SESSION_RECORDING_QREDITS_ENP : 0)
	)
}

function buildRecordingOptInQreditBreakdown(input: {
	sessionMode: "remote" | "in_person" | "hybrid"
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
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

function buildSignerSessionDebit(
	enpUserId: string,
	participantCount: number,
	recordingTokens = 0
): SessionTokenDebit[] {
	const count = Math.max(0, Math.floor(participantCount))
	const recording = Math.max(0, Math.floor(recordingTokens))
	const amountTokens = count * SESSION_QREDITS_PER_SIGNER + recording
	if (amountTokens <= 0) return []
	return [
		{
			userId: enpUserId,
			entryType: "session_fee",
			amountTokens,
		},
	]
}

function buildConsultationSessionDebit(
	enpUserId: string,
	durationMinutes: number | null | undefined,
	recordingTokens = 0,
	isInPhilippines?: boolean | null,
	timeMultiplier?: number | null
): SessionTokenDebit[] {
	const timeTokens = consultationTimeBlockQredits(durationMinutes, {
		isInPhilippines,
		timeMultiplier,
	})
	const recording = Math.max(0, Math.floor(recordingTokens))
	const amountTokens = timeTokens + recording
	if (amountTokens <= 0) return []
	return [
		{
			userId: enpUserId,
			entryType: "session_fee",
			amountTokens,
		},
	]
}

/**
 * Build session debits charged only to the ENP wallet after a meeting ends.
 * Notarization: 1 Qredit per registered participant (including ENP), plus
 * optional recording opt-ins. Consultation: 1 Qredit per 30 minutes + recording.
 */
export function buildSessionTokenDebits(input: {
	enpUserId: string
	clientUserId: string
	witnessUserIds: string[]
	documentCount: number
	sessionMode?: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	/** Scheduled or actual duration for consultation time billing. */
	durationMinutes?: number | null
	/** Consultation only: overseas clients pay 5 Qredits / 30 min. */
	isInPhilippines?: boolean | null
	/** Consultation time Qredit multiplier (e.g. 0.5 for sales OFW promo). */
	timeMultiplier?: number | null
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
	uploadLimitMb?: number | null
}): SessionTokenDebit[] {
	const enpId = input.enpUserId.trim()
	if (!enpId) return []
	const addOnTokens = recordingOptInQreditTotal(input) + uploadLimitQreditTotal(input.uploadLimitMb)

	if ((input.appointmentPurpose ?? "notarization") === "consultation") {
		// Defensive: consultation is remote-only.
		if (input.sessionMode === "in_person") return []
		return buildConsultationSessionDebit(
			enpId,
			input.durationMinutes,
			addOnTokens,
			input.isInPhilippines,
			input.timeMultiplier
		)
	}

	const payers = new Set<string>()
	payers.add(enpId)
	const clientId = input.clientUserId.trim()
	if (clientId) payers.add(clientId)
	for (const id of input.witnessUserIds) {
		const trimmed = id.trim()
		if (trimmed && trimmed !== enpId && trimmed !== clientId) {
			payers.add(trimmed)
		}
	}

	return buildSignerSessionDebit(enpId, payers.size, addOnTokens)
}

/**
 * Build session debits from a declared participant count (includes ENP + all signers).
 * Used for pre-session Qredit estimates before guest users are registered.
 */
export function buildSessionTokenDebitsFromParticipantCount(input: {
	enpUserId: string
	participantCount: number
	documentCount: number
	sessionMode?: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	durationMinutes?: number | null
	isInPhilippines?: boolean | null
	timeMultiplier?: number | null
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
	uploadLimitMb?: number | null
}): SessionTokenDebit[] {
	const enpId = input.enpUserId.trim()
	if (!enpId) return []
	const addOnTokens = recordingOptInQreditTotal(input) + uploadLimitQreditTotal(input.uploadLimitMb)

	if ((input.appointmentPurpose ?? "notarization") === "consultation") {
		if (input.sessionMode === "in_person") return []
		return buildConsultationSessionDebit(
			enpId,
			input.durationMinutes,
			addOnTokens,
			input.isInPhilippines,
			input.timeMultiplier
		)
	}

	return buildSignerSessionDebit(enpId, input.participantCount, addOnTokens)
}

/** @deprecated REN time billing removed — kept for import compatibility. */
export const REN_MEETING_TOKEN_PER_BLOCK = 1 as const
export const REN_MEETING_TOKEN_BLOCK_MS = 30 * 60_000
/** @deprecated Prefer SESSION_RECORDING_QREDITS_CLIENT / SESSION_RECORDING_QREDITS_ENP. */
export const SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT = 1 as const
/** @deprecated Per-function billing removed. */
export const SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT = 1 as const
/** @deprecated Prefer consultationTimeBlockQredits — not used for billing. */
export const CONSULTATION_SESSION_PARTICIPANT_COUNT = 2 as const

/** Consultation Qredit billing block size (remote-only product). */
export const CONSULTATION_TOKEN_BLOCK_MINUTES = 30 as const
export const CONSULTATION_QREDITS_PER_BLOCK = 1 as const
export const CONSULTATION_QREDITS_PER_BLOCK_OVERSEAS = 5 as const
export const CONSULTATION_DEFAULT_DURATION_MINUTES = 30 as const

/**
 * Per-block consultation Qredit rate. Keep in sync with @repo/contracts.
 */
export function consultationQreditsPerBlock(isInPhilippines?: boolean | null): number {
	return isInPhilippines === false
		? CONSULTATION_QREDITS_PER_BLOCK_OVERSEAS
		: CONSULTATION_QREDITS_PER_BLOCK
}

/**
 * Consultation time Qredits: N blocks × rate per 30 minutes (minimum 1 block).
 * Keep in sync with @repo/contracts `consultationTimeBlockQredits`.
 */
export function consultationTimeBlockQredits(
	durationMinutes?: number | null,
	options?: { isInPhilippines?: boolean | null; timeMultiplier?: number | null }
): number {
	const raw = Number(durationMinutes)
	const mins =
		Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : CONSULTATION_DEFAULT_DURATION_MINUTES
	const perBlock = consultationQreditsPerBlock(options?.isInPhilippines)
	const base = Math.max(1, Math.ceil(mins / CONSULTATION_TOKEN_BLOCK_MINUTES)) * perBlock
	const multRaw = Number(options?.timeMultiplier)
	const multiplier = Number.isFinite(multRaw) && multRaw > 0 && multRaw !== 1 ? multRaw : 1
	return normalizeQreditAmount(base * multiplier)
}

export function buildConsultationTimeBlockBreakdown(
	durationMinutes?: number | null,
	options?: { isInPhilippines?: boolean | null; timeMultiplier?: number | null }
): { label: string; tokens: number }[] {
	const perBlock = consultationQreditsPerBlock(options?.isInPhilippines)
	const tokens = consultationTimeBlockQredits(durationMinutes, options)
	const baseBlocks = Math.max(
		1,
		Math.ceil(
			(Number.isFinite(Number(durationMinutes)) && Number(durationMinutes) > 0
				? Math.floor(Number(durationMinutes))
				: CONSULTATION_DEFAULT_DURATION_MINUTES) / CONSULTATION_TOKEN_BLOCK_MINUTES
		)
	)
	const multRaw = Number(options?.timeMultiplier)
	const resolved =
		Number.isFinite(multRaw) && multRaw > 0 && multRaw !== 1 ? multRaw : null
	const rateLabel = `${baseBlocks} × ${CONSULTATION_TOKEN_BLOCK_MINUTES} min × ${perBlock} Qredit${perBlock === 1 ? "" : "s"}`
	const label =
		resolved !== null && resolved !== undefined ? `${rateLabel} × ${Math.round(resolved * 100)}%` : rateLabel
	return [{ label, tokens }]
}

/**
 * Resolve billed consultation minutes: prefer actual room elapsed time, else scheduled duration.
 */
export function resolveConsultationChargeDurationMinutes(input: {
	scheduledDurationMinutes?: number | null
	roomStartedAt?: Date | string | null
	roomEndedAt?: Date | string | null
	now?: Date
}): number {
	const started =
		input.roomStartedAt instanceof Date
			? input.roomStartedAt
			: typeof input.roomStartedAt === "string" && input.roomStartedAt
				? new Date(input.roomStartedAt)
				: null
	if (started && Number.isFinite(started.getTime())) {
		const endedRaw = input.roomEndedAt
		const ended =
			endedRaw instanceof Date
				? endedRaw
				: typeof endedRaw === "string" && endedRaw
					? new Date(endedRaw)
					: (input.now ?? new Date())
		const endMs = Number.isFinite(ended.getTime())
			? ended.getTime()
			: (input.now ?? new Date()).getTime()
		const elapsedMs = Math.max(0, endMs - started.getTime())
		return Math.max(1, Math.ceil(elapsedMs / 60_000))
	}
	const scheduled = Number(input.scheduledDurationMinutes)
	return Number.isFinite(scheduled) && scheduled > 0
		? Math.floor(scheduled)
		: CONSULTATION_DEFAULT_DURATION_MINUTES
}

export type SessionTokenChargeEstimateInput = {
	expectedSessionSignerCount: number
	sessionSignerRoles?: ("enp" | "principal" | "witness")[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	durationMinutes?: number | null
	isInPhilippines?: boolean | null
	/** Consultation time Qredit multiplier (e.g. 0.5 staff OFW promo). */
	timeMultiplier?: number | null
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
	uploadLimitMb?: number | null
	enpUserId: string
}

export type SessionTokenChargeEstimate = {
	expectedSessionSignerCount: number
	participantCount: number
	documentCount: number
	livenessTokens: number
	documentTokens: number
	livekitTokens: number
	kycTokens: number
	totalTokens: number
	breakdown: { label: string; tokens: number }[]
	meetingTimeNote: string | null
}

function normalizeSessionSignerRolesLocal(
	input: ("enp" | "principal" | "witness")[] | undefined,
	count: number
): ("enp" | "principal" | "witness")[] {
	const target = Math.max(2, Math.floor(count) || 2)
	const base =
		input?.length && input.length >= 2
			? [...input]
			: (() => {
					const roles: ("enp" | "principal" | "witness")[] = ["enp", "principal"]
					while (roles.length < target) roles.push("witness")
					return roles
				})()
	if (base.length === target) return base
	if (base.length < target) {
		return [...base, ...Array.from({ length: target - base.length }, () => "witness" as const)]
	}
	return base.slice(0, target)
}

function buildSignerQreditBreakdown(
	participantCountOrRoles:
		| number
		| { principalCount: number; witnessCount: number; enpCount: number }
): { label: string; tokens: number }[] {
	const roles =
		typeof participantCountOrRoles === "number"
			? (() => {
					const count = Math.max(0, Math.floor(participantCountOrRoles))
					if (count <= 0) return { principalCount: 0, witnessCount: 0, enpCount: 0 }
					if (count === 1) return { principalCount: 0, witnessCount: 0, enpCount: 1 }
					return { enpCount: 1, principalCount: 1, witnessCount: count - 2 }
				})()
			: participantCountOrRoles
	const breakdown: { label: string; tokens: number }[] = []
	for (let i = 0; i < roles.principalCount; i++) {
		breakdown.push({ label: "1 Principal × 1 Qredit", tokens: SESSION_QREDITS_PER_SIGNER })
	}
	for (let i = 0; i < roles.witnessCount; i++) {
		breakdown.push({ label: "1 Witness × 1 Qredit", tokens: SESSION_QREDITS_PER_SIGNER })
	}
	if (roles.enpCount > 0) {
		breakdown.push({ label: "ENP × 1 Qredit", tokens: SESSION_QREDITS_PER_SIGNER })
	}
	return breakdown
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

	const locationOpts = {
		isInPhilippines: input.isInPhilippines,
		timeMultiplier: input.timeMultiplier,
	}
	const timeTokens = consultationTimeBlockQredits(input.durationMinutes, locationOpts)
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
			...buildConsultationTimeBlockBreakdown(input.durationMinutes, locationOpts),
			...recordingBreakdown,
			...uploadBreakdown,
		],
		meetingTimeNote: null,
	}
}

/**
 * Pre-session Qredit estimate from declared signer count (ENP included).
 * Keep formula in sync with @repo/contracts `estimateSessionTokenCharge`.
 */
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
		? normalizeSessionSignerRolesLocal(input.sessionSignerRoles, expectedSessionSignerCount)
		: undefined
	const participantCount = signerRoles?.length ?? expectedSessionSignerCount
	const roles = signerRoles
		? {
				enpCount: signerRoles.filter(role => role === "enp").length,
				principalCount: signerRoles.filter(role => role === "principal").length,
				witnessCount: signerRoles.filter(role => role === "witness").length,
			}
		: (() => {
				const count = Math.max(0, Math.floor(participantCount))
				if (count <= 0) return { principalCount: 0, witnessCount: 0, enpCount: 0 }
				if (count === 1) return { principalCount: 0, witnessCount: 0, enpCount: 1 }
				return { enpCount: 1, principalCount: 1, witnessCount: count - 2 }
			})()
	const recordingBreakdown = buildRecordingOptInQreditBreakdown(input)
	const uploadBreakdown = buildUploadLimitQreditBreakdown(input.uploadLimitMb)
	const totalTokens =
		participantCount * SESSION_QREDITS_PER_SIGNER +
		recordingOptInQreditTotal(input) +
		uploadLimitQreditTotal(input.uploadLimitMb)

	return {
		expectedSessionSignerCount,
		participantCount,
		documentCount,
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens: 0,
		kycTokens: 0,
		totalTokens,
		breakdown: [...buildSignerQreditBreakdown(roles), ...recordingBreakdown, ...uploadBreakdown],
		meetingTimeNote: null,
	}
}

/**
 * RON-238: a Certified True Copy costs exactly 1 Qredit per request, charged to the ENP's
 * wallet (no signer floor, no add-ons). The principal pays no platform fee for it.
 */
export const CTC_REQUEST_QREDITS = 1 as const

/** RON-238: the ENP's single Qredit debit for one Certified True Copy request. */
export function buildCtcRequestTokenDebits(enpUserId: string): SessionTokenDebit[] {
	const enpId = enpUserId.trim()
	if (!enpId) return []
	return [{ userId: enpId, entryType: "session_fee", amountTokens: CTC_REQUEST_QREDITS }]
}

/** RON-238: Qredit estimate for one Certified True Copy request (always 1, ENP only). */
export function ctcRequestTokenChargeEstimate(documentCount = 1): SessionTokenChargeEstimate {
	return {
		expectedSessionSignerCount: 1,
		participantCount: 1,
		documentCount: Math.max(0, Math.floor(documentCount)),
		livenessTokens: 0,
		documentTokens: 0,
		livekitTokens: 0,
		kycTokens: 0,
		totalTokens: CTC_REQUEST_QREDITS,
		breakdown: [{ label: "Certified True Copy request × 1 Qredit", tokens: CTC_REQUEST_QREDITS }],
		meetingTimeNote: null,
	}
}

/**
 * How many 30-minute token blocks should be charged by `nowMs`.
 * @deprecated REN time billing removed — retained for callers that still sync room timers.
 */
export function expectedMeetingTimeBlocks(startedAtMs: number, nowMs: number): number {
	const started = Number(startedAtMs)
	const now = Number(nowMs)
	if (!Number.isFinite(started) || !Number.isFinite(now)) return 1
	const elapsed = Math.max(0, now - started)
	return Math.floor(elapsed / REN_MEETING_TOKEN_BLOCK_MS) + 1
}

export function meetingEndsAtForTimeBlocks(startedAtMs: number, blocksCharged: number): Date {
	const blocks = Math.max(1, Math.floor(blocksCharged))
	return new Date(startedAtMs + blocks * REN_MEETING_TOKEN_BLOCK_MS)
}

/** Totals for previews / summaries from a debit list. */
export function summarizeSessionTokenDebits(debits: SessionTokenDebit[]): {
	livenessTokens: number
	documentTokens: number
	livekitTokens: number
	kycTokens: number
	totalTokens: number
	payerCount: number
} {
	let livenessTokens = 0
	let documentTokens = 0
	let livekitTokens = 0
	let kycTokens = 0
	let sessionFeeTokens = 0
	const payers = new Set<string>()
	for (const d of debits) {
		payers.add(d.userId)
		if (d.entryType === "session_fee") sessionFeeTokens += d.amountTokens
		else if (d.entryType === "session_liveness") livenessTokens += d.amountTokens
		else if (d.entryType === "session_documents") documentTokens += d.amountTokens
		else if (d.entryType === "session_livekit") livekitTokens += d.amountTokens
		else if (d.entryType === "session_kyc") kycTokens += d.amountTokens
	}
	return {
		livenessTokens,
		documentTokens,
		livekitTokens,
		kycTokens,
		totalTokens: sessionFeeTokens + livenessTokens + documentTokens + livekitTokens + kycTokens,
		payerCount: payers.size,
	}
}

/**
 * Apply purchased (or other) credits against outstanding debt first, then to available balance.
 */
export function applyTokenCreditAgainstDebt(input: {
	availableTokens: number
	tokenDebt: number
	creditTokens: number
}): {
	tokenDebt: number
	availableTokens: number
	debtRepaid: number
	creditedToBalance: number
} {
	const credit = Math.max(0, Math.floor(input.creditTokens))
	const debt = Math.max(0, Math.floor(input.tokenDebt))
	const available = Math.max(0, Math.floor(input.availableTokens))
	const debtRepaid = Math.min(debt, credit)
	const creditedToBalance = credit - debtRepaid
	return {
		tokenDebt: debt - debtRepaid,
		availableTokens: available + creditedToBalance,
		debtRepaid,
		creditedToBalance,
	}
}

/**
 * Session debit with optional debt for shortfall (allow session end).
 */
export function applySessionTokenDebit(input: {
	availableTokens: number
	tokenDebt: number
	chargeTokens: number
}): {
	availableTokens: number
	tokenDebt: number
	debitedFromBalance: number
	addedToDebt: number
} {
	const charge = normalizeQreditAmount(input.chargeTokens)
	const available = normalizeQreditAmount(input.availableTokens)
	const debt = normalizeQreditAmount(input.tokenDebt)
	const debitedFromBalance = Math.min(available, charge)
	const addedToDebt = normalizeQreditAmount(charge - debitedFromBalance)
	return {
		availableTokens: normalizeQreditAmount(available - debitedFromBalance),
		tokenDebt: normalizeQreditAmount(debt + addedToDebt),
		debitedFromBalance,
		addedToDebt,
	}
}

export type TokenDebtLedgerRow = {
	id: string
	entryType: string
	appointmentId: string | null
	createdAt: Date | string
	metadata: Record<string, unknown> | null
}

export type OutstandingTokenDebtItem = {
	ledgerId: string
	entryType: string
	amountTokens: number
	originalAmountTokens: number
	appointmentId: string | null
	createdAt: string
}

function metaInt(meta: Record<string, unknown> | null | undefined, key: string): number {
	const v = meta?.[key]
	const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN
	return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

function toIso(value: Date | string): string {
	return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

/**
 * Reconstruct still-open debt line items from ledger history (FIFO repay via `debt_repay`).
 * When `walletTokenDebt` is higher than reconstructed sum, append an "unspecified" remainder.
 */
export function resolveOutstandingTokenDebts(
	entries: TokenDebtLedgerRow[],
	walletTokenDebt: number
): OutstandingTokenDebtItem[] {
	const sorted = [...entries].toSorted(
		(a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
	)
	const open: OutstandingTokenDebtItem[] = []

	for (const entry of sorted) {
		const added = metaInt(entry.metadata, "addedToDebt")
		if (added > 0) {
			open.push({
				ledgerId: entry.id,
				entryType: entry.entryType,
				amountTokens: added,
				originalAmountTokens: added,
				appointmentId: entry.appointmentId,
				createdAt: toIso(entry.createdAt),
			})
		}

		if (entry.entryType !== "debt_repay") continue
		let repay = metaInt(entry.metadata, "debtRepaid")
		for (const item of open) {
			if (repay <= 0) break
			if (item.amountTokens <= 0) continue
			const take = Math.min(item.amountTokens, repay)
			item.amountTokens -= take
			repay -= take
		}
	}

	const remaining = open.filter(item => item.amountTokens > 0)
	const summed = remaining.reduce((s, item) => s + item.amountTokens, 0)
	const walletDebt = Math.max(0, Math.floor(walletTokenDebt))
	if (walletDebt > summed) {
		remaining.push({
			ledgerId: "unspecified",
			entryType: "unspecified",
			amountTokens: walletDebt - summed,
			originalAmountTokens: walletDebt - summed,
			appointmentId: null,
			createdAt: "",
		})
	}
	return remaining
}
