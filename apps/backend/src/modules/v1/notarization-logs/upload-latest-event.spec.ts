import { resolveUploadLatestEvent } from "./upload-latest-event"

describe("resolveUploadLatestEvent", () => {
	const createdAt = "2026-10-19T02:00:00.000Z"

	it("uses upload time before a quote exists", () => {
		expect(
			resolveUploadLatestEvent({
				stage: "awaiting_notary",
				createdAt,
			})
		).toEqual({ label: "Uploaded", at: createdAt })
	})

	it("uses quoteSentAt for quote_sent", () => {
		expect(
			resolveUploadLatestEvent({
				stage: "quote_sent",
				createdAt,
				quoteSentAt: "2026-10-19T04:00:00.000Z",
			})
		).toEqual({ label: "Quote sent", at: "2026-10-19T04:00:00.000Z" })
	})

	it("uses respondedAt for approved", () => {
		expect(
			resolveUploadLatestEvent({
				stage: "approved",
				createdAt,
				respondedAt: "2026-10-19T05:00:00.000Z",
			})
		).toEqual({ label: "Approved", at: "2026-10-19T05:00:00.000Z" })
	})

	it("uses sessionStartedAt for in_session notarization", () => {
		expect(
			resolveUploadLatestEvent({
				stage: "in_session",
				appointmentPurpose: "notarization",
				createdAt,
				sessionStartedAt: "2026-10-20T05:12:00.000Z",
			})
		).toEqual({ label: "Being notarized", at: "2026-10-20T05:12:00.000Z" })
	})

	it("uses completedAt for notarized", () => {
		expect(
			resolveUploadLatestEvent({
				stage: "notarized",
				createdAt,
				completedAt: "2026-10-20T06:00:00.000Z",
			})
		).toEqual({ label: "Notarized", at: "2026-10-20T06:00:00.000Z" })
	})

	it("labels consultation stages distinctly", () => {
		expect(
			resolveUploadLatestEvent({
				stage: "in_session",
				appointmentPurpose: "consultation",
				createdAt,
				sessionStartedAt: "2026-10-20T05:12:00.000Z",
			}).label
		).toBe("In consultation")
		expect(
			resolveUploadLatestEvent({
				stage: "completed",
				appointmentPurpose: "consultation",
				createdAt,
				completedAt: "2026-10-20T06:00:00.000Z",
			}).label
		).toBe("Consultation done")
	})
})
