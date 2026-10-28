import { describe, expect, it } from "vitest"

import { admissionModeLabels, SHARED_SESSION_ADMISSION_LINE } from "./admission-mode-labels"

describe("admissionModeLabels", () => {
	it("is a single shared-session line with nothing to choose", () => {
		expect(admissionModeLabels().line).toBe("All signers join one shared session.")
		expect(SHARED_SESSION_ADMISSION_LINE).toBe(admissionModeLabels().line)
		expect(JSON.stringify(admissionModeLabels())).not.toMatch(/queued/i)
	})
})
