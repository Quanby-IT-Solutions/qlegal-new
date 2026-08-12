import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const componentsDir = resolve(import.meta.dirname)

describe("appointment meeting LiveKit compile boundary", () => {
	it("keeps LiveKit imports isolated outside appointment-meeting-content", () => {
		const meetingContent = readFileSync(
			resolve(componentsDir, "appointment-meeting-content.tsx"),
			"utf8"
		)
		const boundary = readFileSync(
			resolve(componentsDir, "meeting/livekit-room-boundary.tsx"),
			"utf8"
		)

		expect(meetingContent).not.toContain("@livekit/components-react")
		expect(meetingContent).not.toContain("@livekit/components-styles")
		expect(boundary).toContain("@livekit/components-react")
		expect(boundary).toContain("@livekit/components-styles")
	})
})
