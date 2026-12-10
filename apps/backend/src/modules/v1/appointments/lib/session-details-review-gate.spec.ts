import {
	DETAILS_REVIEW_REQUIRED_MESSAGE,
	EDST_SESSION_START_BLOCKED_MESSAGE,
	sessionStartBlockedByIncompleteEdst,
	sessionStartBlockedByUnreviewedDetails,
} from "./session-details-review-gate"

describe("session-details-review-gate", () => {
	const reviewedAt = new Date("2026-11-02T01:00:00.000Z")
	const saved = {
		edstTransactionNo: "TXN-1",
		edstPaidAt: new Date("2026-11-01T01:00:00.000Z"),
		edstAtcCode: "DST114",
	}
	const unsaved = { edstTransactionNo: null, edstPaidAt: null, edstAtcCode: "DST114" }

	it("does not block when no documents carry stamps — receipts are attached in-session", () => {
		expect(sessionStartBlockedByUnreviewedDetails([], null)).toBe(false)
		expect(sessionStartBlockedByIncompleteEdst([])).toBe(false)
	})

	it("blocks while View Details was never saved", () => {
		expect(sessionStartBlockedByUnreviewedDetails([saved], null)).toBe(true)
	})

	it("blocks while any receipt is still unsaved even after a review", () => {
		expect(sessionStartBlockedByUnreviewedDetails([saved, unsaved], reviewedAt)).toBe(true)
	})

	it("allows start once View Details is saved and every receipt is complete", () => {
		expect(sessionStartBlockedByUnreviewedDetails([saved], reviewedAt)).toBe(false)
	})

	it("blocks remote Start REN while any stamped receipt is incomplete", () => {
		expect(sessionStartBlockedByIncompleteEdst([unsaved])).toBe(true)
		expect(sessionStartBlockedByIncompleteEdst([saved, unsaved])).toBe(true)
		expect(sessionStartBlockedByIncompleteEdst([saved])).toBe(false)
	})

	it("keeps the SE-1 message the UI and the ticket agreed on", () => {
		expect(DETAILS_REVIEW_REQUIRED_MESSAGE).toBe("Review details and EDST in View Details first")
		expect(EDST_SESSION_START_BLOCKED_MESSAGE).toBe(
			"Save the eDST transaction number, payment date, and ATC code before starting this session."
		)
	})
})
