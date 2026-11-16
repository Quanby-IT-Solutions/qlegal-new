import {
	clientGovernmentIdPublicSummary,
	deriveGovernmentIdValidation,
	governmentIdWarningDismissKey,
	pickGovernmentIdWarningTier,
} from "./government-id-expiry-validation"

const GRACE_DAYS = 3

function row(
	governmentIdValidUntil: Date | null,
	overrides: Partial<{
		governmentIdExpiryNoticeDismissals: string[]
		governmentIdExpiryNoticeSnoozeUntil: Date | null
		governmentIdExpiryKind: "dated" | "none" | "unknown" | null
		identityStatus: "unverified" | "pending" | "verified" | "failed" | null
		governmentIdReviewStatus: "pending" | "approved" | "rejected" | null
	}> = {}
) {
	return {
		governmentIdValidUntil,
		governmentIdExpiryNoticeDismissals: overrides.governmentIdExpiryNoticeDismissals ?? [],
		governmentIdExpiryNoticeSnoozeUntil: overrides.governmentIdExpiryNoticeSnoozeUntil ?? null,
		governmentIdExpiryKind: overrides.governmentIdExpiryKind,
		identityStatus: overrides.identityStatus,
		governmentIdReviewStatus: overrides.governmentIdReviewStatus,
	}
}

describe("government-id-expiry-validation", () => {
	const now = new Date("2026-06-01T12:00:00.000Z")

	it("blocks a dated ID after expiry plus the grace window", () => {
		const v = deriveGovernmentIdValidation(
			row(new Date("2026-05-20T12:00:00.000Z")),
			now,
			GRACE_DAYS
		)
		expect(v.blocked).toBe(true)
		expect(v.lapseIdentity).toBe(true)
		expect(v.status).toBe("blocked")
		expect(v.blockReason).toContain("identity verification")
		expect(v.governmentIdExpiry).toBe("2026-05-20")
	})

	it("keeps new intake open during the grace window and names the ID expired", () => {
		const v = deriveGovernmentIdValidation(
			row(new Date("2026-05-31T12:00:00.000Z")),
			now,
			GRACE_DAYS
		)
		expect(v.status).toBe("grace")
		expect(v.withinGrace).toBe(true)
		expect(v.blocked).toBe(false)
		expect(v.lapseIdentity).toBe(false)
		expect(v.daysRemaining).toBe(-1)
		expect(v.governmentIdExpiry).toBe("2026-05-31")
	})

	it("warns at the 30-day tier on Manila days remaining", () => {
		const v = deriveGovernmentIdValidation(
			row(new Date("2026-06-30T12:00:00.000Z")),
			now,
			GRACE_DAYS
		)
		expect(v.status).toBe("expiring")
		expect(v.warningTier).toBe(30)
		expect(v.daysRemaining).toBe(29)
		expect(v.blocked).toBe(false)
	})

	it("does not warn more than 30 Manila days before expiry", () => {
		const v = deriveGovernmentIdValidation(
			row(new Date("2026-07-15T12:00:00.000Z")),
			now,
			GRACE_DAYS
		)
		expect(v.status).toBe("active")
		expect(v.warningTier).toBeNull()
		expect(v.daysRemaining).toBe(44)
	})

	it("maps day buckets", () => {
		expect(pickGovernmentIdWarningTier(30)).toBe(30)
		expect(pickGovernmentIdWarningTier(25)).toBe(30)
		expect(pickGovernmentIdWarningTier(20)).toBe(20)
		expect(pickGovernmentIdWarningTier(15)).toBe(20)
		expect(pickGovernmentIdWarningTier(10)).toBe(10)
		expect(pickGovernmentIdWarningTier(5)).toBe(5)
		expect(pickGovernmentIdWarningTier(3)).toBe(3)
		expect(pickGovernmentIdWarningTier(1)).toBe(1)
		expect(pickGovernmentIdWarningTier(0)).toBeNull()
		expect(pickGovernmentIdWarningTier(35)).toBeNull()
	})

	it("is active when no expiry is on file and identity is not a verified dateless ID", () => {
		const v = deriveGovernmentIdValidation(row(null), now, GRACE_DAYS)
		expect(v.blocked).toBe(false)
		expect(v.status).toBe("active")
		expect(v.pendingReview).toBe(false)
	})

	it("sends a verified ID with no expiry date to manual review", () => {
		const v = deriveGovernmentIdValidation(
			row(null, { governmentIdExpiryKind: "none", identityStatus: "verified" }),
			now,
			GRACE_DAYS
		)
		expect(v.status).toBe("pending_review")
		expect(v.pendingReview).toBe(true)
		expect(v.blocked).toBe(true)
		expect(v.lapseIdentity).toBe(false)
		expect(clientGovernmentIdPublicSummary(v).state).toBe("pending_review")
	})

	it("allows intake after an explicit dateless-ID approval and blocks after rejection", () => {
		const approved = deriveGovernmentIdValidation(
			row(null, {
				governmentIdExpiryKind: "none",
				identityStatus: "verified",
				governmentIdReviewStatus: "approved",
			}),
			now,
			GRACE_DAYS
		)
		expect(approved.blocked).toBe(false)
		expect(approved.status).toBe("active")

		const rejected = deriveGovernmentIdValidation(
			row(null, {
				governmentIdExpiryKind: "none",
				identityStatus: "verified",
				governmentIdReviewStatus: "rejected",
			}),
			now,
			GRACE_DAYS
		)
		expect(rejected.blocked).toBe(true)
		expect(rejected.lapseIdentity).toBe(false)
		expect(clientGovernmentIdPublicSummary(rejected).state).toBe("rejected")
	})

	it("respects snooze", () => {
		const v = deriveGovernmentIdValidation(
			row(new Date("2026-06-30T12:00:00.000Z"), {
				governmentIdExpiryNoticeSnoozeUntil: new Date("2026-06-02T18:00:00.000Z"),
			}),
			now,
			GRACE_DAYS
		)
		expect(v.status).toBe("active")
		expect(v.warningTier).toBeNull()
		expect(v.daysRemaining).toBe(29)
	})

	it("respects a dismissed tier", () => {
		const v = deriveGovernmentIdValidation(
			row(new Date("2026-06-30T12:00:00.000Z"), {
				governmentIdExpiryNoticeDismissals: [governmentIdWarningDismissKey("2026-06-30", 30)],
			}),
			now,
			GRACE_DAYS
		)
		expect(v.warningTier).toBeNull()
		expect(v.daysRemaining).toBe(29)
	})
})

describe("Manila calendar boundaries for valid-until 2026-11-10", () => {
	const validUntil = new Date("2026-11-10T12:00:00.000Z")

	it("counts a whole Manila day on the evening before the expiry date", () => {
		const lateEveningBefore = new Date("2026-11-09T15:30:00.000Z")
		const v = deriveGovernmentIdValidation(row(validUntil), lateEveningBefore, GRACE_DAYS)
		expect(v.governmentIdExpiry).toBe("2026-11-10")
		expect(v.daysRemaining).toBe(1)
		expect(v.warningTier).toBe(1)
		expect(v.expiresToday).toBe(false)
		expect(v.blocked).toBe(false)
		expect(v.status).toBe("expiring")
	})

	it("says expires today on the Manila expiry date, including early morning and late evening", () => {
		for (const now of [
			new Date("2026-11-09T16:00:00.000Z"),
			new Date("2026-11-10T00:30:00.000Z"),
			new Date("2026-11-10T15:30:00.000Z"),
		]) {
			const v = deriveGovernmentIdValidation(row(validUntil), now, GRACE_DAYS)
			expect(v.daysRemaining).toBe(0)
			expect(v.expiresToday).toBe(true)
			expect(v.status).toBe("expires_today")
			expect(v.warningTier).toBeNull()
			expect(v.blocked).toBe(false)
			expect(v.governmentIdExpiry).toBe("2026-11-10")
		}
	})

	it("is expired after midnight Manila on the following day, including the old UTC morning cutover", () => {
		for (const now of [
			new Date("2026-11-10T16:30:00.000Z"),
			new Date("2026-11-10T23:30:00.000Z"),
			new Date("2026-11-11T00:30:00.000Z"),
		]) {
			const v = deriveGovernmentIdValidation(row(validUntil), now, GRACE_DAYS)
			expect(v.daysRemaining).toBeLessThan(0)
			expect(v.expiresToday).toBe(false)
			expect(v.status).toBe("grace")
			expect(v.blocked).toBe(false)
			expect(v.governmentIdExpiry).toBe("2026-11-10")
		}
	})

	it("blocks on the first Manila day after the grace window", () => {
		const firstBlockedMorning = new Date("2026-11-13T16:00:00.000Z")
		const v = deriveGovernmentIdValidation(row(validUntil), firstBlockedMorning, GRACE_DAYS)
		expect(v.governmentIdExpiry).toBe("2026-11-10")
		expect(v.blocked).toBe(true)
		expect(v.lapseIdentity).toBe(true)
		expect(v.withinGrace).toBe(false)
		expect(clientGovernmentIdPublicSummary(v)).toMatchObject({
			state: "expired",
			held: true,
			validUntil: "2026-11-10",
		})
	})

	it("still allows intake on the last Manila grace day", () => {
		const lastGraceEvening = new Date("2026-11-13T15:30:00.000Z")
		const v = deriveGovernmentIdValidation(row(validUntil), lastGraceEvening, GRACE_DAYS)
		expect(v.withinGrace).toBe(true)
		expect(v.blocked).toBe(false)
	})

	it("honors a shorter configured grace without a literal at the call site of the rule", () => {
		const morningAfter = new Date("2026-11-10T16:30:00.000Z")
		const v = deriveGovernmentIdValidation(row(validUntil), morningAfter, 0)
		expect(v.blocked).toBe(true)
		expect(v.gracePeriodDays).toBe(0)
	})
})
