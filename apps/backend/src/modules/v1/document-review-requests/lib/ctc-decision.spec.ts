import {
	ctcQuoteBlockedMessage,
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

	describe("ctcQuoteBlockedMessage (RON-126)", () => {
		it("quotes only an approved request, until it is paid", () => {
			expect(
				ctcQuoteBlockedMessage({ ctcStage: "approved_awaiting_payment", status: "pending" })
			).toBeNull()
			expect(
				ctcQuoteBlockedMessage({ ctcStage: "approved_awaiting_payment", status: "quote_sent" })
			).toBeNull()
			expect(ctcQuoteBlockedMessage({ ctcStage: "received", status: "pending" })).toMatch(
				/Approve this Certified True Copy request first/
			)
			expect(ctcQuoteBlockedMessage({ ctcStage: "under_review", status: "pending" })).toMatch(
				/Approve/
			)
			expect(ctcQuoteBlockedMessage({ ctcStage: "paid_ready", status: "approved" })).toMatch(
				/already paid/
			)
			expect(ctcQuoteBlockedMessage({ ctcStage: null, status: "pending" })).toMatch(
				/not a Certified True Copy/
			)
		})

		it("never quotes a denied request", () => {
			expect(ctcQuoteBlockedMessage({ ctcStage: "denied", status: "rejected" })).toBe(
				"A denied request is not quoted and collects no payment."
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

	describe("shapeCtcDecision", () => {
		const base = {
			ctcDecision: null,
			ctcDecidedAt: null,
			ctcDenialReasons: null,
			ctcDenialOtherReason: null,
			ctcDenialExplanation: null,
			ctcDenialRequirements: null,
			ctcApprovalDetails: null,
			ctcLetter: null,
		}

		it("is null until decided", () => {
			expect(shapeCtcDecision(base)).toBeNull()
		})

		it("shapes a denial with the official reasons and drops unknown ones", () => {
			expect(
				shapeCtcDecision({
					...base,
					ctcDecision: "denied",
					ctcDecidedAt: new Date("2026-11-22T05:00:00.000Z"),
					ctcDenialReasons: ["lack_of_authorization", "missing_documents", "other"],
					ctcDenialOtherReason: "Unreadable scan",
					ctcDenialExplanation: "Upload a clearer copy.",
					ctcDenialRequirements: ["Clear copy of a valid ID"],
				})
			).toEqual({
				decision: "denied",
				decidedAt: "2026-11-22T05:00:00.000Z",
				reasons: ["lack_of_authorization", "other"],
				otherReason: "Unreadable scan",
				explanation: "Upload a clearer copy.",
				additionalRequirements: ["Clear copy of a valid ID"],
				approval: null,
				letterAvailable: false,
			})
		})
	})
})
