import { buildWaiveReviewSummary, type WaiveReviewSummaryInput } from "./waive-review-summary"

const start = new Date("2026-11-01T02:00:00Z")
const minutesAfter = (m: number) => new Date(start.getTime() + m * 60_000)

function input(overrides: Partial<WaiveReviewSummaryInput> = {}): WaiveReviewSummaryInput {
	return {
		entryType: "session_fee",
		chargeLabel: "Session fee",
		appointment: { status: "confirmed", cancelledBy: null, cancelReasonCode: null },
		sessionRoom: null,
		participants: [],
		...overrides,
	}
}

describe("buildWaiveReviewSummary", () => {
	it("flags non-session charges", () => {
		expect(
			buildWaiveReviewSummary(
				input({ entryType: "storage_upgrade", chargeLabel: "Storage upgrade", appointment: null })
			)
		).toBe("Not a session charge (storage upgrade)")
	})

	it("detects a client cancel before the session started", () => {
		expect(
			buildWaiveReviewSummary(
				input({
					appointment: { status: "cancelled", cancelledBy: "client", cancelReasonCode: "other" },
				})
			)
		).toBe("Cancelled by client before the session started")
	})

	it("treats a client cancel with an empty room as before start", () => {
		expect(
			buildWaiveReviewSummary(
				input({
					appointment: { status: "cancelled", cancelledBy: "client", cancelReasonCode: null },
					sessionRoom: { startedAt: start, endedAt: null },
				})
			)
		).toBe("Cancelled by client before the session started")
	})

	it("detects a client no-show (stored as cancelled by enp)", () => {
		expect(
			buildWaiveReviewSummary(
				input({
					appointment: {
						status: "cancelled",
						cancelledBy: "enp",
						cancelReasonCode: "client_unresponsive",
					},
					sessionRoom: { startedAt: start, endedAt: minutesAfter(15) },
					participants: [{ participantUserId: "enp", durationSeconds: 900 }],
				})
			)
		).toBe("Client no-show")
	})

	it("summarizes a completed session with distinct participants and room minutes", () => {
		expect(
			buildWaiveReviewSummary(
				input({
					appointment: { status: "ended", cancelledBy: null, cancelReasonCode: null },
					sessionRoom: { startedAt: start, endedAt: minutesAfter(42) },
					participants: [
						{ participantUserId: "enp", durationSeconds: 2400 },
						{ participantUserId: "client", durationSeconds: 1200 },
						{ participantUserId: "client", durationSeconds: 600 },
					],
				})
			)
		).toBe("Session completed: 2 participants, 42 min")
	})

	it("uses the longest participant span when the room has no end", () => {
		expect(
			buildWaiveReviewSummary(
				input({
					appointment: { status: "ended", cancelledBy: null, cancelReasonCode: null },
					sessionRoom: { startedAt: start, endedAt: null },
					participants: [{ participantUserId: "enp", durationSeconds: 600 }],
				})
			)
		).toBe("Session completed: 1 participant, 10 min")
	})

	it("detects a mid-session cancel", () => {
		expect(
			buildWaiveReviewSummary(
				input({
					appointment: { status: "cancelled", cancelledBy: "enp", cancelReasonCode: "other" },
					sessionRoom: { startedAt: start, endedAt: minutesAfter(7) },
					participants: [{ participantUserId: "enp", durationSeconds: 420 }],
				})
			)
		).toBe("Cancelled mid-session after 7 min")
	})

	it("falls back when nothing matches", () => {
		expect(buildWaiveReviewSummary(input())).toBe("Review session details before deciding")
		expect(buildWaiveReviewSummary(input({ appointment: null }))).toBe(
			"Review session details before deciding"
		)
	})
})
