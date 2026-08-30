/** Keep in sync with @repo/contracts token pricing constants. */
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
 * Totals still count every registered participant (client, ENP, witnesses) for
 * liveness + LiveKit, and document count for session_documents — but all rows
 * debit `enpUserId`. Always includes 1 flat session_kyc. Guests without a
 * userId are never included.
 */
export function buildSessionTokenDebits(input: {
	enpUserId: string
	clientUserId: string
	witnessUserIds: string[]
	documentCount: number
}): SessionTokenDebit[] {
	const enpId = input.enpUserId.trim()
	if (!enpId) return []

	const payers = new Set<string>()
	payers.add(enpId)
	if (input.clientUserId.trim()) payers.add(input.clientUserId.trim())
	for (const id of input.witnessUserIds) {
		const trimmed = id.trim()
		if (trimmed) payers.add(trimmed)
	}

	const participantCount = payers.size
	const docs = Math.max(0, Math.floor(input.documentCount))
	const debits: SessionTokenDebit[] = []

	if (participantCount > 0) {
		debits.push({
			userId: enpId,
			entryType: "session_liveness",
			amountTokens: participantCount,
		})
		debits.push({
			userId: enpId,
			entryType: "session_livekit",
			amountTokens: participantCount,
		})
	}
	if (docs > 0) {
		debits.push({
			userId: enpId,
			entryType: "session_documents",
			amountTokens: docs,
		})
	}
	debits.push({
		userId: enpId,
		entryType: "session_kyc",
		amountTokens: 1,
	})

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
}): SessionTokenDebit[] {
	const enpId = input.enpUserId.trim()
	if (!enpId) return []

	const participantCount = Math.max(0, Math.floor(input.participantCount))
	const docs = Math.max(0, Math.floor(input.documentCount))
	const debits: SessionTokenDebit[] = []

	if (participantCount > 0) {
		debits.push({
			userId: enpId,
			entryType: "session_liveness",
			amountTokens: participantCount,
		})
		debits.push({
			userId: enpId,
			entryType: "session_livekit",
			amountTokens: participantCount,
		})
	}
	if (docs > 0) {
		debits.push({
			userId: enpId,
			entryType: "session_documents",
			amountTokens: docs,
		})
	}
	debits.push({
		userId: enpId,
		entryType: "session_kyc",
		amountTokens: 1,
	})

	return debits
}

export type SessionTokenChargeEstimateInput = {
	expectedSessionSignerCount: number
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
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

/** Pre-session Qredit estimate from client-declared signer count (ENP included). */
export function estimateSessionTokenCharge(
	input: SessionTokenChargeEstimateInput
): SessionTokenChargeEstimate {
	const expectedSessionSignerCount = Math.max(
		2,
		Math.floor(Number(input.expectedSessionSignerCount) || 2)
	)
	const documentCount = Math.max(0, Math.floor(Number(input.documentCount) || 0))
	const participantCount = expectedSessionSignerCount

	const debits = buildSessionTokenDebitsFromParticipantCount({
		enpUserId: input.enpUserId,
		participantCount,
		documentCount,
	})
	const summary = summarizeSessionTokenDebits(debits)

	const breakdown: { label: string; tokens: number }[] = []
	if (summary.livenessTokens > 0) {
		breakdown.push({
			label: `Session liveness (${participantCount} participant${participantCount === 1 ? "" : "s"})`,
			tokens: summary.livenessTokens,
		})
	}
	if (summary.livekitTokens > 0) {
		breakdown.push({
			label: `LiveKit (${participantCount} participant${participantCount === 1 ? "" : "s"})`,
			tokens: summary.livekitTokens,
		})
	}
	if (summary.documentTokens > 0) {
		breakdown.push({
			label: `Documents (${documentCount} document${documentCount === 1 ? "" : "s"})`,
			tokens: summary.documentTokens,
		})
	}
	if (summary.kycTokens > 0) {
		breakdown.push({ label: "Session KYC", tokens: summary.kycTokens })
	}

	const isRen =
		input.sessionMode !== "in_person"
	const meetingTimeNote = isRen
		? `+${REN_MEETING_TOKEN_PER_BLOCK} Qredit per 30 minutes during the session (not included above).`
		: null

	return {
		expectedSessionSignerCount,
		participantCount,
		documentCount,
		livenessTokens: summary.livenessTokens,
		documentTokens: summary.documentTokens,
		livekitTokens: summary.livekitTokens,
		kycTokens: summary.kycTokens,
		totalTokens: summary.totalTokens,
		breakdown,
		meetingTimeNote,
	}
}

/** REN meetings: 1 ENP token per 30-minute block. */
export const REN_MEETING_TOKEN_BLOCK_MS = 30 * 60_000
export const REN_MEETING_TOKEN_PER_BLOCK = 1 as const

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
