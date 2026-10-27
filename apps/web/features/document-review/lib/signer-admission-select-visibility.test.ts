import { describe, expect, it } from "vitest"

import { showSignerAdmissionSelect } from "./signer-admission-select-visibility"

describe("showSignerAdmissionSelect", () => {
	it("hides the control when queued admission is disabled", () => {
		expect(
			showSignerAdmissionSelect({ isVideoMeeting: true, queuedAdmissionEnabled: false })
		).toBe(false)
	})

	it("hides the control for non-video meetings", () => {
		expect(
			showSignerAdmissionSelect({ isVideoMeeting: false, queuedAdmissionEnabled: true })
		).toBe(false)
	})

	it("shows the control for video meetings when the flag is on", () => {
		expect(
			showSignerAdmissionSelect({ isVideoMeeting: true, queuedAdmissionEnabled: true })
		).toBe(true)
	})
})
