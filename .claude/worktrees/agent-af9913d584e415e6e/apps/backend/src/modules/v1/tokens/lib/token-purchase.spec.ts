import {
	applySessionTokenDebit,
	applyTokenCreditAgainstDebt,
	buildSessionTokenDebits,
	buildSessionTokenDebitsFromParticipantCount,
	estimateSessionTokenCharge,
	expectedMeetingTimeBlocks,
	isValidTokenPurchaseAmountPhp,
	meetingEndsAtForTimeBlocks,
	REN_MEETING_TOKEN_BLOCK_MS,
	resolveOutstandingTokenDebts,
	shouldCreditTokenPurchase,
	summarizeSessionTokenDebits,
	TOKEN_PHP_PER_TOKEN,
	TOKEN_PURCHASE_MAX_PHP,
	TOKEN_PURCHASE_MIN_PHP,
	TOKEN_SIGNUP_BONUS,
	tokensToCreditFromPurchaseAmount,
} from "./token-purchase"

describe("token purchase validation", () => {
	it("accepts amounts that are multiples of ₱50 within min–max", () => {
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MIN_PHP)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(100)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(500)).toBe(true)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MAX_PHP)).toBe(true)
	})

	it("rejects amounts below min, above max, or not multiples of ₱50", () => {
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MIN_PHP - 1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(30)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(TOKEN_PURCHASE_MAX_PHP + 1)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(0)).toBe(false)
		expect(isValidTokenPurchaseAmountPhp(-50)).toBe(false)
	})

	it("credits 1 token per ₱50 (floored)", () => {
		expect(TOKEN_PHP_PER_TOKEN).toBe(50)
		expect(tokensToCreditFromPurchaseAmount(50)).toBe(1)
		expect(tokensToCreditFromPurchaseAmount(150)).toBe(3)
		expect(tokensToCreditFromPurchaseAmount(160)).toBe(3)
		expect(tokensToCreditFromPurchaseAmount(0)).toBe(0)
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

describe("session token charge formula (ENP-only payer)", () => {
	it("aggregates liveness + KYC, recorded live, and blockchain onto the ENP wallet", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: ["wit-1", "wit-2"],
			documentCount: 3,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
		})
		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 6,
			documentTokens: 4,
			livekitTokens: 4,
			kycTokens: 0,
			totalTokens: 14,
			payerCount: 1,
		})
		expect(debits.every(d => d.userId === "enp-1")).toBe(true)
		expect(debits).toEqual([
			{ userId: "enp-1", entryType: "session_liveness", amountTokens: 6 },
			{ userId: "enp-1", entryType: "session_livekit", amountTokens: 4 },
			{ userId: "enp-1", entryType: "session_documents", amountTokens: 4 },
		])
	})

	it("charges only live session for remote consultation", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: [],
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
		})
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_livekit", amountTokens: 2 }])
	})

	it("skips all debits for in-person consultation", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: [],
			documentCount: 1,
			sessionMode: "in_person",
			appointmentPurpose: "consultation",
		})
		expect(debits).toEqual([])
	})

	it("dedupes overlapping user ids and still charges blockchain per participant", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "same",
			clientUserId: "same",
			witnessUserIds: ["same", "wit-1"],
			documentCount: 0,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
		})
		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 3,
			documentTokens: 2,
			livekitTokens: 2,
			kycTokens: 0,
			totalTokens: 7,
			payerCount: 1,
		})
		expect(debits.every(d => d.userId === "same")).toBe(true)
		expect(debits.some(d => d.entryType === "session_documents")).toBe(true)
		expect(debits.some(d => d.entryType === "session_kyc")).toBe(false)
	})

	it("returns no charges without an ENP (fail closed)", () => {
		expect(
			summarizeSessionTokenDebits(
				buildSessionTokenDebits({
					enpUserId: "",
					clientUserId: "client-1",
					witnessUserIds: ["wit-1"],
					documentCount: 2,
				})
			)
		).toEqual({
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 0,
			payerCount: 0,
		})
	})
})

describe("estimateSessionTokenCharge", () => {
	it("estimates REN components for default two signers", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate).toMatchObject({
			expectedSessionSignerCount: 2,
			participantCount: 2,
			documentCount: 1,
			livenessTokens: 3,
			livekitTokens: 2,
			documentTokens: 2,
			kycTokens: 0,
			totalTokens: 7,
		})
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Principal Recorded Live Session", tokens: 1 },
			{ label: "ENP Recorded Live Session", tokens: 1 },
			{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
			{ label: "ENP Blockchain doc storage & security", tokens: 1 },
		])
	})

	it("omits Recorded Live Session for in-person (IEN) sessions", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(5)
		expect(estimate.livekitTokens).toBe(0)
		expect(estimate.breakdown.some(line => line.label.includes("Recorded Live"))).toBe(false)
	})

	it("omits Recorded Live Session when recording is not requested", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(5)
		expect(estimate.livekitTokens).toBe(0)
		expect(estimate.breakdown.some(line => line.label.includes("Recorded Live"))).toBe(false)
	})

	it("returns zero Qredits for in-person consultation", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			appointmentPurpose: "consultation",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(0)
		expect(estimate.breakdown).toEqual([])
	})

	it("charges live session only for remote consultation", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(2)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Client Live Session", tokens: 1 },
			{ label: "ENP Live Session", tokens: 1 },
		])
	})

	it("scales all per-participant components with declared signer count", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 4,
			documentCount: 2,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(14)
		expect(estimate.participantCount).toBe(4)
		expect(estimate.meetingTimeNote).toContain("+1 Qredit per 30 minutes")
	})

	it("floors invalid signer counts to minimum of two", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 0,
			documentCount: 1,
			sessionMode: "hybrid",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.expectedSessionSignerCount).toBe(2)
		expect(estimate.participantCount).toBe(2)
	})
})

describe("buildSessionTokenDebitsFromParticipantCount", () => {
	it("maps participant count directly without synthesizing witness user ids", () => {
		const debits = buildSessionTokenDebitsFromParticipantCount({
			enpUserId: "enp-1",
			participantCount: 4,
			documentCount: 3,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
		})

		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 6,
			documentTokens: 4,
			livekitTokens: 4,
			kycTokens: 0,
			totalTokens: 14,
			payerCount: 1,
		})
	})

	it("skips Recorded Live Session debits for in-person sessions", () => {
		const debits = buildSessionTokenDebitsFromParticipantCount({
			enpUserId: "enp-1",
			participantCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
		})

		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 3,
			documentTokens: 2,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 5,
			payerCount: 1,
		})
		expect(debits.some(d => d.entryType === "session_livekit")).toBe(false)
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

describe("REN meeting time token blocks", () => {
	const started = Date.parse("2026-08-12T10:00:00.000Z")

	it("charges block 1 from meeting start through just under 30 minutes", () => {
		expect(expectedMeetingTimeBlocks(started, started)).toBe(1)
		expect(expectedMeetingTimeBlocks(started, started + REN_MEETING_TOKEN_BLOCK_MS - 1)).toBe(1)
	})

	it("starts block 2 at exactly 30 minutes elapsed", () => {
		expect(expectedMeetingTimeBlocks(started, started + REN_MEETING_TOKEN_BLOCK_MS)).toBe(2)
		expect(expectedMeetingTimeBlocks(started, started + REN_MEETING_TOKEN_BLOCK_MS * 2 - 1)).toBe(2)
		expect(expectedMeetingTimeBlocks(started, started + REN_MEETING_TOKEN_BLOCK_MS * 2)).toBe(3)
	})

	it("extends meetingEndsAt by one block per charged block", () => {
		expect(meetingEndsAtForTimeBlocks(started, 1).toISOString()).toBe(
			new Date(started + REN_MEETING_TOKEN_BLOCK_MS).toISOString()
		)
		expect(meetingEndsAtForTimeBlocks(started, 3).toISOString()).toBe(
			new Date(started + REN_MEETING_TOKEN_BLOCK_MS * 3).toISOString()
		)
		expect(meetingEndsAtForTimeBlocks(started, 0).toISOString()).toBe(
			new Date(started + REN_MEETING_TOKEN_BLOCK_MS).toISOString()
		)
	})
})
