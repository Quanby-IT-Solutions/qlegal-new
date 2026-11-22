import {
	CTC_PAYMENT_CHANNEL_MESSAGE,
	CTC_ZERO_FEE_MESSAGE,
	ctcApprovalGranted,
	ctcDenialReasonLines,
	ctcQuotePaymentError,
	effectiveQuoteNotarizationTypes,
	isCtcOnlyUpload,
	reviewRequiresCtcDecision,
	shapeCtcDecision,
} from "./ctc-decision"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

describe("ctc-decision (RON-125)", () => {
	describe("reviewRequiresCtcDecision", () => {
		it("gates when the review itself is a Certified True Copy", () => {
			expect(reviewRequiresCtcDecision({ notarizationType: "copy_certification" }, [])).toBe(true)
		})

		it("gates a mixed upload when any document is a Certified True Copy", () => {
			expect(
				reviewRequiresCtcDecision({ notarizationType: "acknowledgment" }, [
					{ notarizationType: "acknowledgment" },
					{ notarizationType: "copy_certification" },
				])
			).toBe(true)
		})

		it("does not gate ordinary notarial acts or other notarial requests", () => {
			expect(
				reviewRequiresCtcDecision({ notarizationType: "jurat" }, [
					{ notarizationType: "jurat" },
					{ notarizationType: "inspection_request" },
					{ notarizationType: null },
				])
			).toBe(false)
		})
	})

	describe("ctcQuotePaymentError (RON-126)", () => {
		it("allows online and cash payment above ₱0", () => {
			expect(ctcQuotePaymentError({ paymentChannel: "altpaynet", totalPhp: 500 })).toBeNull()
			expect(ctcQuotePaymentError({ paymentChannel: "cash", totalPhp: 500 })).toBeNull()
			expect(ctcQuotePaymentError({ paymentChannel: undefined, totalPhp: 500 })).toBeNull()
		})

		it.each(["waived", "billing_arrangement", "external"])("blocks %s", channel => {
			expect(ctcQuotePaymentError({ paymentChannel: channel, totalPhp: 500 })).toBe(
				CTC_PAYMENT_CHANNEL_MESSAGE
			)
		})

		it("blocks a ₱0 fee", () => {
			expect(ctcQuotePaymentError({ paymentChannel: "cash", totalPhp: 0 })).toBe(
				CTC_ZERO_FEE_MESSAGE
			)
		})
	})

	it("effectiveQuoteNotarizationTypes lets the quote line override the upload act", () => {
		expect(
			effectiveQuoteNotarizationTypes(
				[{ fileObjectId: "f1", notarizationType: "acknowledgment" }],
				[
					{ fileObjectId: "f1", notarizationType: "copy_certification" },
					{ fileObjectId: "f2", notarizationType: "jurat" },
				]
			)
		).toEqual([{ notarizationType: "acknowledgment" }, { notarizationType: "jurat" }])
	})

	it("isCtcOnlyUpload: the ENP certifies alone only when every document is a CTC (RON-129)", () => {
		expect(isCtcOnlyUpload([{ notarizationType: "copy_certification" }])).toBe(true)
		expect(
			isCtcOnlyUpload([
				{ notarizationType: "copy_certification" },
				{ notarizationType: "acknowledgment" },
			])
		).toBe(false)
		expect(isCtcOnlyUpload([])).toBe(false)
	})

	it("ctcApprovalGranted is true only after an approval", () => {
		expect(ctcApprovalGranted({ ctcDecision: "approved" })).toBe(true)
		expect(ctcApprovalGranted({ ctcDecision: "denied" })).toBe(false)
		expect(ctcApprovalGranted({ ctcDecision: null })).toBe(false)
	})

	describe("shapeCtcDecision", () => {
		const base = {
			ctcDecision: null,
			ctcDecidedAt: null,
			ctcDenialReasons: null,
			ctcDenialOtherReason: null,
			ctcDenialExplanation: null,
		}

		it("is null until decided", () => {
			expect(shapeCtcDecision(base)).toBeNull()
		})

		it("shapes a denial and drops unknown stored reasons", () => {
			expect(
				shapeCtcDecision({
					...base,
					ctcDecision: "denied",
					ctcDecidedAt: new Date("2026-11-22T05:00:00.000Z"),
					ctcDenialReasons: ["missing_documents", "not_a_reason", "other"],
					ctcDenialOtherReason: "Unreadable scan",
					ctcDenialExplanation: "Upload a clearer copy.",
				})
			).toEqual({
				decision: "denied",
				decidedAt: "2026-11-22T05:00:00.000Z",
				reasons: ["missing_documents", "other"],
				otherReason: "Unreadable scan",
				explanation: "Upload a clearer copy.",
			})
		})
	})

	it("ctcDenialReasonLines uses the template wording and the typed Other reason", () => {
		expect(ctcDenialReasonLines(["missing_documents", "other"], "Unreadable scan")).toEqual([
			"Required supporting documents have not been submitted",
			"Other: Unreadable scan",
		])
	})
})
