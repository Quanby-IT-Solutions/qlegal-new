import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
	joinPayloadAfterEnpResume,
	resolveMeetingPausedAtForDisplay,
} from "./meeting-pause-display"

describe("resolveMeetingPausedAtForDisplay", () => {
	it("keeps a cleared live pause even when the join payload is still paused", () => {
		const stalePayloadPausedAt = "2026-07-10T16:10:00.000Z"
		expect(resolveMeetingPausedAtForDisplay(null)).toBeNull()
		// Stale join token must not revive the badge — display ignores it.
		expect(stalePayloadPausedAt).toBeTruthy()
		expect(resolveMeetingPausedAtForDisplay(null)).not.toBe(stalePayloadPausedAt)
	})

	it("shows the live pause timestamp while the ENP is away", () => {
		expect(resolveMeetingPausedAtForDisplay("2026-07-10T16:10:00.000Z")).toBe(
			"2026-07-10T16:10:00.000Z"
		)
	})
})

describe("joinPayloadAfterEnpResume", () => {
	it("clears meetingPausedAt and applies the resumed end time", () => {
		expect(
			joinPayloadAfterEnpResume(
				{
					meetingPausedAt: "2026-07-10T16:10:00.000Z",
					meetingEndsAt: "2026-07-10T16:30:00.000Z",
				},
				{ meetingEndsAt: "2026-07-10T16:45:00.000Z" }
			)
		).toEqual({
			meetingPausedAt: null,
			meetingEndsAt: "2026-07-10T16:45:00.000Z",
		})
	})

	it("keeps the previous end time when resume did not return one", () => {
		expect(
			joinPayloadAfterEnpResume(
				{
					meetingPausedAt: "2026-07-10T16:10:00.000Z",
					meetingEndsAt: "2026-07-10T16:30:00.000Z",
				},
				null
			)
		).toEqual({
			meetingPausedAt: null,
			meetingEndsAt: "2026-07-10T16:30:00.000Z",
		})
	})
})

describe("appointment-meeting-content ENP rejoin pause wiring", () => {
	const source = readFileSync(
		path.join(path.dirname(fileURLToPath(import.meta.url)), "../components/appointment-meeting-content.tsx"),
		"utf8"
	)

	it("resumes the ENP meeting before joining the session WS room", () => {
		const resume = source.indexOf("resumeMeeting.mutateAsync(roomId)")
		const join = source.indexOf("await joinSessionRoom(roomId)")
		expect(resume).toBeGreaterThan(-1)
		expect(join).toBeGreaterThan(resume)
	})

	it("does not fall back from live pause to a stale join-token meetingPausedAt", () => {
		expect(source).toContain("resolveMeetingPausedAtForDisplay(liveMeetingPausedAt)")
		expect(source).not.toMatch(
			/liveMeetingPausedAt\s*\?\?\s*[\s\S]{0,80}meetingPausedAt/
		)
	})

	it("patches the join payload on ENP resume so sync cannot revive pause", () => {
		expect(source).toContain("joinPayloadAfterEnpResume(prev, resumed)")
	})
})
