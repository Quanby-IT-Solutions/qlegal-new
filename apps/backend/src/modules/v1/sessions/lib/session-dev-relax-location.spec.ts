import { isSessionDevRelaxLocation } from "./session-dev-relax-location"

describe("isSessionDevRelaxLocation", () => {
	it.each([
		["development", "true", true],
		["development", "false", false],
		["development", undefined, false],
		["development", "", false],
		["production", "true", false],
		["test", "true", false],
		["staging", "true", false],
		["", "true", false],
		[undefined, "true", false],
		["Development", "true", false],
	] as const)("NODE_ENV %j and flag %j is %s", (nodeEnv, flag, expected) => {
		expect(isSessionDevRelaxLocation(nodeEnv, flag)).toBe(expected)
	})
})
