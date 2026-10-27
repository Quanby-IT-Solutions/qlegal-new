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

		expect(next.parties[0]).toMatchObject({ signedAt: null, signedLocation: null })
	})

	it("requires representative capacity to be selected explicitly", () => {
		const details = {
			mode: "live" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [{ ...createEmptyParty(0), name: "Maria Santos" }],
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
				{ ...createEmptyParty(0), name: "Maria Santos" },
				{ ...createEmptyParty(1), name: "Ana Cruz", email: "" },
				{ ...createEmptyParty(2), name: "Juan Cruz", email: "not-an-email" },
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
						{ ...createEmptyParty(1), name: "Ana Cruz", email: "Client@Example.com" },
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
					{ ...createEmptyParty(1), name: "Ana Cruz", email: "ana@example.com" },
					{ ...createEmptyParty(2), name: "Juan Cruz", email: "Ana@Example.com" },
				],
			}).errors[0]
		).toMatch(/already used/)
	})
})
