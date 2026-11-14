import { describe, expect, it } from "vitest"

import {
	formatPartyGovernmentIdEvidence,
	resolvePartyGovernmentId,
	resolvePartyGovernmentIdType,
} from "./party-identity-evidence"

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

describe("resolvePartyGovernmentId (QUA-621)", () => {
	const withNumbers = [
		{
			name: "Maria Santos",
			role: "principal" as const,
			governmentIdType: "Philippine National ID",
			governmentIdNumber: "CRN-2026-00012345",
		},
		{
			name: "Liza Cruz",
			role: "witness" as const,
			governmentIdType: "Philippine Passport",
			governmentIdNumber: "P1234567A",
		},
	]

	it("carries the ID number with the type for the matched party", () => {
		expect(
			resolvePartyGovernmentId(withNumbers, "Maria Santos", "principal", ["Maria Santos"])
		).toEqual({
			idType: "Philippine National ID",
			idNumber: "CRN-2026-00012345",
		})
		expect(resolvePartyGovernmentId(withNumbers, "Liza Cruz", "witness", ["Liza Cruz"])).toEqual({
			idType: "Philippine Passport",
			idNumber: "P1234567A",
		})
	})

	it("keeps the type when no number is on file, and the number is null", () => {
		const rows = [{ ...withNumbers[0]!, governmentIdNumber: null }]
		expect(resolvePartyGovernmentId(rows, "Maria Santos", "principal", ["Maria Santos"])).toEqual({
			idType: "Philippine National ID",
			idNumber: null,
		})
		expect(
			resolvePartyGovernmentId(
				[{ ...rows[0]!, governmentIdNumber: undefined }],
				"Maria Santos",
				"principal",
				["Maria Santos"]
			).idNumber
		).toBeNull()
	})

	it("does not take another party's number or cross roles", () => {
		expect(
			resolvePartyGovernmentId(withNumbers, "Liza Cruz", "principal", ["Maria Santos", "Liza Cruz"])
		).toEqual({
			idType: null,
			idNumber: null,
		})
	})

	it("drops a number the matched rows disagree about", () => {
		const rows = [
			{ ...withNumbers[0]!, name: "Maria Santos" },
			{ ...withNumbers[0]!, name: "maria santos", governmentIdNumber: "OTHER-1" },
		]
		const got = resolvePartyGovernmentId(rows, "Maria Santos", "principal", ["Maria Santos"])
		expect(got.idType).toBe("Philippine National ID")
		expect(got.idNumber).toBeNull()
	})

	it("keeps resolvePartyGovernmentIdType unchanged", () => {
		expect(
			resolvePartyGovernmentIdType(withNumbers, "Maria Santos", "principal", ["Maria Santos"])
		).toBe("Philippine National ID")
	})
})

describe("formatPartyGovernmentIdEvidence", () => {
	it("prints the type and the number", () => {
		expect(
			formatPartyGovernmentIdEvidence({ idType: "Philippine Passport", idNumber: "P1234567A" })
		).toBe("Philippine Passport, No. P1234567A")
	})
	it("prints only the type when there is no number", () => {
		expect(formatPartyGovernmentIdEvidence({ idType: "UMID", idNumber: null })).toBe("UMID")
	})
	it("says the type is not recorded", () => {
		expect(formatPartyGovernmentIdEvidence({ idType: null, idNumber: null })).toBe(
			"ID type not recorded"
		)
	})
})
