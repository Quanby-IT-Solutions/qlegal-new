import {
	ctcApprovalGranted,
	ctcDenialReasonLines,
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
