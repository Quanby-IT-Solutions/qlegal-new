import { describe, expect, it } from "vitest"

import { resolvePartyGovernmentIdType } from "./party-identity-evidence"

const rows = [
	{ name: "Ana Cruz", role: "principal" as const, governmentIdType: "LTO Driver's License" },
	{ name: "Ben Reyes", role: "principal" as const, governmentIdType: "Philippine Passport" },
	{ name: "Carl Diaz", role: "witness" as const, governmentIdType: "UMID" },
]

describe("resolvePartyGovernmentIdType", () => {
	it("matches each principal by name", () => {
		expect(
			resolvePartyGovernmentIdType(rows, "Ana Cruz", "principal", ["Ana Cruz", "Ben Reyes"])
		).toBe("LTO Driver's License")
		expect(
			resolvePartyGovernmentIdType(rows, "ben reyes", "principal", ["Ana Cruz", "Ben Reyes"])
		).toBe("Philippine Passport")
	})

	it("matches a typed name that adds a middle name or punctuation", () => {
		expect(
			resolvePartyGovernmentIdType(rows, "Ana  M. Cruz", "principal", ["Ana  M. Cruz", "Ben Reyes"])
		).toBe("LTO Driver's License")
	})

	it("does not cross roles", () => {
		expect(
			resolvePartyGovernmentIdType(rows, "Carl Diaz", "principal", ["Ana Cruz", "Ben Reyes"])
		).toBeNull()
		expect(resolvePartyGovernmentIdType(rows, "Carl Diaz", "witness", ["Carl Diaz"])).toBe("UMID")
	})

	it("uses the only row when the act has a single party of that role", () => {
		const single = [rows[0]!]
		expect(
			resolvePartyGovernmentIdType(single, "Anastasia Cruz-Lim", "principal", [
				"Anastasia Cruz-Lim",
			])
		).toBe("LTO Driver's License")
		expect(
			resolvePartyGovernmentIdType(single, "Someone Else", "principal", ["Ana Cruz", "Ben Reyes"])
		).toBeNull()
	})

	it("returns null when nothing usable is recorded", () => {
		expect(resolvePartyGovernmentIdType([], "Ana Cruz", "principal", ["Ana Cruz"])).toBeNull()
		expect(
			resolvePartyGovernmentIdType(undefined, "Ana Cruz", "principal", ["Ana Cruz"])
		).toBeNull()
		expect(
			resolvePartyGovernmentIdType(
				[{ ...rows[0]!, governmentIdType: "—" }],
				"Ana Cruz",
				"principal",
				["Ana Cruz"]
			)
		).toBeNull()
	})

	it("does not give an unverified party the ID of a party sharing first and last name", () => {
		const evidence = [
			{ name: "Juan Miguel Cruz", role: "principal" as const, governmentIdType: "Passport" },
		]
		expect(
			resolvePartyGovernmentIdType(evidence, "Juan Cruz", "principal", [
				"Juan Cruz",
				"Juan Miguel Cruz",
			])
		).toBeNull()
	})

	const twoJuans = [
		{ name: "Juan A Cruz", role: "principal" as const, governmentIdType: "Passport" },
		{ name: "Juan B Cruz", role: "principal" as const, governmentIdType: "UMID" },
	]

	it("returns null for a middle initial that matches no record", () => {
		expect(
			resolvePartyGovernmentIdType(twoJuans, "Juan C Cruz", "principal", [
				"Juan C Cruz",
				"Juan A Cruz",
			])
		).toBeNull()
	})

	it("returns null when several records share the party's first and last name", () => {
		expect(
			resolvePartyGovernmentIdType(twoJuans, "Juan Cruz", "principal", ["Juan Cruz", "Juan A Cruz"])
		).toBeNull()
	})

	it("still resolves each Juan's own exact record", () => {
		const names = ["Juan A Cruz", "Juan B Cruz"]
		expect(resolvePartyGovernmentIdType(twoJuans, "Juan A Cruz", "principal", names)).toBe(
			"Passport"
		)
		expect(resolvePartyGovernmentIdType(twoJuans, "juan b. cruz", "principal", names)).toBe("UMID")
	})

	it("returns null when duplicate exact records disagree", () => {
		const dup = [
			{ name: "Ana Cruz", role: "principal" as const, governmentIdType: "Passport" },
			{ name: "Ana Cruz", role: "principal" as const, governmentIdType: "UMID" },
		]
		expect(resolvePartyGovernmentIdType(dup, "Ana Cruz", "principal", ["Ana Cruz"])).toBeNull()
	})

	it("does not take a single record that belongs to another named party", () => {
		const evidence = [{ name: "Ben Reyes", role: "principal" as const, governmentIdType: "UMID" }]
		expect(
			resolvePartyGovernmentIdType(evidence, "Ana Cruz", "principal", ["Ana Cruz", "Ben Reyes"])
		).toBeNull()
	})
})
