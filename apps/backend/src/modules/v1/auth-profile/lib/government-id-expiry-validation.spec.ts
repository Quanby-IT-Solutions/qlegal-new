import {
	deriveGovernmentIdValidation,
	GOVERNMENT_ID_EXPIRY_WARNING_THRESHOLD_DAYS,
	governmentIdWarningDismissKey,
	pickGovernmentIdWarningTier,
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
		expect(v.blockReason).toContain("identity verification")
	})

	it("warns only within 10-day threshold", () => {
		const v = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: new Date("2026-06-10T23:59:59.000Z"),
				governmentIdExpiryNoticeDismissals: [],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			now
		)
		expect(v.status).toBe("expiring")
		expect(v.warningTier).toBe(GOVERNMENT_ID_EXPIRY_WARNING_THRESHOLD_DAYS)
	})

	it("does not warn more than 10 days before expiry", () => {
		const v = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: new Date("2026-06-15T23:59:59.000Z"),
				governmentIdExpiryNoticeDismissals: [],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			now
		)
		expect(v.status).toBe("active")
		expect(v.warningTier).toBeNull()
	})

	it("pickGovernmentIdWarningTier returns 10 for 1–10 days left", () => {
		expect(pickGovernmentIdWarningTier(10)).toBe(10)
		expect(pickGovernmentIdWarningTier(1)).toBe(10)
		expect(pickGovernmentIdWarningTier(11)).toBeNull()
		expect(pickGovernmentIdWarningTier(0)).toBeNull()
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
				governmentIdValidUntil: new Date("2026-06-10T23:59:59.000Z"),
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
				governmentIdValidUntil: new Date("2026-06-10T23:59:59.000Z"),
				governmentIdExpiryNoticeDismissals: [governmentIdWarningDismissKey("2026-06-10", 10)],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			now
		)
		expect(v.warningTier).toBeNull()
	})
})
