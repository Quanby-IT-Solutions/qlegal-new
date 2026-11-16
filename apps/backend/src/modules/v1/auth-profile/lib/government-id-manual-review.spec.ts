import { isPendingDatelessGovernmentIdCase } from "./government-id-review-case"

describe("isPendingDatelessGovernmentIdCase", () => {
	const pending = {
		governmentIdValidUntil: null,
		identityStatus: "verified",
		governmentIdExpiryKind: "none",
		governmentIdReviewStatus: "pending" as string | null,
	}

	it("accepts a verified dateless ID that is pending or not yet stamped", () => {
		expect(isPendingDatelessGovernmentIdCase(pending)).toBe(true)
		expect(isPendingDatelessGovernmentIdCase({ ...pending, governmentIdReviewStatus: null })).toBe(
			true
		)
		expect(
			isPendingDatelessGovernmentIdCase({ ...pending, governmentIdExpiryKind: "unknown" })
		).toBe(true)
	})

	it("rejects dated IDs, unverified profiles, and cases that already have a decision", () => {
		expect(
			isPendingDatelessGovernmentIdCase({
				...pending,
				governmentIdValidUntil: new Date("2030-01-01T12:00:00.000Z"),
			})
		).toBe(false)
		expect(isPendingDatelessGovernmentIdCase({ ...pending, identityStatus: "unverified" })).toBe(
			false
		)
		expect(
			isPendingDatelessGovernmentIdCase({ ...pending, governmentIdReviewStatus: "approved" })
		).toBe(false)
		expect(
			isPendingDatelessGovernmentIdCase({ ...pending, governmentIdReviewStatus: "rejected" })
		).toBe(false)
		expect(isPendingDatelessGovernmentIdCase({ ...pending, governmentIdExpiryKind: "dated" })).toBe(
			false
		)
	})
})
