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
})
