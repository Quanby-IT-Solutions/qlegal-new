import {
	applyRenMeetingExtensionFee,
	appointmentAcceptsQuotePaymentProof,
	REN_MEETING_BLOCK_MS,
	REN_MEETING_EXTENSION_PHP,
	renExtensionAmountStillOwedPhp,
	renExtensionClientPhpPerBlock,
	renExtensionClockAlreadyApplied,
	renMeetingEndsAfterEnpExtend,
	renMeetingExtensionOfferOpen,
} from "./ren-meeting-extension"

describe("REN meeting extension fee", () => {
	it("adds ₱50 per extra block without touching VAT", () => {
		expect(
			applyRenMeetingExtensionFee(
				{ qreditsConsumed: 2, qreditsFeePhp: 100, totalPhp: 672, vatPhp: 72 },
				1
			)
		).toEqual({
			qreditsConsumed: 3,
			qreditsFeePhp: 150,
			totalPhp: 722,
			vatPhp: 72,
		})
	})

	it("leaves the quote unchanged when no block was added", () => {
		const breakdown = { qreditsConsumed: 2, qreditsFeePhp: 100, totalPhp: 600 }
		expect(applyRenMeetingExtensionFee(breakdown, 0)).toBe(breakdown)
	})

	it("charges the client ₱50 for each extension", () => {
		expect(REN_MEETING_EXTENSION_PHP).toBe(50)
	})

	it("adds ₱50 per block when the quoted notarial total is positive", () => {
		expect(renExtensionClientPhpPerBlock(500)).toBe(50)
		expect(
			applyRenMeetingExtensionFee(
				{ qreditsConsumed: 2, qreditsFeePhp: 100, totalPhp: 600 },
				2,
				renExtensionClientPhpPerBlock(500)
			)
		).toEqual({
			qreditsConsumed: 4,
			qreditsFeePhp: 200,
			totalPhp: 700,
		})
	})

	it("leaves the client total unchanged when the quoted notarial total is ₱0", () => {
		expect(renExtensionClientPhpPerBlock(0)).toBe(0)
		const breakdown = { qreditsConsumed: 2, qreditsFeePhp: 0, totalPhp: 0 }
		expect(applyRenMeetingExtensionFee(breakdown, 2, renExtensionClientPhpPerBlock(0))).toBe(
			breakdown
		)
	})
})

describe("REN extend offer", () => {
	const endsAt = 1_000_000

	it("is open from early in the block through the end", () => {
		expect(
			renMeetingExtensionOfferOpen({ nowMs: endsAt - 25 * 60_000, meetingEndsAtMs: endsAt })
		).toBe(true)
		expect(
			renMeetingExtensionOfferOpen({ nowMs: endsAt - 5 * 60_000, meetingEndsAtMs: endsAt })
		).toBe(true)
		expect(renMeetingExtensionOfferOpen({ nowMs: endsAt, meetingEndsAtMs: endsAt })).toBe(true)
	})

	it("stays open for the short decision window after zero", () => {
		expect(renMeetingExtensionOfferOpen({ nowMs: endsAt + 60_000, meetingEndsAtMs: endsAt })).toBe(
			true
		)
		expect(
			renMeetingExtensionOfferOpen({ nowMs: endsAt + 2 * 60_000 + 1, meetingEndsAtMs: endsAt })
		).toBe(false)
	})

	it("adds 30 minutes onto the time still left", () => {
		const nowMs = endsAt - 4 * 60_000
		expect(renMeetingEndsAfterEnpExtend({ nowMs, meetingEndsAtMs: endsAt })).toBe(
			endsAt + REN_MEETING_BLOCK_MS
		)
	})

	it("adds 30 minutes from now once the block has already ended", () => {
		const nowMs = endsAt + 30_000
		expect(renMeetingEndsAfterEnpExtend({ nowMs, meetingEndsAtMs: endsAt })).toBe(
			nowMs + REN_MEETING_BLOCK_MS
		)
	})

	it("treats a clock that already moved with the request as applied", () => {
		const requestedAt = 500
		expect(
			renExtensionClockAlreadyApplied({
				extensionRequestedAtMs: requestedAt,
				meetingEndsAtMs: requestedAt + REN_MEETING_BLOCK_MS,
			})
		).toBe(true)
		expect(
			renExtensionClockAlreadyApplied({
				extensionRequestedAtMs: requestedAt,
				meetingEndsAtMs: requestedAt + 4 * 60_000,
			})
		).toBe(false)
	})
})

describe("renExtensionAmountStillOwedPhp", () => {
	it("ignores a quote payment that happened before the extension", () => {
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [{ atMs: 200, php: 50 }],
				payments: [{ atMs: 100, php: 700 }],
			})
		).toBe(50)
	})

	it("keeps ₱50 owed when only the base session fee was paid (no extension payment)", () => {
		// Base session receipt/proof cannot settle the separate ₱50 extension.
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [{ atMs: 500, php: 50 }],
				payments: [{ atMs: 100, php: 680 }],
			})
		).toBe(50)
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [{ atMs: 500, php: 50 }],
				payments: [
					{ atMs: 100, php: 680 },
					{ atMs: 600, php: 50 },
				],
			})
		).toBe(0)
	})

	it("is paid when a later payment covers the extension", () => {
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [{ atMs: 200, php: 50 }],
				payments: [
					{ atMs: 100, php: 700 },
					{ atMs: 300, php: 50 },
				],
			})
		).toBe(0)
	})

	it("lets one payment after two extensions cover both", () => {
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [
					{ atMs: 200, php: 50 },
					{ atMs: 300, php: 50 },
				],
				payments: [{ atMs: 400, php: 100 }],
			})
		).toBe(0)
	})

	it("still owes the second block after only the first was paid", () => {
		expect(
			renExtensionAmountStillOwedPhp({
				extensions: [
					{ atMs: 200, php: 50 },
					{ atMs: 400, php: 50 },
				],
				payments: [{ atMs: 300, php: 50 }],
			})
		).toBe(50)
	})
})

describe("appointmentAcceptsQuotePaymentProof", () => {
	it("allows a direct quote that is still unpaid", () => {
		expect(
			appointmentAcceptsQuotePaymentProof({
				status: "quote_sent",
				quotePaymentChannel: "external",
				hasOpenRenExtensionIntent: false,
			})
		).toBe(true)
	})

	it("allows a live session with an open extra-30-minute payment", () => {
		expect(
			appointmentAcceptsQuotePaymentProof({
				status: "in_session",
				quotePaymentChannel: "altpaynet",
				hasOpenRenExtensionIntent: true,
			})
		).toBe(true)
		expect(
			appointmentAcceptsQuotePaymentProof({
				status: "confirmed",
				quotePaymentChannel: null,
				hasOpenRenExtensionIntent: true,
			})
		).toBe(true)
	})

	it("rejects a live session that has no extra-30-minute payment", () => {
		expect(
			appointmentAcceptsQuotePaymentProof({
				status: "in_session",
				quotePaymentChannel: "external",
				hasOpenRenExtensionIntent: false,
			})
		).toBe(false)
	})
})
