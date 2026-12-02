import { describe, expect, it } from "vitest"

import { appointmentReviewHref, appointmentReviewIdFrom } from "./appointment-review-link"

describe("appointment review deep link", () => {
	it("points at Appointments with the review selected", () => {
		expect(appointmentReviewHref("review-deed")).toBe(
			"/appointments?tab=reviews&review=review-deed"
		)
		expect(appointmentReviewHref("review 1")).toBe(
			"/appointments?tab=reviews&review=review%201"
		)
	})

	it("reads the review id back from the query", () => {
		expect(appointmentReviewIdFrom(new URLSearchParams("review=review-deed"))).toBe("review-deed")
		expect(appointmentReviewIdFrom(new URLSearchParams("tab=sessions"))).toBeNull()
		expect(appointmentReviewIdFrom(null)).toBeNull()
	})
})
