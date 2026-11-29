import {
	CTC_NOT_CANCELLABLE_MESSAGE,
	CTC_REJECT_USE_DENY_MESSAGE,
	ctcClientCloseBlockedReason,
	ctcRejectBlockedReason,
	ctcStageAfterClose,
} from "./ctc-close"

describe("CTC close rules (RON-149)", () => {
	it.each(["received", "under_review", "approved_awaiting_payment"])(
		"a CTC closed at %s becomes cancelled",
		stage => {
			expect(ctcStageAfterClose(stage)).toBe("cancelled")
			expect(ctcClientCloseBlockedReason(stage)).toBeNull()
		}
	)

	it("leaves non-CTC reviews and closed CTC stages alone", () => {
		expect(ctcStageAfterClose(null)).toBeNull()
		expect(ctcStageAfterClose("denied")).toBe("denied")
		expect(ctcStageAfterClose("certified_released")).toBe("certified_released")
		expect(ctcStageAfterClose("paid_ready")).toBe("paid_ready")
	})

	it("sends the ENP to Deny before a decision", () => {
		expect(ctcRejectBlockedReason("received")).toBe(CTC_REJECT_USE_DENY_MESSAGE)
		expect(ctcRejectBlockedReason("under_review")).toBe(CTC_REJECT_USE_DENY_MESSAGE)
	})

	it("lets the ENP cancel an approved, unpaid CTC only", () => {
		expect(ctcRejectBlockedReason("approved_awaiting_payment")).toBeNull()
		expect(ctcRejectBlockedReason("paid_ready")).toBe(CTC_NOT_CANCELLABLE_MESSAGE)
		expect(ctcRejectBlockedReason(null)).toBeNull()
	})

	it("blocks the principal from cancelling after payment", () => {
		expect(ctcClientCloseBlockedReason("paid_ready")).toBe(CTC_NOT_CANCELLABLE_MESSAGE)
		expect(ctcClientCloseBlockedReason(null)).toBeNull()
	})
})
