import { describe, expect, it } from "vitest"

import { ienEnpSigningSteps } from "./ien-enp-signing-dialog"

describe("ienEnpSigningSteps", () => {
	it("does not include a signing-terms acceptance step", () => {
		const steps = ienEnpSigningSteps()
		expect(steps).toEqual([
			"Confirm your presence",
			"Sign your field (one signature fills your other fields)",
			"Complete signature to seal",
		])
		expect(steps.some(step => /terms/i.test(step))).toBe(false)
	})
})
