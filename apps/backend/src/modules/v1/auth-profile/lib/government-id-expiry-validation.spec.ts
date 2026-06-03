import {
	deriveGovernmentIdValidation,
	governmentIdWarningDismissKey,
} from "./government-id-expiry-validation"

describe("government-id-expiry-validation", () => {
	const now = new Date("2026-06-01T12:00:00.000Z")

	it("blocks expired government ID", () => {
		const v = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: new Date("2026-05-31T12:00:00.000Z"),
				governmentIdExpiryNoticeDismissals: [],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			now
		)
		expect(v.blocked).toBe(true)
		expect(v.status).toBe("blocked")
	})

	it("warns at 30-day tier", () => {
		const v = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: new Date("2026-06-30T23:59:59.000Z"),
				governmentIdExpiryNoticeDismissals: [],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			now
		)
		expect(v.status).toBe("expiring")
		expect(v.warningTier).toBe(30)
	})

	it("is active when no expiry on file", () => {
		const v = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: null,
				governmentIdExpiryNoticeDismissals: [],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			now
		)
		expect(v.blocked).toBe(false)
		expect(v.status).toBe("active")
	})

	it("respects snooze", () => {
		const v = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: new Date("2026-06-30T23:59:59.000Z"),
				governmentIdExpiryNoticeDismissals: [],
				governmentIdExpiryNoticeSnoozeUntil: new Date("2026-06-02T18:00:00.000Z"),
			},
			now
		)
		expect(v.status).toBe("active")
		expect(v.warningTier).toBeNull()
	})

	it("respects dismissed tier", () => {
		const v = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: new Date("2026-06-30T23:59:59.000Z"),
				governmentIdExpiryNoticeDismissals: [governmentIdWarningDismissKey("2026-06-30", 30)],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			now
		)
		expect(v.warningTier).toBeNull()
	})
})
