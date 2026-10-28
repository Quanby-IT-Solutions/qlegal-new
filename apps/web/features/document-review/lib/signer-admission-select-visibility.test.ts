import { describe, expect, it } from "vitest"

import { showSignerAdmissionSelect } from "./signer-admission-select-visibility"

describe("showSignerAdmissionSelect", () => {
	it("never shows an admission-mode picker", () => {
		expect(showSignerAdmissionSelect({ isVideoMeeting: true, queuedAdmissionEnabled: true })).toBe(
			false
		)
		expect(showSignerAdmissionSelect({ isVideoMeeting: true, queuedAdmissionEnabled: false })).toBe(
			false
		)
		expect(showSignerAdmissionSelect({ isVideoMeeting: false, queuedAdmissionEnabled: true })).toBe(
			false
		)
	})
})
