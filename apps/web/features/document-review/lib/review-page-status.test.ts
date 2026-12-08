import { describe, expect, it } from "vitest"

import { reviewPageStatusLabel } from "./review-page-status"

const request = {
	status: "approved" as const,
	approvedPath: "meeting" as const,
	notarizationComplete: false,
}
const ended = {
	status: "ended" as const,
	appointmentPurpose: "notarization" as const,
	enbSigningStatus: "not_started" as const,
}

describe("reviewPageStatusLabel", () => {
	it("reads Completed once the approved session ended and the notarization is complete", () => {
		expect(reviewPageStatusLabel({ ...request, notarizationComplete: true }, ended)).toBe(
			"Completed"
		)
	})

	it("reads Completed for an ended session whose notarial book is signed", () => {
		expect(reviewPageStatusLabel(request, { ...ended, enbSigningStatus: "completed" })).toBe(
			"Completed"
		)
	})

	it("reads Completed for an ended consultation", () => {
		expect(reviewPageStatusLabel(request, { ...ended, appointmentPurpose: "consultation" })).toBe(
			"Completed"
		)
	})

	it("reads Session ended, not Scheduled, while the notarization is still unfinished", () => {
		expect(reviewPageStatusLabel(request, ended)).toBe("Session ended")
	})

	it("keeps Scheduled and Approved before the session ends", () => {
		expect(reviewPageStatusLabel(request, null)).toBe("Scheduled")
		expect(reviewPageStatusLabel({ ...request, approvedPath: "quicksign" }, undefined)).toBe(
			"Approved"
		)
	})

	it("is untouched for requests that are not approved", () => {
		expect(reviewPageStatusLabel({ ...request, status: "pending" }, ended)).toBe("Awaiting review")
	})
})
