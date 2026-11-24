import { describe, expect, it } from "vitest"

import { commissionBlocksSessionStart } from "./enp-commission-gate"

describe("commissionBlocksSessionStart", () => {
	it("does not block when commission is active", () => {
		expect(commissionBlocksSessionStart(false, "notarization")).toBe(false)
		expect(commissionBlocksSessionStart(false, "consultation")).toBe(false)
	})

	it("blocks notarization starts when commission is blocked", () => {
		expect(commissionBlocksSessionStart(true, "notarization")).toBe(true)
		expect(commissionBlocksSessionStart(true, null)).toBe(true)
		expect(commissionBlocksSessionStart(true, undefined)).toBe(true)
	})

	it("allows consultation starts when commission is blocked", () => {
		expect(commissionBlocksSessionStart(true, "consultation")).toBe(false)
	})
})
