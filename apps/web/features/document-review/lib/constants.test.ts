import { describe, expect, it } from "vitest"

import {
	REVIEW_CONSULTATION_SESSION_MODES,
	REVIEW_SESSION_MODES,
	reviewSessionModesForPurpose,
} from "./constants.js"

describe("reviewSessionModesForPurpose", () => {
	it("returns notarization session modes by default", () => {
		expect(reviewSessionModesForPurpose("notarization")).toEqual(REVIEW_SESSION_MODES)
	})

	it("returns consultation-specific session modes", () => {
		expect(reviewSessionModesForPurpose("consultation")).toEqual(REVIEW_CONSULTATION_SESSION_MODES)
		expect(reviewSessionModesForPurpose("consultation")).toHaveLength(1)
		expect(reviewSessionModesForPurpose("consultation")[0]?.value).toBe("remote")
		expect(reviewSessionModesForPurpose("consultation")[0]?.label).toBe("Remote (REN)")
	})
})
