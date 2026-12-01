import { describe, expect, it } from "vitest"

import {
	appointmentUiStatusAfterQuotePayment,
	appointmentWaitingForQuotePayment,
	linkedReviewShowsQuotePaid,
} from "./linked-review-shows-quote-paid"

describe("linkedReviewShowsQuotePaid", () => {
	it("is false until the linked review is approved on a session path", () => {
		expect(linkedReviewShowsQuotePaid(undefined)).toBe(false)
		expect(linkedReviewShowsQuotePaid({ status: "quote_sent" })).toBe(false)
		expect(linkedReviewShowsQuotePaid({ status: "approved", approvedPath: null })).toBe(false)
		expect(
			linkedReviewShowsQuotePaid({ status: "approved", approvedPath: "quicksign" })
		).toBe(true)
		expect(linkedReviewShowsQuotePaid({ status: "approved", approvedPath: "meeting" })).toBe(true)
	})
})

describe("appointmentWaitingForQuotePayment", () => {
	it("stays waiting only while the appointment is quote_sent and the review is not paid", () => {
		expect(
			appointmentWaitingForQuotePayment({ status: "quote_sent" }, { status: "quote_sent" })
		).toBe(true)
		expect(
			appointmentWaitingForQuotePayment(
				{ status: "quote_sent" },
				{ status: "approved", approvedPath: "quicksign" }
			)
		).toBe(false)
		expect(
			appointmentWaitingForQuotePayment(
				{ status: "confirmed" },
				{ status: "approved", approvedPath: "quicksign" }
			)
		).toBe(false)
	})
})

describe("appointmentUiStatusAfterQuotePayment", () => {
	it("promotes a stale quote_sent appointment once the linked review is approved", () => {
		expect(
			appointmentUiStatusAfterQuotePayment("quote_sent", {
				status: "approved",
				approvedPath: "quicksign",
			})
		).toBe("confirmed")
		expect(
			appointmentUiStatusAfterQuotePayment("quote_sent", { status: "quote_sent" })
		).toBe("quote_sent")
		expect(
			appointmentUiStatusAfterQuotePayment("in_session", {
				status: "approved",
				approvedPath: "quicksign",
			})
		).toBe("in_session")
	})
})
