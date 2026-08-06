import {
	allocateTokenCreditPhp,
	cancellationFeeTokensForClient,
	CLIENT_TOKEN_PHP_PER_TOKEN,
	ENP_TOKEN_PHP_PER_TOKEN,
	applySessionTokenDebit,
	applyTokenCreditAgainstDebt,
	buildSessionTokenDebits,
	isValidTokenPurchaseAmountPhp,
	phpFromTokens,
	phpPerTokenForRole,
	resolveOutstandingTokenDebts,
	shouldCreditTokenPurchase,
	splitPhpIntoTokensAndResidual,
	summarizeSessionTokenDebits,
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	TOKEN_SIGNUP_BONUS,
	tokensFromPhp,
	tokensToCreditFromPurchaseAmount,
} from "./token-purchase"

describe("role-based token rates", () => {
	it("uses ₱50 for clients and ₱30 for ENPs", () => {
		expect(CLIENT_TOKEN_PHP_PER_TOKEN).toBe(50)
		expect(ENP_TOKEN_PHP_PER_TOKEN).toBe(30)
		expect(TOKEN_PHP_PER_TOKEN).toBe(30)
		expect(phpPerTokenForRole("client")).toBe(50)
		expect(phpPerTokenForRole("enp")).toBe(30)
	})

	it("validates purchase amounts against the buyer rate", () => {
		expect(isValidTokenPurchaseAmountPhp(50, CLIENT_TOKEN_PHP_PER_TOKEN)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(100, CLIENT_TOKEN_PHP_PER_TOKEN)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(30, CLIENT_TOKEN_PHP_PER_TOKEN)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(30, ENP_TOKEN_PHP_PER_TOKEN)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(50, ENP_TOKEN_PHP_PER_TOKEN)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MIN_PHP)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MAX_PHP)).toBe(true)
	})

	it("credits tokens at the given rate", () => {
		expect(tokensToCreditFromPurchaseAmount(50, CLIENT_TOKEN_PHP_PER_TOKEN)).toBe(1)
		expect(tokensToCreditFromPurchaseAmount(150, CLIENT_TOKEN_PHP_PER_TOKEN)).toBe(3)
		expect(tokensToCreditFromPurchaseAmount(30, ENP_TOKEN_PHP_PER_TOKEN)).toBe(1)
		expect(tokensToCreditFromPurchaseAmount(90)).toBe(3)
		expect(tokensFromPhp(75, CLIENT_TOKEN_PHP_PER_TOKEN)).toBe(1)
		expect(phpFromTokens(2, CLIENT_TOKEN_PHP_PER_TOKEN)).toBe(100)
	})

	it("shows the ₱75 cancel fee as 1.5 client tokens", () => {
		expect(cancellationFeeTokensForClient(75)).toBe(1.5)
		expect(cancellationFeeTokensForClient()).toBe(1.5)
	})

	it("splits cancel-credit PHP into tokens + residual", () => {
		expect(splitPhpIntoTokensAndResidual(175, CLIENT_TOKEN_PHP_PER_TOKEN)).toEqual({
			tokens: 3,
			residualPhp: 25,
		})
		expect(splitPhpIntoTokensAndResidual(50, CLIENT_TOKEN_PHP_PER_TOKEN)).toEqual({
			tokens: 1,
			residualPhp: 0,
		})
	})

	it("allocates quote credit from residual then tokens", () => {
		expect(
			allocateTokenCreditPhp({
				availableTokens: 2,
				residualPhp: 25,
				applyPhp: 75,
				rate: CLIENT_TOKEN_PHP_PER_TOKEN,
			})
		).toEqual({
			availableTokens: 1,
			residualPhp: 0,
			appliedPhp: 75,
			tokensDebited: 1,
		})
	})

	it("grants 3 free tokens to new users", () => {
		expect(TOKEN_SIGNUP_BONUS).toBe(3)
	})
})

describe("token purchase credit idempotency", () => {
	it("credits once for a succeeded token_purchase", () => {
		expect(
			shouldCreditTokenPurchase({
				purpose: "token_purchase",
				status: "succeeded",
				tokensToCredit: 50,
				existingLedgerForIntent: false,
			})
		).toEqual({ credit: true, reason: "ok" })
	})

	it("does not double-credit when ledger already has the payment intent", () => {
		expect(
			shouldCreditTokenPurchase({
				purpose: "token_purchase",
				status: "succeeded",
				tokensToCredit: 50,
				existingLedgerForIntent: true,
			})
		).toEqual({ credit: false, reason: "already_credited" })
	})

	it("skips non-token purposes and non-succeeded intents", () => {
		expect(
			shouldCreditTokenPurchase({
				purpose: "meeting_session",
				status: "succeeded",
				tokensToCredit: 50,
				existingLedgerForIntent: false,
			}).credit
		).toBe(false)
		expect(
			shouldCreditTokenPurchase({
				purpose: "token_purchase",
				status: "processing",
				tokensToCredit: 50,
				existingLedgerForIntent: false,
			}).credit
		).toBe(false)
	})
})

describe("session token charge formula (multi-payer)", () => {
	it("charges each registered user 1 liveness + 1 LiveKit, client pays documents", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: ["wit-1", "wit-2"],
			documentCount: 3,
		})
		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 4,
			documentTokens: 3,
			livekitTokens: 4,
			totalTokens: 11,
			payerCount: 4,
		})
		expect(debits.filter(d => d.userId === "client-1")).toEqual([
			{ userId: "client-1", entryType: "session_liveness", amountTokens: 1 },
			{ userId: "client-1", entryType: "session_livekit", amountTokens: 1 },
			{ userId: "client-1", entryType: "session_documents", amountTokens: 3 },
		])
		expect(debits.filter(d => d.userId === "enp-1")).toEqual([
			{ userId: "enp-1", entryType: "session_liveness", amountTokens: 1 },
			{ userId: "enp-1", entryType: "session_livekit", amountTokens: 1 },
		])
	})

	it("dedupes overlapping user ids and skips zero documents", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "same",
			clientUserId: "same",
			witnessUserIds: ["same", "wit-1"],
			documentCount: 0,
		})
		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 2,
			documentTokens: 0,
			livekitTokens: 2,
			totalTokens: 4,
			payerCount: 2,
		})
		expect(debits.some(d => d.entryType === "session_documents")).toBe(false)
	})

	it("treats empty payers as zero charge", () => {
		expect(
			summarizeSessionTokenDebits(
				buildSessionTokenDebits({
					enpUserId: "",
					clientUserId: "",
					witnessUserIds: [],
					documentCount: 2,
				})
			)
		).toEqual({
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			totalTokens: 0,
			payerCount: 0,
		})
	})
})

describe("token debt helpers", () => {
	it("applies purchase credit to debt before available balance", () => {
		expect(
			applyTokenCreditAgainstDebt({
				availableTokens: 2,
				tokenDebt: 5,
				creditTokens: 7,
			})
		).toEqual({
			tokenDebt: 0,
			availableTokens: 4,
			debtRepaid: 5,
			creditedToBalance: 2,
		})
	})

	it("records shortfall as debt on session debit", () => {
		expect(
			applySessionTokenDebit({
				availableTokens: 2,
				tokenDebt: 1,
				chargeTokens: 5,
			})
		).toEqual({
			availableTokens: 0,
			tokenDebt: 4,
			debitedFromBalance: 2,
			addedToDebt: 3,
		})
	})

	it("fully settles from balance when funds cover the charge", () => {
		expect(
			applySessionTokenDebit({
				availableTokens: 10,
				tokenDebt: 0,
				chargeTokens: 4,
			})
		).toEqual({
			availableTokens: 6,
			tokenDebt: 0,
			debitedFromBalance: 4,
			addedToDebt: 0,
		})
	})

	it("lists outstanding debt lines and applies FIFO repay", () => {
		const debts = resolveOutstandingTokenDebts(
			[
				{
					id: "a",
					entryType: "session_liveness",
					appointmentId: "appt-1",
					createdAt: "2026-01-01T00:00:00.000Z",
					metadata: { addedToDebt: 1 },
				},
				{
					id: "b",
					entryType: "session_livekit",
					appointmentId: "appt-1",
					createdAt: "2026-01-01T00:00:01.000Z",
					metadata: { addedToDebt: 1 },
				},
				{
					id: "c",
					entryType: "debt_repay",
					appointmentId: null,
					createdAt: "2026-01-02T00:00:00.000Z",
					metadata: { debtRepaid: 1 },
				},
			],
			1
		)
		expect(debts).toEqual([
			{
				ledgerId: "b",
				entryType: "session_livekit",
				amountTokens: 1,
				originalAmountTokens: 1,
				appointmentId: "appt-1",
				createdAt: "2026-01-01T00:00:01.000Z",
			},
		])
	})

	it("pads unspecified remainder when wallet debt exceeds reconstructed lines", () => {
		const debts = resolveOutstandingTokenDebts([], 2)
		expect(debts).toEqual([
			{
				ledgerId: "unspecified",
				entryType: "unspecified",
				amountTokens: 2,
				originalAmountTokens: 2,
				appointmentId: null,
				createdAt: "",
			},
		])
	})
})
