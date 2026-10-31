import { describe, expect, it } from "vitest"

import {
	createEmptyParty,
	normalizeSigningDetails,
	switchSigningMode,
	validateSigningDetails,
} from "./document-signing-details"

describe("document signing details", () => {
	it("clears historical facts when switching a pre-signed document to live signing", () => {
		const next = switchSigningMode(
			{
				mode: "pre_signed",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [
					{
						partyIndex: 0,
						name: "Maria Santos",
						signedAt: "2026-10-01",
						signedLocation: "Manila",
					},
				],
			},
			"live"
		)

		expect(next.parties[0]).toMatchObject({ signedAt: null, signedLocation: null })
	})

	it("requires representative capacity to be selected explicitly", () => {
		const details = {
			mode: "live" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" }],
		}

		expect(validateSigningDetails(details).valid).toBe(true)
		expect({ ...details, principalCapacity: "representative" }).toMatchObject({
			principalCapacity: "representative",
		})
	})

	it("requires a unique witness email that is not the client's", () => {
		const details = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" },
				{
					...createEmptyParty(1),
					firstName: "Ana",
					lastName: "Cruz",
					email: "",
					signedLocation: "Quezon City",
				},
				{
					...createEmptyParty(2),
					firstName: "Juan",
					lastName: "Cruz",
					email: "not-an-email",
					signedLocation: "Makati",
				},
			],
		}

		expect(validateSigningDetails(details).errors).toEqual([
			"Party 2: enter the witness email.",
			"Party 3: enter a valid witness email.",
		])

		expect(
			validateSigningDetails(
				{
					...details,
					parties: [
						details.parties[0]!,
						{
							...createEmptyParty(1),
							firstName: "Ana",
							lastName: "Cruz",
							email: "Client@Example.com",
							signedLocation: "Quezon City",
						},
					],
				},
				{ clientEmail: "client@example.com" }
			).errors[0]
		).toMatch(/not yours/)

		expect(
			validateSigningDetails({
				...details,
				parties: [
					details.parties[0]!,
					{
						...createEmptyParty(1),
						firstName: "Ana",
						lastName: "Cruz",
						email: "ana@example.com",
						signedLocation: "Quezon City",
					},
					{
						...createEmptyParty(2),
						firstName: "Juan",
						lastName: "Cruz",
						email: "Ana@Example.com",
						signedLocation: "Makati",
					},
				],
			}).errors[0]
		).toMatch(/already used/)
	})

	it("allows one named ENP and rejects a second", () => {
		const principal = { ...createEmptyParty(0), name: "Maria Santos" }
		const enp = {
			...createEmptyParty(1),
			name: "Atty. Ana Reyes",
			role: "enp" as const,
			email: "ana@example.com",
		}
		const details = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [principal, enp],
		}

		expect(validateSigningDetails(details).valid).toBe(true)
		expect(
			validateSigningDetails({
				...details,
				parties: [
					principal,
					enp,
					{ ...createEmptyParty(2), name: "Atty. Ben Cruz", role: "enp", email: "ben@example.com" },
				],
			}).errors
		).toContain("Party 3: only one ENP can be named.")
	})

	it("requires a full name on an added party and keeps a legacy composed name", () => {
		const base = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos" },
				{
					...createEmptyParty(1),
					name: "JD",
					role: "witness" as const,
					email: "jd@example.com",
				},
			],
		}

		expect(validateSigningDetails(base).errors).toContain(
			"Party 2: Enter the full legal name as it appears on the ID."
		)
		expect(
			validateSigningDetails({
				...base,
				parties: [base.parties[0]!, { ...base.parties[1]!, name: "Juan Dela Cruz Jr." }],
			}).valid
		).toBe(true)

		expect(
			validateSigningDetails({
				...base,
				parties: [
					base.parties[0]!,
					{
						...createEmptyParty(1),
						name: "",
						role: "client",
						email: "",
					},
				],
			}).errors
		).toEqual([
			"Party 2: Enter the full legal name as it appears on the ID.",
			"Party 2: enter the client email.",
		])
	})

	it("rejects an additional party named JD or John alone and composes a full name", () => {
		const base = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" },
				{
					...createEmptyParty(1),
					firstName: "JD",
					email: "jd@example.com",
					signedLocation: "Quezon City",
				},
			],
		}

		expect(validateSigningDetails(base).errors).toContain(
			"Party 2: Enter the full legal name as it appears on the ID."
		)
		expect(
			validateSigningDetails({
				...base,
				parties: [base.parties[0]!, { ...base.parties[1]!, firstName: "John", lastName: "" }],
			}).errors
		).toContain("Party 2: Enter the full legal name as it appears on the ID.")

		const saved = normalizeSigningDetails({
			...base,
			parties: [
				base.parties[0]!,
				{
					...createEmptyParty(1),
					firstName: "Juan",
					middleName: "Dela",
					lastName: "Cruz",
					suffix: "Jr.",
					email: "juan@example.com",
					signedLocation: "Quezon City",
				},
			],
		})
		expect(saved.parties[1]?.name).toBe("Juan Dela Cruz Jr.")
		expect(validateSigningDetails(saved).valid).toBe(true)
		expect(saved.parties[0]?.name).toBe("Maria Santos")
	})

	it("does not require a place of signing on a live document", () => {
		expect(
			validateSigningDetails({
				mode: "live",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [{ ...createEmptyParty(0), name: "Maria Santos" }],
			}).valid
		).toBe(true)
	})

	it("requires a place of signing for every party on a pre-signed document", () => {
		const details = {
			mode: "pre_signed" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos", signedAt: "2026-10-01" }],
		}

		expect(validateSigningDetails(details).valid).toBe(false)
		expect(validateSigningDetails(details).errors).toContain(
			"Party 1: Place of signing is required."
		)
		expect(
			validateSigningDetails({
				...details,
				parties: [{ ...details.parties[0]!, signedLocation: "Quezon City" }],
			}).valid
		).toBe(true)
	})

	it("still requires the signing date only when the document is pre-signed", () => {
		const details = {
			mode: "pre_signed" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos", signedLocation: "Manila" }],
		}

		expect(validateSigningDetails(details).errors).toContain("Party 1: enter the signing date.")
		expect(
			validateSigningDetails({
				...details,
				parties: [{ ...details.parties[0]!, signedAt: "2026-10-01" }],
			}).valid
		).toBe(true)
	})
})
