import { describe, expect, it } from "vitest"

import { resolvePartyGovernmentIdType } from "./party-identity-evidence"

const rows = [
	{ name: "Ana Cruz", role: "principal" as const, governmentIdType: "LTO Driver's License" },
	{ name: "Ben Reyes", role: "principal" as const, governmentIdType: "Philippine Passport" },
	{ name: "Carl Diaz", role: "witness" as const, governmentIdType: "UMID" },
]

describe("resolvePartyGovernmentIdType", () => {
	it("matches each principal by name", () => {
		expect(resolvePartyGovernmentIdType(rows, "Ana Cruz", "principal", 2)).toBe(
			"LTO Driver's License"
		)
		expect(resolvePartyGovernmentIdType(rows, "ben reyes", "principal", 2)).toBe(
			"Philippine Passport"
		)
	})

	it("matches a typed name that adds a middle name or punctuation", () => {
		expect(resolvePartyGovernmentIdType(rows, "Ana  M. Cruz", "principal", 2)).toBe(
			"LTO Driver's License"
		)
	})

	it("does not cross roles", () => {
		expect(resolvePartyGovernmentIdType(rows, "Carl Diaz", "principal", 2)).toBeNull()
		expect(resolvePartyGovernmentIdType(rows, "Carl Diaz", "witness", 1)).toBe("UMID")
	})

	it("uses the only row when the act has a single party of that role", () => {
		const single = [rows[0]!]
		expect(resolvePartyGovernmentIdType(single, "Anastasia Cruz-Lim", "principal", 1)).toBe(
			"LTO Driver's License"
		)
		expect(resolvePartyGovernmentIdType(single, "Someone Else", "principal", 2)).toBeNull()
	})

	it("returns null when nothing usable is recorded", () => {
		expect(resolvePartyGovernmentIdType([], "Ana Cruz", "principal", 1)).toBeNull()
		expect(resolvePartyGovernmentIdType(undefined, "Ana Cruz", "principal", 1)).toBeNull()
		expect(
			resolvePartyGovernmentIdType(
				[{ ...rows[0]!, governmentIdType: "—" }],
				"Ana Cruz",
				"principal",
				1
			)
		).toBeNull()
	})
})
