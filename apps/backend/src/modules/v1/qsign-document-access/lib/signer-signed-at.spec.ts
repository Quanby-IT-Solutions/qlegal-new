import { indexMeetingSignedAt, resolveSignerSignedAt } from "./signer-signed-at"

describe("resolveSignerSignedAt", () => {
	const quicksignAt = new Date("2026-11-14T05:00:00.000Z")
	const meetingAt = new Date("2026-11-14T05:30:02.000Z")

	it("keeps the QuickSign stamp when the signer row has one", () => {
		const meeting = indexMeetingSignedAt([
			{ email: "maria@example.test", role: "principal", status: "signed", signedAt: meetingAt },
		])
		expect(
			resolveSignerSignedAt(
				{ email: "maria@example.test", role: "principal", signedAt: quicksignAt },
				meeting
			)
		).toBe(quicksignAt)
	})

	it("falls back to the meeting stamp for a live-meeting signer (case and spaces ignored)", () => {
		const meeting = indexMeetingSignedAt([
			{ email: " Maria@Example.test ", role: "principal", status: "signed", signedAt: meetingAt },
		])
		expect(
			resolveSignerSignedAt(
				{ email: "maria@example.test", role: "principal", signedAt: null },
				meeting
			)
		).toEqual(meetingAt)
	})

	it("matches on email alone when the meeting role differs", () => {
		const meeting = indexMeetingSignedAt([
			{ email: "maria@example.test", role: "witness", status: "signed", signedAt: meetingAt },
		])
		expect(
			resolveSignerSignedAt(
				{ email: "maria@example.test", role: "principal", signedAt: null },
				meeting
			)
		).toEqual(meetingAt)
	})

	it("ignores pending meeting rows and rows without a stamp", () => {
		const meeting = indexMeetingSignedAt([
			{ email: "maria@example.test", role: "principal", status: "pending", signedAt: meetingAt },
			{ email: "juan@example.test", role: "principal", status: "signed", signedAt: null },
		])
		expect(
			resolveSignerSignedAt(
				{ email: "maria@example.test", role: "principal", signedAt: null },
				meeting
			)
		).toBeNull()
		expect(
			resolveSignerSignedAt(
				{ email: "juan@example.test", role: "principal", signedAt: null },
				meeting
			)
		).toBeNull()
	})
})
