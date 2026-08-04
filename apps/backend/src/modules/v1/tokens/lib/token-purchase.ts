/** Keep in sync with @repo/contracts token pricing constants. */
export const TOKEN_PHP_PER_TOKEN = 30 as const
export const TOKEN_PURCHASE_MIN_PHP = TOKEN_PHP_PER_TOKEN
/** Floor to a multiple of TOKEN_PHP_PER_TOKEN so max is always a valid purchase amount. */
export const TOKEN_PURCHASE_MAX_PHP = 49_980 as const
/** Free tokens credited once when a new user's wallet is created. */
export const TOKEN_SIGNUP_BONUS = 3 as const

/** ₱30 = 1 token; only whole tokens are credited. */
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

export type SessionTokenDebit = {
	userId: string
	entryType: SessionTokenDebitEntryType
	amountTokens: number
}

/**
 * Build per-user session debits:
 * - Each registered payer (client, ENP, witnesses / room guests with userId): 1 liveness + 1 LiveKit
 * - Client only: 1 token per notarized document
 * - Guests without a userId are never included (callers must only pass registered ids)
 */
export function buildSessionTokenDebits(input: {
	enpUserId: string
	clientUserId: string
	witnessUserIds: string[]
	documentCount: number
}): SessionTokenDebit[] {
	const payers = new Set<string>()
	if (input.enpUserId.trim()) payers.add(input.enpUserId.trim())
	if (input.clientUserId.trim()) payers.add(input.clientUserId.trim())
	for (const id of input.witnessUserIds) {
		const trimmed = id.trim()
		if (trimmed) payers.add(trimmed)
	}

	const debits: SessionTokenDebit[] = []
	for (const userId of payers) {
		debits.push({ userId, entryType: "session_liveness", amountTokens: 1 })
		debits.push({ userId, entryType: "session_livekit", amountTokens: 1 })
	}

	const docs = Math.max(0, Math.floor(input.documentCount))
	const clientId = input.clientUserId.trim()
	if (clientId && docs > 0) {
		debits.push({
			userId: clientId,
			entryType: "session_documents",
			amountTokens: docs,
		})
	}

	return debits
}

/** Totals for previews / summaries from a debit list. */
export function summarizeSessionTokenDebits(debits: SessionTokenDebit[]): {
	livenessTokens: number
	documentTokens: number
	livekitTokens: number
	totalTokens: number
	payerCount: number
} {
	let livenessTokens = 0
	let documentTokens = 0
	let livekitTokens = 0
	const payers = new Set<string>()
	for (const d of debits) {
		payers.add(d.userId)
		if (d.entryType === "session_liveness") livenessTokens += d.amountTokens
		else if (d.entryType === "session_documents") documentTokens += d.amountTokens
		else if (d.entryType === "session_livekit") livekitTokens += d.amountTokens
	}
	return {
		livenessTokens,
		documentTokens,
		livekitTokens,
		totalTokens: livenessTokens + documentTokens + livekitTokens,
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
