import {
	applySessionTokenDebit,
	applyTokenCreditAgainstDebt,
	buildSessionTokenDebits,
	buildSessionTokenDebitsFromParticipantCount,
	consultationTimeBlockQredits,
	estimateSessionTokenCharge,
	expectedMeetingTimeBlocks,
	isValidTokenPurchaseAmountPhp,
	meetingEndsAtForTimeBlocks,
	REN_MEETING_TOKEN_BLOCK_MS,
	resolveConsultationChargeDurationMinutes,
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
	it("charges 1 Qredit per registered participant on the ENP wallet", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: ["wit-1", "wit-2"],
			documentCount: 3,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
		})
		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 4,
			payerCount: 1,
		})
		expect(debits.every(d => d.userId === "enp-1")).toBe(true)
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 4 }])
	})

	it("adds 1 Qredit to the ENP debit when the client chose the 50 MB upload limit", () => {
		const base = {
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: [],
			documentCount: 1,
			sessionMode: "in_person" as const,
		}
		expect(buildSessionTokenDebits({ ...base, uploadLimitMb: 50 })).toEqual([
			{ userId: "enp-1", entryType: "session_fee", amountTokens: 3 },
		])
		expect(buildSessionTokenDebits({ ...base, uploadLimitMb: 25 })).toEqual([
			{ userId: "enp-1", entryType: "session_fee", amountTokens: 2 },
		])
		expect(
			buildSessionTokenDebitsFromParticipantCount({
				enpUserId: "enp-1",
				participantCount: 2,
				documentCount: 1,
				sessionMode: "remote",
				uploadLimitMb: 50,
			})
		).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 3 }])

		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			uploadLimitMb: 50,
			enpUserId: "enp-1",
		})
		expect(estimate.totalTokens).toBe(3)
		expect(estimate.breakdown.at(-1)).toEqual({
			label: "Upload limit upgrade (50 MB) × 1 Qredit",
			tokens: 1,
		})
	})

	it("adds recording opt-in Qredits to the session_fee debit", () => {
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
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 6,
			payerCount: 1,
		})
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 6 }])
	})

	it("charges 1 Qredit for default 30 min consultation", () => {
		const debits = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: [],
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
		})
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 1 }])
	})

	it("charges consultation Qredits from durationMinutes (1 per 30 min)", () => {
		const sixty = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: [],
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 60,
		})
		const ninety = buildSessionTokenDebits({
			enpUserId: "enp-1",
			clientUserId: "client-1",
			witnessUserIds: [],
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 90,
		})
		expect(sixty).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 2 }])
		expect(ninety).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 3 }])
	})

	it("skips all debits for defensive in_person consultation rows", () => {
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

	it("dedupes overlapping user ids and charges once per unique participant", () => {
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
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 4,
			payerCount: 1,
		})
		expect(debits.every(d => d.userId === "same")).toBe(true)
		expect(debits).toEqual([{ userId: "same", entryType: "session_fee", amountTokens: 4 }])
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
	it("estimates flat per-signer total for default two signers", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})

		expect(estimate).toMatchObject({
			expectedSessionSignerCount: 2,
			participantCount: 2,
			documentCount: 1,
			livenessTokens: 0,
			livekitTokens: 0,
			documentTokens: 0,
			kycTokens: 0,
			totalTokens: 2,
		})
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("charges the same flat rate for in-person (IEN) sessions", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(2)
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("adds recording opt-in Qredits for remote sessions", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(4)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
			{ label: "Client recording × 1 Qredit", tokens: 1 },
			{ label: "ENP recording × 1 Qredit", tokens: 1 },
		])
	})

	it("returns zero Qredits for defensive in_person consultation rows", () => {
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

	it("charges 1 Qredit for default 30 min consultation", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(1)
		expect(estimate.breakdown).toEqual([{ label: "1 × 30 min × 1 Qredit", tokens: 1 }])
	})

	it("scales consultation Qredits by durationMinutes", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 90,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(3)
		expect(estimate.breakdown).toEqual([{ label: "3 × 30 min × 1 Qredit", tokens: 3 }])
	})

	it("adds recording opt-ins on top of consultation time blocks", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 30,
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(3)
		expect(estimate.breakdown).toEqual([
			{ label: "1 × 30 min × 1 Qredit", tokens: 1 },
			{ label: "Client recording × 1 Qredit", tokens: 1 },
			{ label: "ENP recording × 1 Qredit", tokens: 1 },
		])
	})

	it("applies staff OFW 50% time multiplier on overseas consultation estimates", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 0,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 30,
			isInPhilippines: false,
			timeMultiplier: 0.5,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(2.5)
		expect(estimate.breakdown).toEqual([
			{ label: "1 × 30 min × 5 Qredits × 50%", tokens: 2.5 },
		])
	})

	it("scales with declared signer count and has no meeting time note", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 4,
			documentCount: 2,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(4)
		expect(estimate.participantCount).toBe(4)
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("floors invalid signer counts to minimum of two", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 0,
			documentCount: 1,
			sessionMode: "hybrid",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})

		expect(estimate.expectedSessionSignerCount).toBe(2)
		expect(estimate.participantCount).toBe(2)
	})
})

describe("buildSessionTokenDebitsFromParticipantCount", () => {
	it("maps participant count to a single session_fee debit", () => {
		const debits = buildSessionTokenDebitsFromParticipantCount({
			enpUserId: "enp-1",
			participantCount: 4,
			documentCount: 3,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
		})

		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 4,
			payerCount: 1,
		})
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 4 }])
	})

	it("includes recording opt-in Qredits with participant-count debits", () => {
		const debits = buildSessionTokenDebitsFromParticipantCount({
			enpUserId: "enp-1",
			participantCount: 4,
			documentCount: 3,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
		})

		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 6 }])
	})

	it("charges the same flat rate for in-person sessions", () => {
		const debits = buildSessionTokenDebitsFromParticipantCount({
			enpUserId: "enp-1",
			participantCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
		})

		expect(summarizeSessionTokenDebits(debits)).toEqual({
			livenessTokens: 0,
			documentTokens: 0,
			livekitTokens: 0,
			kycTokens: 0,
			totalTokens: 2,
			payerCount: 1,
		})
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 2 }])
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

describe("consultation time-block Qredits", () => {
	it("bills 1 Qredit per 30 minutes with a minimum of 1", () => {
		expect(consultationTimeBlockQredits(30)).toBe(1)
		expect(consultationTimeBlockQredits(60)).toBe(2)
		expect(consultationTimeBlockQredits(90)).toBe(3)
		expect(consultationTimeBlockQredits(null)).toBe(1)
		expect(consultationTimeBlockQredits(undefined)).toBe(1)
		expect(consultationTimeBlockQredits(30, { isInPhilippines: false })).toBe(5)
		expect(consultationTimeBlockQredits(60, { isInPhilippines: false })).toBe(10)
		expect(consultationTimeBlockQredits(90, { isInPhilippines: false })).toBe(15)
		expect(
			consultationTimeBlockQredits(30, { isInPhilippines: false, timeMultiplier: 0.5 })
		).toBe(2.5)
	})

	it("debits fractional OFW promo Qredits from the wallet math helper", () => {
		expect(
			applySessionTokenDebit({
				availableTokens: 10,
				tokenDebt: 0,
				chargeTokens: 2.5,
			})
		).toEqual({
			availableTokens: 7.5,
			tokenDebt: 0,
			debitedFromBalance: 2.5,
			addedToDebt: 0,
		})
	})

	it("prefers actual room elapsed minutes over scheduled duration", () => {
		const started = new Date("2026-08-12T10:00:00.000Z")
		const ended = new Date("2026-08-12T10:45:00.000Z")
		expect(
			resolveConsultationChargeDurationMinutes({
				scheduledDurationMinutes: 60,
				roomStartedAt: started,
				roomEndedAt: ended,
			})
		).toBe(45)
		expect(
			resolveConsultationChargeDurationMinutes({
				scheduledDurationMinutes: 60,
				roomStartedAt: null,
				roomEndedAt: null,
			})
		).toBe(60)
	})
})
