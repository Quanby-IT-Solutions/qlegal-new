import {
	buildEnpReviewSummary,
	directoryReviewStats,
	enpReviewIneligibleReason,
	maskReviewerName,
} from "./enp-review-policy"

const base = {
	callerUserId: "client-1",
	clientUserId: "client-1",
	enpUserId: "enp-1",
	status: "ended",
	kind: "standard",
	parentAppointmentId: null,
}

describe("enpReviewIneligibleReason", () => {
	it("allows the booking client on an ended appointment (REN, IEN, consultation alike)", () => {
		expect(enpReviewIneligibleReason(base)).toBeNull()
		expect(enpReviewIneligibleReason({ ...base, kind: "quicksign" })).toBeNull()
	})

	it("rejects anyone other than the booking client", () => {
		expect(enpReviewIneligibleReason({ ...base, callerUserId: "enp-1" })).toBe("not_client")
	})

	it("rejects sessions that have not ended", () => {
		expect(enpReviewIneligibleReason({ ...base, status: "in_session" })).toBe("not_ended")
		expect(enpReviewIneligibleReason({ ...base, status: "cancelled" })).toBe("not_ended")
	})

	it("rejects self bookings, commission hearings, and split-REN children", () => {
		expect(enpReviewIneligibleReason({ ...base, enpUserId: "client-1" })).toBe("self_booking")
		expect(enpReviewIneligibleReason({ ...base, kind: "commission_hearing" })).toBe(
			"not_reviewable_kind"
		)
		expect(enpReviewIneligibleReason({ ...base, parentAppointmentId: "parent-1" })).toBe(
			"split_child"
		)
	})
})

describe("maskReviewerName", () => {
	it("shows first name and last initial", () => {
		expect(maskReviewerName("Clarence Vega")).toEqual({
			displayName: "Clarence V.",
			initials: "CV",
		})
		expect(maskReviewerName("  maria  de la cruz ")).toEqual({
			displayName: "maria C.",
			initials: "MC",
		})
	})

	it("handles single names and missing names", () => {
		expect(maskReviewerName("Cher")).toEqual({ displayName: "Cher", initials: "C" })
		expect(maskReviewerName(null)).toEqual({ displayName: "Verified client", initials: "C" })
	})
})

describe("buildEnpReviewSummary", () => {
	it("computes average, count, and 5-to-1 distribution", () => {
		expect(
			buildEnpReviewSummary([
				{ rating: 5, count: 2 },
				{ rating: 4, count: 1 },
				{ rating: 1, count: 1 },
			])
		).toEqual({ average: 3.8, count: 4, distribution: [2, 1, 0, 0, 1] })
	})

	it("returns zeros when there are no reviews", () => {
		expect(buildEnpReviewSummary([])).toEqual({
			average: 0,
			count: 0,
			distribution: [0, 0, 0, 0, 0],
		})
	})
})

describe("directoryReviewStats", () => {
	it("rounds the joined average and parses the count", () => {
		expect(directoryReviewStats("4.66666", "3")).toEqual({ rating: 4.7, reviewCount: 3 })
	})

	it("returns zeros for ENPs without reviews", () => {
		expect(directoryReviewStats(null, null)).toEqual({ rating: 0, reviewCount: 0 })
	})
})
