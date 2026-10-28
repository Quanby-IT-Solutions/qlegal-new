import { describe, expect, it } from "vitest"

import {
	createEmptyParty,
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

		expect(next.parties[0]).toMatchObject({ signedAt: null, signedLocation: "Manila" })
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
				{ ...createEmptyParty(1), name: "Ana Cruz", email: "", signedLocation: "Quezon City" },
				{
					...createEmptyParty(2),
					name: "Juan Cruz",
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
							name: "Ana Cruz",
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
						name: "Ana Cruz",
						email: "ana@example.com",
						signedLocation: "Quezon City",
					},
					{
						...createEmptyParty(2),
						name: "Juan Cruz",
						email: "Ana@Example.com",
						signedLocation: "Makati",
					},
				],
			}).errors[0]
		).toMatch(/already used/)
	})

	it("requires a place of signing for every party on a live document", () => {
		const details = {
			mode: "live" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos" }],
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
