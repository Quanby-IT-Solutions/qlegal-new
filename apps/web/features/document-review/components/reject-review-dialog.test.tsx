import { describe, expect, it } from "vitest"

import { isOpenPoolDocumentReview } from "./reject-review-dialog"

describe("isOpenPoolDocumentReview", () => {
	it("treats uploads without a direct ENP as open pool", () => {
		expect(isOpenPoolDocumentReview({ directEnpUserId: null, initiatedBy: "client" })).toBe(true)
		expect(isOpenPoolDocumentReview({ directEnpUserId: undefined, initiatedBy: "client" })).toBe(
			true
		)
	})

	it("treats client direct bookings as not open pool", () => {
		expect(
			isOpenPoolDocumentReview({ directEnpUserId: "enp_123", initiatedBy: "client" })
		).toBe(false)
	})

	it("treats ENP-initiated uploads as not open pool", () => {
		expect(isOpenPoolDocumentReview({ directEnpUserId: null, initiatedBy: "enp" })).toBe(false)
	})
})
