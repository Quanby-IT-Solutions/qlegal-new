import { describe, expect, it } from "vitest"

import { sessionRecordingAction, type SessionRecordingAsset } from "./session-recording-action"

const NOW = new Date("2026-06-01T00:00:00.000Z")

function asset(overrides: Partial<SessionRecordingAsset> = {}): SessionRecordingAsset {
	return {
		appointmentId: "apt_1",
		fileObjectId: "file_1",
		linkedAt: "2026-05-01T00:00:00.000Z",
		accessUntil: "2026-08-01T00:00:00.000Z",
		...overrides,
	}
}

describe("sessionRecordingAction", () => {
	it("shows nothing to open when the list is empty", () => {
		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [],
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "none" })
	})

	it("treats a pending or failed egress as an empty list", () => {
		// Those pipeline states never become a MeetingRecording. The list stays empty.
		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [],
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "none" })
	})

	it("plays the open asset", () => {
		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [asset({ fileObjectId: "file-exact" })],
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "play", fileObjectId: "file-exact" })
	})

	it("keeps the newest file when several assets exist, including on a timestamp tie", () => {
		const older = asset({
			fileObjectId: "file-older",
			linkedAt: "2026-04-01T00:00:00.000Z",
			accessUntil: "2026-12-01T00:00:00.000Z",
		})
		const newer = asset({
			fileObjectId: "file-newer",
			linkedAt: "2026-05-20T00:00:00.000Z",
			accessUntil: "2026-12-01T00:00:00.000Z",
		})
		const sameInstantFirst = asset({
			fileObjectId: "file-first",
			linkedAt: "2026-05-20T00:00:00.000Z",
			accessUntil: "2026-12-01T00:00:00.000Z",
		})

		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [older, newer],
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "play", fileObjectId: "file-newer" })

		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [sameInstantFirst, newer],
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "play", fileObjectId: "file-first" })
	})

	it("does not fall through to an older open file when the newest access has ended", () => {
		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [
					asset({
						fileObjectId: "file-older-open",
						linkedAt: "2026-04-01T00:00:00.000Z",
						accessUntil: "2026-12-01T00:00:00.000Z",
					}),
					asset({
						fileObjectId: "file-newest-expired",
						linkedAt: "2026-05-20T00:00:00.000Z",
						accessUntil: "2026-05-30T00:00:00.000Z",
					}),
				],
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "expired" })
	})

	it("treats a null accessUntil as linkedAt plus 90 days, not unlimited access", () => {
		const linkedAt = "2026-01-01T00:00:00.000Z"
		const withinWindow = new Date("2026-04-01T00:00:00.000Z")
		const afterWindow = new Date("2026-04-01T00:00:00.001Z")

		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [asset({ linkedAt, accessUntil: null, fileObjectId: "file-default" })],
				appointmentId: "apt_1",
				now: withinWindow,
			})
		).toEqual({ kind: "play", fileObjectId: "file-default" })

		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [asset({ linkedAt, accessUntil: null })],
				appointmentId: "apt_1",
				now: afterWindow,
			})
		).toEqual({ kind: "expired" })
	})

	it("uses an explicit accessUntil and keeps the exact end instant playable", () => {
		const end = new Date("2026-05-01T00:00:00.000Z")
		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [asset({ accessUntil: end.toISOString(), fileObjectId: "file-open" })],
				appointmentId: "apt_1",
				now: end,
			})
		).toEqual({ kind: "play", fileObjectId: "file-open" })

		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [asset({ accessUntil: "2026-05-01T00:00:00.000Z" })],
				appointmentId: "apt_1",
				now: new Date("2026-05-01T00:00:00.001Z"),
			})
		).toEqual({ kind: "expired" })
	})

	it("ignores a blank file id and another appointment's asset", () => {
		expect(
			sessionRecordingAction({
				query: "ready",
				recordings: [
					asset({ fileObjectId: "   " }),
					asset({ appointmentId: "apt_other", fileObjectId: "file-other" }),
				],
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "none" })
	})

	it("stays non-actionable while the list is loading or has failed", () => {
		const open = [asset({ fileObjectId: "file-open" })]
		expect(
			sessionRecordingAction({
				query: "loading",
				recordings: open,
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "loading" })
		expect(
			sessionRecordingAction({
				query: "error",
				recordings: open,
				appointmentId: "apt_1",
				now: NOW,
			})
		).toEqual({ kind: "error" })
	})
})
