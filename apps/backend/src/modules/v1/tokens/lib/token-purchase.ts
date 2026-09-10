/** Keep in sync with @repo/contracts SESSION_LIVENESS_KYC_QREDITS_PER_PARTICIPANT. */
const SESSION_LIVENESS_KYC_QREDITS_PER_PARTICIPANT = 1.5 as const

function sessionLivenessKycQredits(participantCount: number): number {
	const count = Math.max(0, Math.floor(participantCount))
	return count * SESSION_LIVENESS_KYC_QREDITS_PER_PARTICIPANT
}

function sessionLivenessKycLedgerQredits(participantCount: number): number {
	return Math.ceil(sessionLivenessKycQredits(participantCount))
}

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

/** Session charge entry kinds (multi-payer). Legacy `session_fee` is historical only. */
export type SessionTokenDebitEntryType =
	| "session_liveness"
	| "session_documents"
	| "session_livekit"
	| "session_kyc"

export type SessionTokenDebit = {
	userId: string
	entryType: SessionTokenDebitEntryType
	amountTokens: number
}

/**
 * Build session debits charged only to the ENP wallet after a meeting ends.
 * Per participant: 1.5 Liveness + KYC, 1 Recorded Live Session (REN only), 1 Blockchain storage.
 * Ledger uses whole Qredits for the liveness+KYC bundle.
 */
export function buildSessionTokenDebits(input: {
	enpUserId: string
	clientUserId: string
	witnessUserIds: string[]
	documentCount: number
	sessionMode?: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
}): SessionTokenDebit[] {
	const enpId = input.enpUserId.trim()
	if (!enpId) return []

	if ((input.appointmentPurpose ?? "notarization") === "consultation") {
		if (input.sessionMode === "in_person") return []
		return [
			{
				userId: enpId,
				entryType: "session_livekit",
				amountTokens: 2,
			},
		]
	}

	const payers = new Set<string>()
	payers.add(enpId)
	const clientId = input.clientUserId.trim()
	if (clientId) payers.add(clientId)
	const witnessIds: string[] = []
	for (const id of input.witnessUserIds) {
		const trimmed = id.trim()
		if (trimmed && trimmed !== enpId && trimmed !== clientId) {
			payers.add(trimmed)
			witnessIds.push(trimmed)
		}
	}

	const participantCount = payers.size
	const debits: SessionTokenDebit[] = []
	const sessionMode = input.sessionMode ?? "remote"
	const inclusion = {
		includePrincipal:
			sessionMode !== "in_person" && Boolean(input.clientRecordingRequested),
		includeWitness:
			sessionMode !== "in_person" &&
			(Boolean(input.clientRecordingRequested) || Boolean(input.enpRecordingRequested)),
		includeEnp: sessionMode !== "in_person" && Boolean(input.enpRecordingRequested),
	}
	const recordedUsers = new Set<string>()
	if (inclusion.includeEnp) recordedUsers.add(enpId)
	if (inclusion.includePrincipal && clientId) recordedUsers.add(clientId)
	if (inclusion.includeWitness) {
		for (const id of witnessIds) recordedUsers.add(id)
	}
	const recordedLiveCount = recordedUsers.size

	if (participantCount > 0) {
		debits.push({
			userId: enpId,
			entryType: "session_liveness",
			amountTokens: sessionLivenessKycLedgerQredits(participantCount),
		})
		if (recordedLiveCount > 0) {
			debits.push({
				userId: enpId,
				entryType: "session_livekit",
				amountTokens: recordedLiveCount,
			})
		}
		debits.push({
			userId: enpId,
			entryType: "session_documents",
			amountTokens: participantCount,
		})
	}

	return debits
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
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
}): SessionTokenDebit[] {
	const enpId = input.enpUserId.trim()
	if (!enpId) return []

	if ((input.appointmentPurpose ?? "notarization") === "consultation") {
		if (input.sessionMode === "in_person") return []
		return [
			{
				userId: enpId,
				entryType: "session_livekit",
				amountTokens: 2,
			},
		]
	}

	const participantCount = Math.max(0, Math.floor(input.participantCount))
	const roles = sessionParticipantRoles(participantCount)
	const sessionMode = input.sessionMode ?? "remote"
	const clientOpted = sessionMode !== "in_person" && Boolean(input.clientRecordingRequested)
	const enpOpted = sessionMode !== "in_person" && Boolean(input.enpRecordingRequested)
	let recordedLiveCount = 0
	if (clientOpted) recordedLiveCount += roles.principalCount
	if (clientOpted || enpOpted) recordedLiveCount += roles.witnessCount
	if (enpOpted) recordedLiveCount += roles.enpCount

	const debits: SessionTokenDebit[] = []

	if (participantCount > 0) {
		debits.push({
			userId: enpId,
			entryType: "session_liveness",
			amountTokens: sessionLivenessKycLedgerQredits(participantCount),
		})
		if (recordedLiveCount > 0) {
			debits.push({
				userId: enpId,
				entryType: "session_livekit",
				amountTokens: recordedLiveCount,
			})
		}
		debits.push({
			userId: enpId,
			entryType: "session_documents",
			amountTokens: participantCount,
		})
	}

	return debits
}

/** REN meetings: 1 ENP token per 30-minute block. Keep in sync with @repo/contracts. */
export const REN_MEETING_TOKEN_PER_BLOCK = 1 as const
export const REN_MEETING_TOKEN_BLOCK_MS = 30 * 60_000
export const SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT = 1 as const
export const SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT = 1 as const
export const CONSULTATION_SESSION_PARTICIPANT_COUNT = 2 as const

export type SessionTokenChargeEstimateInput = {
	expectedSessionSignerCount: number
	sessionSignerRoles?: ("enp" | "principal" | "witness")[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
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

type SessionParticipantRoles = {
	principalCount: number
	witnessCount: number
	enpCount: number
}

function sessionParticipantRolesFromSignerRoles(
	roles: ("enp" | "principal" | "witness")[]
): SessionParticipantRoles {
	return {
		enpCount: roles.filter(role => role === "enp").length,
		principalCount: roles.filter(role => role === "principal").length,
		witnessCount: roles.filter(role => role === "witness").length,
	}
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

function sessionParticipantRoles(participantCount: number): SessionParticipantRoles {
	const count = Math.max(0, Math.floor(participantCount))
	if (count <= 0) return { principalCount: 0, witnessCount: 0, enpCount: 0 }
	if (count === 1) return { principalCount: 0, witnessCount: 0, enpCount: 1 }
	return {
		enpCount: 1,
		principalCount: 1,
		witnessCount: count - 2,
	}
}

function buildRenSessionTokenBreakdown(
	roles: SessionParticipantRoles,
	options?: {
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

function buildConsultationSessionTokenBreakdown(): { label: string; tokens: number }[] {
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
		? sessionParticipantRolesFromSignerRoles(signerRoles)
		: sessionParticipantRoles(participantCount)

	const isRen = input.sessionMode !== "in_person"
	const clientOpted = isRen && Boolean(input.clientRecordingRequested)
	const enpOpted = isRen && Boolean(input.enpRecordingRequested)
	const includePrincipal = clientOpted
	const includeWitness = clientOpted || enpOpted
	const includeEnp = enpOpted
	let livekitTokens = 0
	if (includePrincipal) livekitTokens += roles.principalCount
	if (includeWitness) livekitTokens += roles.witnessCount
	if (includeEnp) livekitTokens += roles.enpCount
	livekitTokens *= SESSION_RECORDED_LIVE_QREDITS_PER_PARTICIPANT
	const livenessKycTokens = sessionLivenessKycQredits(participantCount)
	const documentTokens = participantCount * SESSION_BLOCKCHAIN_STORAGE_QREDITS_PER_PARTICIPANT
	const totalTokens = livenessKycTokens + livekitTokens + documentTokens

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
		breakdown: buildRenSessionTokenBreakdown(roles, {
			includePrincipalRecordedLive: includePrincipal,
			includeWitnessRecordedLive: includeWitness,
			includeEnpRecordedLive: includeEnp,
		}),
		meetingTimeNote,
	}
}

/**
 * How many 30-minute token blocks should be charged by `nowMs`.
 * Block 1 covers [0, 30m); at exactly 30m block 2 begins.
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
	const payers = new Set<string>()
	for (const d of debits) {
		payers.add(d.userId)
		if (d.entryType === "session_liveness") livenessTokens += d.amountTokens
		else if (d.entryType === "session_documents") documentTokens += d.amountTokens
		else if (d.entryType === "session_livekit") livekitTokens += d.amountTokens
		else if (d.entryType === "session_kyc") kycTokens += d.amountTokens
	}
	return {
		livenessTokens,
		documentTokens,
		livekitTokens,
		kycTokens,
		totalTokens: livenessTokens + documentTokens + livekitTokens + kycTokens,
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
	const charge = Math.max(0, Math.floor(input.chargeTokens))
	const available = Math.max(0, Math.floor(input.availableTokens))
	const debt = Math.max(0, Math.floor(input.tokenDebt))
	const debitedFromBalance = Math.min(available, charge)
	const addedToDebt = charge - debitedFromBalance
	return {
		availableTokens: available - debitedFromBalance,
		tokenDebt: debt + addedToDebt,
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
