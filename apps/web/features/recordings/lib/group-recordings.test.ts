import { describe, expect, it } from "vitest"

import type { MeetingRecording } from "@repo/contracts"

import {
	groupRecordingsByAppointment,
	groupRecordingsByRun,
	pluralParts,
	recordingContextLabel,
	recordingMeetingContext,
	recordingPartLabel,
	recordingRunTitle,
} from "./group-recordings"

let counter = 0
function rec(
	run: number | null | undefined,
	overrides: Partial<MeetingRecording> = {}
): MeetingRecording {
	counter += 1
	return {
		id: `rec-${counter}`,
		appointmentId: "apt-1",
		appointmentTitle: "Deed of Sale",
		fileObjectId: `file-${counter}`,
		fileName: `session-${counter}.mp4`,
		linkedAt: new Date(Date.UTC(2026, 7, 12, counter)).toISOString(),
		...(run === undefined ? {} : { sessionRun: run }),
		...overrides,
	} as MeetingRecording
}

describe("groupRecordingsByRun", () => {
	it("orders meetings latest first and parts oldest first", () => {
		const a = rec(1, { linkedAt: "2026-08-12T09:00:00.000Z" })
		const b = rec(1, { linkedAt: "2026-08-12T08:00:00.000Z" })
		const c = rec(2)
		const groups = groupRecordingsByRun([a, c, b])
		expect(groups.map(g => g.run)).toEqual([2, 1])
		expect(groups[1]!.recordings.map(r => r.id)).toEqual([b.id, a.id])
	})

	it("counts a recording with no run as run 1, matching the API default", () => {
		const groups = groupRecordingsByRun([rec(undefined), rec(1), rec(2)])
		expect(groups.map(g => [g.run, g.recordings.length])).toEqual([
			[2, 1],
			[1, 2],
		])
	})

	it("breaks a linkedAt tie by file id so the part order is stable", () => {
		const at = "2026-08-12T08:00:00.000Z"
		const b = rec(1, { linkedAt: at, fileObjectId: "file-b" })
		const a = rec(1, { linkedAt: at, fileObjectId: "file-a" })
		expect(groupRecordingsByRun([b, a])[0]!.recordings.map(r => r.fileObjectId)).toEqual([
			"file-a",
			"file-b",
		])
	})

	it("hides meetings with no recording and numbers the visible ones by position", () => {
		const groups = groupRecordingsByRun([rec(1), rec(3), rec(7)])
		expect(groups.map(g => g.meetingNumber)).toEqual([3, 2, 1])
		expect(groups.every(g => !g.liveOnly)).toBe(true)
	})

	it("adds a live-only latest meeting for a newer run", () => {
		const groups = groupRecordingsByRun([rec(1)], { run: 2 })
		expect(groups.map(g => [g.meetingNumber, g.liveOnly, g.hasLive])).toEqual([
			[2, true, true],
			[1, false, false],
		])
	})
})

describe("labels", () => {
	it("titles the latest meeting plainly and older ones as before reschedule", () => {
		const [latest, older] = groupRecordingsByRun([rec(1), rec(2)])
		expect(recordingRunTitle(latest!, true)).toBe("Meeting 2")
		expect(recordingRunTitle(older!, false)).toBe("Meeting 1 (before reschedule)")
	})

	it("labels parts only when a meeting has several", () => {
		expect(recordingPartLabel(1, 3)).toBe("Part 2 of 3")
		expect(recordingPartLabel(0, 1)).toBeUndefined()
		expect(pluralParts(1)).toBe("1 part")
		expect(pluralParts(3)).toBe("3 parts")
	})

	it("builds accessible context labels", () => {
		const [latest] = groupRecordingsByRun([rec(1), rec(2)])
		const meeting = recordingMeetingContext(latest!, true, true)
		expect(meeting).toBe("Meeting 2")
		expect(recordingMeetingContext(latest!, true, false)).toBeUndefined()
		expect(
			recordingContextLabel({ partLabel: "Part 2 of 3", meetingTitle: meeting, fallback: "x" })
		).toBe("Part 2 of 3, Meeting 2")
		expect(recordingContextLabel({ partLabel: "Part 2 of 3", fallback: "x" })).toBe("Part 2 of 3")
		expect(recordingContextLabel({ fallback: "session.mp4" })).toBe("session.mp4")
	})
})

describe("groupRecordingsByAppointment", () => {
	it("groups by appointment, newest activity first, parts oldest first", () => {
		const old = rec(1, { appointmentId: "apt-old", linkedAt: "2026-01-01T00:00:00.000Z" })
		const n2 = rec(1, { appointmentId: "apt-new", linkedAt: "2026-09-02T00:00:00.000Z" })
		const n1 = rec(1, { appointmentId: "apt-new", linkedAt: "2026-09-01T00:00:00.000Z" })
		const groups = groupRecordingsByAppointment([old, n2, n1])
		expect(groups.map(g => g.appointmentId)).toEqual(["apt-new", "apt-old"])
		expect(groups[0]!.recordings.map(r => r.id)).toEqual([n1.id, n2.id])
	})
})
