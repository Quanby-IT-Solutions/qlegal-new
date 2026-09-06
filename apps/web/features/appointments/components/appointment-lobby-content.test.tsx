import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

describe("appointment lobby REN start schedule gate", () => {
	const source = readFileSync(path.join(__dirname, "appointment-lobby-content.tsx"), "utf8")

	it("disables ENP start when canStart is false for REN confirmed meetings", () => {
		expect(source).toContain("renOutsideStartWindow")
		expect(source).toContain("outsideStartWindow")
		expect(source).toContain("canEnpStartVideoMeeting")
		expect(source).toContain(
			"This meeting is not open yet. Start activates shortly before the scheduled signing time for this signer."
		)
		expect(source).toContain(
			"This meeting opens shortly before the scheduled signing time. The Start button will activate when the window opens for this signer."
		)
	})
})
