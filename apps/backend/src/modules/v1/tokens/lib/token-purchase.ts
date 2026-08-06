/** Keep in sync with @repo/contracts token pricing constants. */
export const CLIENT_TOKEN_PHP_PER_TOKEN = 50 as const
export const ENP_TOKEN_PHP_PER_TOKEN = 30 as const
/** @deprecated Prefer role-specific rates. Alias of ENP rate. */
export const TOKEN_PHP_PER_TOKEN = ENP_TOKEN_PHP_PER_TOKEN
export const TOKEN_PURCHASE_MIN_PHP = ENP_TOKEN_PHP_PER_TOKEN
/** Floor to a multiple of the smaller rate so max is always a valid purchase amount. */
export const TOKEN_PURCHASE_MAX_PHP = 49_980 as const
/** Free tokens credited once when a new user's wallet is created. */
export const TOKEN_SIGNUP_BONUS = 3 as const

export type TokenPayerRole = "client" | "enp"

export function phpPerTokenForRole(role: TokenPayerRole): number {
	return role === "enp" ? ENP_TOKEN_PHP_PER_TOKEN : CLIENT_TOKEN_PHP_PER_TOKEN
}

export function tokensFromPhp(php: number, rate: number): number {
	const n = Math.max(0, Math.floor(Number(php) || 0))
	const r = Math.max(1, Math.floor(Number(rate) || 0))
	return Math.floor(n / r)
}

export function phpFromTokens(tokens: number, rate: number): number {
	const t = Math.max(0, Math.floor(Number(tokens) || 0))
	const r = Math.max(1, Math.floor(Number(rate) || 0))
	return t * r
}

/** Split PHP into whole tokens + residual pesos at the given rate. */
export function splitPhpIntoTokensAndResidual(
	php: number,
	rate: number
): { tokens: number; residualPhp: number } {
	const n = Math.max(0, Math.floor(Number(php) || 0))
	const r = Math.max(1, Math.floor(Number(rate) || 0))
	return { tokens: Math.floor(n / r), residualPhp: n % r }
}

/** Client cancel/no-show fee in tokens (₱75 / ₱50 = 1.5). */
export function cancellationFeeTokensForClient(feePhp = 75): number {
	return Math.max(0, Number(feePhp) || 0) / CLIENT_TOKEN_PHP_PER_TOKEN
}

/** ₱ → tokens at the given rate; only whole tokens are credited. */
export function tokensToCreditFromPurchaseAmount(amountPhp: number, rate = TOKEN_PHP_PER_TOKEN): number {
	return tokensFromPhp(amountPhp, rate)
}

export function isValidTokenPurchaseAmountPhp(
	amountPhp: number,
	rate = TOKEN_PHP_PER_TOKEN
): boolean {
	const n = Math.floor(Number(amountPhp) || 0)
	const r = Math.max(1, Math.floor(Number(rate) || 0))
	if (n < r || n > TOKEN_PURCHASE_MAX_PHP) return false
	return n % r === 0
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

/**
 * Spend PHP credit from tokens + residual (client cancel credits applied to quotes).
 * Prefers residual pesos, then whole tokens.
 */
export function allocateTokenCreditPhp(input: {
	availableTokens: number
	residualPhp: number
	applyPhp: number
	rate: number
}): {
	availableTokens: number
	residualPhp: number
	appliedPhp: number
	tokensDebited: number
} {
	const rate = Math.max(1, Math.floor(input.rate))
	let tokens = Math.max(0, Math.floor(input.availableTokens))
	let residual = Math.max(0, Math.floor(input.residualPhp))
	let need = Math.max(0, Math.floor(input.applyPhp))
	let applied = 0
	let tokensDebited = 0

	const fromResidual = Math.min(residual, need)
	residual -= fromResidual
	need -= fromResidual
	applied += fromResidual

	const tokensNeeded = Math.ceil(need / rate)
	const takeTokens = Math.min(tokens, tokensNeeded)
	if (takeTokens > 0) {
		const phpFromTok = takeTokens * rate
		tokens -= takeTokens
		tokensDebited = takeTokens
		if (phpFromTok > need) {
			residual += phpFromTok - need
			applied += need
			need = 0
		} else {
			applied += phpFromTok
			need -= phpFromTok
		}
	}

	return {
		availableTokens: tokens,
		residualPhp: residual,
		appliedPhp: applied,
		tokensDebited,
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
